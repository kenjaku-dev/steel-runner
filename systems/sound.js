/* =============================================================
 * systems/sound.js — Low-CPU, stutter-free Tone.js v15 engine +
 * opt-in hook for user-generated music files (EXTERNAL_TRACKS).
 *
 * Anti-stutter architecture (fixed after root-cause audit):
 *  - Playback-buffered AudioContext (lookAhead 0.16s) so 60Hz
 *    Canvas frames never starve WebAudio scheduling
 *  - Single pre-baked lightweight Reverb (1.35s) created ONCE —
 *    never mutates .decay on track load (zero IR regen spikes)
 *  - 2-oscillator max detuned voices & tight polyphony caps
 *    (no Chorus dual-LFO + 12-osc pad + 4.5s convolver overload)
 *  - Smooth click-free sidechain ducking (minGap 0.20s,
 *    setTargetAtTime — no cancelScheduledValues hard snaps!)
 *  - Proper headroom mix levels into gentle Compressor + Limiter
 *  - Guarded unlock (no 60Hz Tone.start() spam before user click)
 *  - One-click mute/unmute preserving prior volume sliders
 * ============================================================= */
const Sound = (() => {
  const EXTERNAL_TRACKS = {};

  const LOOK_AHEAD = 0.16;
  const SIDECHAIN_MIN_GAP = 0.20;
  const MAX_OSC_PER_VOICE = 2;

  const midiHz = (n) => 440 * Math.pow(2, (n - 69) / 12);
  const jitter = (pct = 0.04) => 1 + (Math.random() * 2 - 1) * pct;
  const volLin = (v) => Math.max(0, Math.min(1, v / 10));

  let engine = null;
  let booted = false;
  let unlockBound = false;
  let unlocking = false;
  let extAudio = null;
  let extFailed = {};

  let currentKind = null;
  let pendingKind = null;
  let currentTrack = null;
  let intensityLevel = 1;
  let pausedState = false;
  let stepCounter = 0;
  let repeatId = null;

  let muted = false;
  let savedMusicVol = 6;
  let savedSfxVol = 8;
  let lastDuckT = -1;

  // Monotonic timestamp guard prevents Tone.js "Start time must be strictly greater" errors
  const voiceLast = Object.create(null);
  function safeT(id, t, minGap = 0.012) {
    const prev = voiceLast[id] ?? 0;
    const next = Math.max(t, prev + minGap);
    voiceLast[id] = next;
    return next;
  }

  function hasTone() {
    return typeof Tone !== 'undefined' &&
      typeof window !== 'undefined' &&
      Boolean(window.AudioContext || window.webkitAudioContext);
  }

  function trackMap() {
    return (typeof AUDIO_TRACKS !== 'undefined' && AUDIO_TRACKS) ? AUDIO_TRACKS : {};
  }

  function isCtxRunning() {
    try {
      return hasTone() && Tone.getContext().state === 'running';
    } catch (e) {
      return false;
    }
  }

  function bindUnlock() {
    if (unlockBound || typeof window === 'undefined' || !window.addEventListener) return;
    unlockBound = true;
    const onGesture = () => {
      if (!hasTone() || unlocking || isCtxRunning()) return;
      unlocking = true;
      try {
        const p = Tone.start();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            unlocking = false;
            if (pendingKind && !muted && Settings.data.musicVol > 0) {
              const k = pendingKind;
              pendingKind = null;
              startMusic(k);
            }
          }).catch(() => { unlocking = false; });
        } else {
          unlocking = false;
        }
      } catch (e) { unlocking = false; }
    };
    window.addEventListener('pointerdown', onGesture, { passive: true });
    window.addEventListener('keydown', onGesture, { passive: true });
  }

  function initEngine() {
    if (engine) return engine;
    if (booted || !hasTone()) return null;
    booted = true;
    bindUnlock();
    try {
      // Configure comfortable playback lookahead BEFORE creating nodes
      try {
        if (typeof Tone.Context === 'function' && typeof Tone.setContext === 'function') {
          Tone.setContext(new Tone.Context({ latencyHint: 'playback', lookAhead: LOOK_AHEAD }));
        } else if (Tone.getContext) {
          Tone.getContext().lookAhead = LOOK_AHEAD;
        }
      } catch (e) {
        try { Tone.getContext().lookAhead = LOOK_AHEAD; } catch (err) {}
      }

      const dest = Tone.getDestination();
      const limiter = new Tone.Limiter(-1.5).connect(dest);
      const comp = new Tone.Compressor({
        threshold: -14, ratio: 3.0, attack: 0.012, release: 0.24,
      }).connect(limiter);

      const sfxGain = new Tone.Gain(0.80).connect(comp);
      const musicGain = new Tone.Gain(0.76).connect(comp);
      const sidechain = new Tone.Gain(1).connect(musicGain);
      const musicFilter = new Tone.Filter({ type: 'lowpass', frequency: 4400, Q: 0.55 }).connect(sidechain);

      // Single lightweight pre-baked Reverb — NEVER regenerated after boot
      const reverb = new Tone.Reverb({ decay: 1.35, preDelay: 0.01, wet: 1 }).connect(sidechain);
      const reverbSend = new Tone.Gain(0.18).connect(reverb);
      const sfxReverbSend = new Tone.Gain(0.12).connect(reverb);

      // Lightweight stereo echo bus (replaces heavy Chorus + 4.5s Convolver)
      const delay = new Tone.FeedbackDelay({ delayTime: '8n.', feedback: 0.24, wet: 1 }).connect(sidechain);
      const delaySend = new Tone.Gain(0.11).connect(delay);

      // ---- Lightweight, Rich Musical Voices (<= 2 oscillators each!) ----
      const leadFilter = new Tone.Filter({ type: 'lowpass', frequency: 3400, Q: 0.85 }).connect(musicFilter);
      leadFilter.connect(reverbSend);
      leadFilter.connect(delaySend);

      const lead = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'fatsawtooth', count: MAX_OSC_PER_VOICE, spread: 14 },
        envelope: { attack: 0.012, decay: 0.16, sustain: 0.42, release: 0.20 },
      });
      lead.maxPolyphony = 4;
      lead.connect(leadFilter);
      lead.volume.value = -13;

      const leadFm = new Tone.PolySynth(Tone.FMSynth, {
        harmonicity: 3.5,
        modulationIndex: 5.0,
        oscillator: { type: 'sine' },
        modulation: { type: 'triangle' },
        envelope: { attack: 0.01, decay: 0.28, sustain: 0.22, release: 0.34 },
        modulationEnvelope: { attack: 0.006, decay: 0.18, sustain: 0.1, release: 0.22 },
      });
      leadFm.maxPolyphony = 4;
      leadFm.connect(leadFilter);
      leadFm.volume.value = -12;

      const counter = new Tone.PolySynth(Tone.FMSynth, {
        harmonicity: 3,
        modulationIndex: 4.5,
        oscillator: { type: 'sine' },
        modulation: { type: 'triangle' },
        envelope: { attack: 0.008, decay: 0.20, sustain: 0.12, release: 0.22 },
        modulationEnvelope: { attack: 0.005, decay: 0.14, sustain: 0.08, release: 0.16 },
      });
      counter.maxPolyphony = 3;
      counter.connect(musicFilter);
      counter.connect(delaySend);
      counter.volume.value = -19;

      const bass = new Tone.MonoSynth({
        oscillator: { type: 'sawtooth' },
        filter: { type: 'lowpass', Q: 1.9 },
        envelope: { attack: 0.005, decay: 0.16, sustain: 0.38, release: 0.10 },
        filterEnvelope: { attack: 0.004, decay: 0.12, sustain: 0.26, release: 0.08, baseFrequency: 130, octaves: 2.5 },
      }).connect(musicFilter);
      bass.volume.value = -8.5;

      const padFilter = new Tone.Filter({ type: 'lowpass', frequency: 1250, Q: 0.6 }).connect(musicFilter);
      padFilter.connect(reverbSend);
      const pad = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'fattriangle', count: MAX_OSC_PER_VOICE, spread: 18 },
        envelope: { attack: 0.32, decay: 0.35, sustain: 0.60, release: 0.45 },
      });
      pad.maxPolyphony = 4;
      pad.connect(padFilter);
      pad.volume.value = -20;

      const arp = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'triangle' },
        envelope: { attack: 0.004, decay: 0.11, sustain: 0.04, release: 0.10 },
      });
      arp.maxPolyphony = 4;
      arp.connect(musicFilter);
      arp.connect(delaySend);
      arp.volume.value = -18;

      // ---- Clean Low-CPU Drum Rack ----
      const kick = new Tone.MembraneSynth({
        pitchDecay: 0.042, octaves: 5.8,
        oscillator: { type: 'sine' },
        envelope: { attack: 0.002, decay: 0.20, sustain: 0, release: 0.08 },
      }).connect(musicGain);
      kick.volume.value = -5.5;

      const subKick = new Tone.MembraneSynth({
        pitchDecay: 0.06, octaves: 6.8,
        oscillator: { type: 'sine' },
        envelope: { attack: 0.002, decay: 0.28, sustain: 0, release: 0.10 },
      }).connect(musicGain);
      subKick.volume.value = -4.5;

      const snareFilter = new Tone.Filter({ type: 'bandpass', frequency: 2300, Q: 0.65 }).connect(musicGain);
      const snareNoise = new Tone.NoiseSynth({
        noise: { type: 'white' },
        envelope: { attack: 0.001, decay: 0.11, sustain: 0, release: 0.04 },
      }).connect(snareFilter);
      snareNoise.volume.value = -10.5;

      const snareBody = new Tone.MembraneSynth({
        pitchDecay: 0.025, octaves: 2.2,
        oscillator: { type: 'triangle' },
        envelope: { attack: 0.001, decay: 0.08, sustain: 0, release: 0.03 },
      }).connect(musicGain);
      snareBody.volume.value = -12;

      const clapFilter = new Tone.Filter({ type: 'bandpass', frequency: 1450, Q: 1.2 }).connect(musicGain);
      clapFilter.connect(reverbSend);
      const clap = new Tone.NoiseSynth({
        noise: { type: 'pink' },
        envelope: { attack: 0.002, decay: 0.12, sustain: 0, release: 0.05 },
      }).connect(clapFilter);
      clap.volume.value = -12;

      const hatFilter = new Tone.Filter({ type: 'highpass', frequency: 7400, Q: 0.55 }).connect(musicGain);
      const hatClosed = new Tone.NoiseSynth({
        noise: { type: 'white' },
        envelope: { attack: 0.001, decay: 0.032, sustain: 0, release: 0.01 },
      }).connect(hatFilter);
      hatClosed.volume.value = -19;

      const hatOpen = new Tone.NoiseSynth({
        noise: { type: 'white' },
        envelope: { attack: 0.002, decay: 0.18, sustain: 0, release: 0.06 },
      }).connect(hatFilter);
      hatOpen.volume.value = -18;

      const crashFilter = new Tone.Filter({ type: 'highpass', frequency: 5200, Q: 0.5 }).connect(musicGain);
      crashFilter.connect(reverbSend);
      const crash = new Tone.NoiseSynth({
        noise: { type: 'white' },
        envelope: { attack: 0.004, decay: 0.72, sustain: 0, release: 0.25 },
      }).connect(crashFilter);
      crash.volume.value = -18;

      const tom = new Tone.MembraneSynth({
        pitchDecay: 0.045, octaves: 3.0,
        envelope: { attack: 0.002, decay: 0.18, sustain: 0, release: 0.06 },
      }).connect(musicGain);
      tom.volume.value = -10;

      const rim = new Tone.Synth({
        oscillator: { type: 'triangle' },
        envelope: { attack: 0.001, decay: 0.025, sustain: 0, release: 0.01 },
      }).connect(musicGain);
      rim.volume.value = -17;

      // ---- Pooled Studio SFX Rack ----
      const sfxTone = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'triangle' },
        envelope: { attack: 0.002, decay: 0.12, sustain: 0, release: 0.05 },
      });
      sfxTone.maxPolyphony = 6;
      sfxTone.connect(sfxGain);

      const sfxFm = new Tone.PolySynth(Tone.FMSynth, {
        harmonicity: 3,
        modulationIndex: 6,
        envelope: { attack: 0.002, decay: 0.14, sustain: 0.04, release: 0.08 },
        modulationEnvelope: { attack: 0.002, decay: 0.09, sustain: 0.02, release: 0.05 },
      });
      sfxFm.maxPolyphony = 5;
      sfxFm.connect(sfxGain);
      sfxFm.connect(sfxReverbSend);

      const sfxLow = new Tone.MembraneSynth({
        pitchDecay: 0.055, octaves: 5.0,
        envelope: { attack: 0.002, decay: 0.24, sustain: 0, release: 0.10 },
      }).connect(sfxGain);
      sfxLow.connect(sfxReverbSend);

      const sfxNoiseFilter = new Tone.Filter({ type: 'lowpass', frequency: 2600, Q: 0.7 }).connect(sfxGain);
      const sfxNoise = new Tone.NoiseSynth({
        noise: { type: 'white' },
        envelope: { attack: 0.002, decay: 0.16, sustain: 0, release: 0.06 },
      }).connect(sfxNoiseFilter);

      const sfxSweep = new Tone.Synth({
        oscillator: { type: 'sawtooth' },
        envelope: { attack: 0.003, decay: 0.16, sustain: 0.04, release: 0.06 },
      });
      const sfxSweepFilter = new Tone.Filter({ type: 'lowpass', frequency: 2400, Q: 1.4 }).connect(sfxGain);
      sfxSweep.connect(sfxSweepFilter);

      engine = {
        limiter, comp, sfxGain, musicGain, sidechain, musicFilter,
        reverb, reverbSend, sfxReverbSend, delay, delaySend,
        lead, leadFm, leadFilter, counter, bass, pad, padFilter, arp,
        kick, subKick, snareNoise, snareBody, clap, hatClosed, hatOpen, crash, tom, rim,
        sfxTone, sfxFm, sfxLow, sfxNoise, sfxNoiseFilter, sfxSweep,
      };
      setVolume();
      return engine;
    } catch (e) {
      engine = null;
      return null;
    }
  }

  function setVolume() {
    const rawM = muted ? 0 : Settings.data.musicVol;
    const rawS = muted ? 0 : Settings.data.sfxVol;
    const mv = volLin(rawM) * (pausedState ? 0.30 : 1.0);
    const sv = volLin(rawS);
    if (extAudio) extAudio.volume = Math.max(0, Math.min(1, mv * 0.72));
    if (engine) {
      try {
        const now = Tone.now();
        engine.musicGain.gain.setTargetAtTime(mv * 0.78, now, 0.03);
        engine.sfxGain.gain.setTargetAtTime(sv * 0.85, now, 0.02);
      } catch (e) {}
    }
    if (volLin(rawM) <= 0 && (repeatId !== null || extAudio || pendingKind)) {
      stopMusic();
    }
  }

  function toggleMute() {
    if (!muted) {
      savedMusicVol = Settings.data.musicVol > 0 ? Settings.data.musicVol : savedMusicVol;
      savedSfxVol = Settings.data.sfxVol > 0 ? Settings.data.sfxVol : savedSfxVol;
      muted = true;
      setVolume();
    } else {
      muted = false;
      Settings.data.musicVol = savedMusicVol;
      Settings.data.sfxVol = savedSfxVol;
      setVolume();
      if (typeof window !== 'undefined' && window.__game && window.__game.level) {
        startMusic(window.__game.level.theme);
      }
    }
    return muted;
  }

  function applyTrackPalette(tr) {
    if (!engine || !tr) return;
    const p = tr.palette;
    // Note: intentionally do NOT mutate engine.reverb.decay (prevents expensive IR rebuild spikes!)
    if (tr.reverb) {
      engine.reverbSend.gain.value = Math.min(0.28, tr.reverb.wet ?? 0.18);
    }
    if (tr.delay) {
      try { engine.delay.delayTime.value = tr.delay.time ?? '8n.'; } catch (e) {}
      engine.delay.feedback.value = Math.min(0.38, tr.delay.feedback ?? 0.24);
      engine.delaySend.gain.value = Math.min(0.20, tr.delay.wet ?? 0.11);
    }
    if (p.lead) {
      engine.leadFilter.frequency.value = p.lead.cutoff ?? 3400;
      if (p.lead.kind === 'fm') {
        engine.leadFm.volume.value = (p.lead.vol ?? -10) - 2.5;
        engine.leadFm.set({
          harmonicity: p.lead.harmonicity ?? 3.5,
          modulationIndex: p.lead.modIndex ?? 5.0,
          envelope: {
            attack: p.lead.attack ?? 0.01,
            decay: p.lead.decay ?? 0.28,
            sustain: p.lead.sustain ?? 0.22,
            release: Math.min(0.45, p.lead.release ?? 0.34),
          },
        });
      } else {
        engine.lead.volume.value = (p.lead.vol ?? -10) - 3;
        engine.lead.set({
          oscillator: {
            type: p.lead.osc || 'fatsawtooth',
            count: MAX_OSC_PER_VOICE,
            spread: Math.min(20, p.lead.spread || 14),
          },
          envelope: {
            attack: p.lead.attack ?? 0.01,
            decay: p.lead.decay ?? 0.16,
            sustain: p.lead.sustain ?? 0.42,
            release: Math.min(0.32, p.lead.release ?? 0.20),
          },
        });
      }
    }
    if (p.counter) {
      engine.counter.volume.value = (p.counter.vol ?? -17) - 2;
      engine.counter.set({
        harmonicity: p.counter.harmonicity ?? 3,
        modulationIndex: p.counter.modIndex ?? 4.5,
        envelope: {
          attack: p.counter.attack ?? 0.008,
          decay: p.counter.decay ?? 0.20,
          sustain: p.counter.sustain ?? 0.12,
          release: Math.min(0.32, p.counter.release ?? 0.22),
        },
      });
    }
    if (p.bass) {
      engine.bass.volume.value = (p.bass.vol ?? -6) - 2.5;
      engine.bass.set({
        oscillator: { type: p.bass.osc || 'sawtooth' },
        filter: { Q: Math.min(2.6, p.bass.Q ?? 1.9) },
        filterEnvelope: { baseFrequency: Math.max(90, (p.bass.cutoff ?? 680) * 0.28), octaves: 2.4 },
        envelope: {
          attack: p.bass.attack ?? 0.005,
          decay: p.bass.decay ?? 0.16,
          sustain: p.bass.sustain ?? 0.38,
          release: p.bass.release ?? 0.10,
        },
      });
    }
    if (p.pad) {
      engine.pad.volume.value = (p.pad.vol ?? -18) - 2;
      engine.padFilter.frequency.value = p.pad.cutoff ?? 1250;
      const padOscType = p.pad.osc === 'triangle' ? 'fattriangle' : 'fatsawtooth';
      engine.pad.set({
        oscillator: { type: padOscType, count: MAX_OSC_PER_VOICE, spread: 18 },
        envelope: {
          attack: Math.min(0.45, p.pad.attack ?? 0.32),
          decay: 0.35,
          sustain: 0.58,
          release: Math.min(0.55, p.pad.release ?? 0.45),
        },
      });
    }
    if (p.arp) {
      engine.arp.volume.value = (p.arp.vol ?? -16) - 2;
    }
    applyIntensityMix();
  }

  function applyIntensityMix() {
    if (!engine || !currentTrack) return;
    const baseCut = currentTrack.filterCutoff ?? 4200;
    const mult = intensityLevel === 3 ? 1.55 : (intensityLevel === 2 ? 1.22 : 1.0);
    const targetCut = pausedState ? 760 : Math.min(10500, baseCut * mult);
    try {
      const now = Tone.now();
      engine.musicFilter.frequency.setTargetAtTime(targetCut, now, 0.08);
      const transport = Tone.getTransport();
      const targetBpm = currentTrack.bpm * (intensityLevel === 3 ? 1.05 : 1.0);
      transport.bpm.rampTo(targetBpm, 0.35, now);
    } catch (e) {}
  }

  function setPaused(on) {
    const next = Boolean(on);
    if (next === pausedState) return;
    pausedState = next;
    setVolume();
    applyIntensityMix();
  }

  function setIntensity(level) {
    const next = Math.max(1, Math.min(3, Math.round(level || 1)));
    if (next === intensityLevel) return;
    intensityLevel = next;
    applyIntensityMix();
  }

  // Click-free smooth sidechain ducking — never calls cancelScheduledValues on active ramps!
  function duckSidechain(time, depth) {
    if (!engine || !depth) return;
    if (time - lastDuckT < SIDECHAIN_MIN_GAP) return;
    lastDuckT = time;
    try {
      const g = engine.sidechain.gain;
      const floor = Math.max(0.45, 1.0 - depth * 0.72);
      g.setTargetAtTime(floor, time, 0.012);
      g.setTargetAtTime(1.0, time + 0.045, 0.075);
    } catch (e) {}
  }

  function noteSpan(arr, idx, maxSteps = 6) {
    let span = 1;
    while (span < maxSteps && idx + span < arr.length && arr[idx + span] === 0) span++;
    return span;
  }

  function tickMusic(time) {
    if (!engine || !currentTrack) return;
    const tr = currentTrack;
    const secIdx = Math.floor(stepCounter / 64) % tr.sections.length;
    const s = stepCounter % 64;
    const bar = Math.floor(s / 16);
    const stepInBar = s % 16;
    const sec = tr.sections[secIdx];
    const stepDur = 60 / (tr.bpm * (intensityLevel === 3 ? 1.05 : 1.0)) / 4;

    // 1. Clean 3-note triad pad swell per bar (low polyphony = zero voice-steal clicks!)
    if (stepInBar === 0 && sec.chords && sec.chords[bar]) {
      const ch = sec.chords[bar];
      const triad = ch.length >= 3 ? [ch[0], ch[1], ch[2]] : ch;
      engine.pad.triggerAttackRelease(triad.map(midiHz), stepDur * 14.5, time, 0.62);
    }

    // 2. Bassline
    const bn = sec.bass[s];
    if (bn) {
      const bSpan = Math.min(3, noteSpan(sec.bass, s, 3));
      engine.bass.triggerAttackRelease(midiHz(bn), stepDur * (bSpan * 0.88), safeT('bass', time, 0.01), stepInBar % 4 === 0 ? 0.86 : 0.70);
    }

    // 3. Lead melody (legato-aware duration)
    const ln = sec.lead[s];
    if (ln) {
      const lSpan = noteSpan(sec.lead, s, 6);
      const vel = (stepInBar % 4 === 0 ? 0.85 : 0.72) * (intensityLevel === 3 ? 1.05 : 1.0);
      const leadVoice = (tr.palette.lead && tr.palette.lead.kind === 'fm') ? engine.leadFm : engine.lead;
      leadVoice.triggerAttackRelease(midiHz(ln), stepDur * Math.max(0.7, lSpan * 0.86), time, Math.min(0.95, vel));
      if (intensityLevel === 3 && stepInBar % 2 === 0) {
        engine.counter.triggerAttackRelease(midiHz(ln + 12), stepDur * Math.min(1.8, lSpan * 0.65), time, 0.36);
      }
    }

    // 4. Counter-melody hook (B section & Intensity >= 2)
    const cn = sec.counter && sec.counter[s];
    if (cn && (secIdx === 1 || intensityLevel >= 2 || stepInBar % 8 === 0)) {
      const cSpan = noteSpan(sec.counter, s, 4);
      engine.counter.triggerAttackRelease(midiHz(cn), stepDur * Math.max(0.75, cSpan * 0.72), time, intensityLevel >= 2 ? 0.64 : 0.48);
    }

    // 5. Shimmering arp (every 2 steps normally, full 16ths in B section / Intensity >= 2)
    const chord = sec.chords && sec.chords[bar];
    const pat = tr.arpPattern || [0, 1, 2, 3];
    const playArp = (secIdx === 1 || intensityLevel >= 2) ? true : (stepInBar % 2 === 0);
    if (chord && playArp) {
      const pIdx = pat[stepInBar % pat.length];
      const note = pIdx === 4 ? chord[0] + 12 : chord[pIdx % chord.length] + 12;
      engine.arp.triggerAttackRelease(midiHz(note), stepDur * 0.66, time, intensityLevel >= 2 ? 0.56 : 0.40);
    }

    // 6. Dual-lane Drums + Hats
    const dStr = sec.drums[bar] || '';
    const hStr = (sec.hats && sec.hats[bar]) || '';
    const dc = dStr[stepInBar] || '.';
    const hc = hStr[stepInBar] || '.';

    if (dc === 'k') {
      engine.kick.triggerAttackRelease('C1', '8n', safeT('kick', time), 0.88);
      duckSidechain(time, tr.sidechain ?? 0.34);
    } else if (dc === 'K') {
      engine.subKick.triggerAttackRelease('B0', '8n', safeT('subKick', time), 0.94);
      duckSidechain(time, tr.sidechain ?? 0.42);
    } else if (dc === 's') {
      engine.snareNoise.triggerAttackRelease('16n', safeT('snareN', time), 0.80);
      engine.snareBody.triggerAttackRelease('D3', '16n', safeT('snareB', time), 0.68);
    } else if (dc === 'c') {
      engine.clap.triggerAttackRelease('16n', safeT('clap', time), 0.78);
    } else if (dc === 'S') {
      engine.snareNoise.triggerAttackRelease('16n', safeT('snareN', time), 0.88);
      engine.snareBody.triggerAttackRelease('D3', '16n', safeT('snareB', time), 0.76);
      engine.clap.triggerAttackRelease('16n', safeT('clap', time), 0.62);
    } else if (dc === 't') {
      engine.tom.triggerAttackRelease('G2', '16n', safeT('tom', time), 0.80);
    } else if (dc === 'T') {
      engine.tom.triggerAttackRelease('D2', '8n', safeT('tom', time), 0.86);
    } else if (dc === 'r') {
      engine.rim.triggerAttackRelease('E5', '32n', safeT('rim', time), 0.60);
    }

    if (hc === 'h' || hc === 'p') {
      engine.hatClosed.triggerAttackRelease('32n', safeT('hatC', time), hc === 'p' ? 0.40 : (stepInBar % 2 === 0 ? 0.66 : 0.42));
    } else if (hc === 'o') {
      engine.hatOpen.triggerAttackRelease('8n', safeT('hatO', time), 0.68);
    } else if (hc === 'x') {
      engine.crash.triggerAttackRelease('2n', safeT('crash', time), 0.72);
    }

    if (intensityLevel === 3 && hc === '.' && stepInBar % 2 === 1) {
      engine.hatClosed.triggerAttackRelease('32n', safeT('hatC', time), 0.36);
    }

    stepCounter++;
  }

  function sweepNote(e, f0, f1, dur, vel) {
    const t = safeT('sfxSweep', Tone.now() + 0.008, 0.02);
    e.sfxSweep.frequency.cancelScheduledValues(t);
    e.sfxSweep.frequency.setValueAtTime(f0, t);
    e.sfxSweep.triggerAttackRelease(f0, dur, t, vel);
    e.sfxSweep.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + Math.max(0.03, dur - 0.02));
  }

  /* ---- Layered Low-Latency Combat & UI SFX ---- */
  function playSfx(name, opts) {
    if (muted || Settings.data.sfxVol <= 0) return;
    const e = initEngine();
    if (!e || !isCtxRunning()) return;
    const now = Tone.now() + 0.006;
    const j = jitter(0.045);

    switch (name) {
      case 'pistol':
        e.sfxTone.triggerAttackRelease(580 * j, 0.055, now, 0.56);
        e.sfxLow.triggerAttackRelease(170 * j, 0.06, safeT('sfxLow', now), 0.38);
        break;
      case 'shotgun':
        e.sfxNoiseFilter.frequency.setValueAtTime(2400, now);
        e.sfxNoise.triggerAttackRelease(0.14, safeT('sfxNoise', now), 0.88);
        e.sfxLow.triggerAttackRelease(110 * j, 0.13, safeT('sfxLow', now), 0.78);
        break;
      case 'laser':
        sweepNote(e, 1280 * j, 220 * j, 0.13, 0.50);
        e.sfxFm.triggerAttackRelease(980 * j, 0.10, now, 0.30);
        break;
      case 'sword': {
        const combo = (opts && opts.combo) ? opts.combo : 1;
        const mult = combo === 3 ? 1.48 : (combo === 2 ? 1.22 : 1.0);
        e.sfxNoiseFilter.frequency.setValueAtTime(3400 * mult, now);
        e.sfxNoise.triggerAttackRelease(combo === 3 ? 0.15 : 0.09, safeT('sfxNoise', now), combo === 3 ? 0.80 : 0.56);
        if (combo === 3) {
          e.sfxFm.triggerAttackRelease([523, 784, 1047], 0.20, now, 0.50);
          e.sfxLow.triggerAttackRelease(135, 0.15, safeT('sfxLow', now), 0.66);
        } else {
          e.sfxFm.triggerAttackRelease(640 * mult * j, 0.09, now, 0.38);
        }
        break;
      }
      case 'grenade':
        e.sfxNoiseFilter.frequency.setValueAtTime(1600, now);
        e.sfxNoise.triggerAttackRelease(0.06, safeT('sfxNoise', now), 0.46);
        e.sfxLow.triggerAttackRelease(190 * j, 0.11, safeT('sfxLow', now), 0.56);
        break;
      case 'seeker':
        e.sfxFm.triggerAttackRelease(660 * j, 0.11, now, 0.40);
        sweepNote(e, 520 * j, 1300 * j, 0.13, 0.34);
        break;
      case 'jump':
        e.sfxTone.triggerAttackRelease(260, 0.075, now, 0.42);
        e.sfxTone.triggerAttackRelease(440, 0.085, now + 0.028, 0.32);
        break;
      case 'jump2':
        e.sfxFm.triggerAttackRelease(480, 0.095, now, 0.38);
        e.sfxTone.triggerAttackRelease(880, 0.10, now + 0.024, 0.30);
        break;
      case 'land':
        e.sfxLow.triggerAttackRelease(95, 0.065, safeT('sfxLow', now), 0.40);
        e.sfxNoiseFilter.frequency.setValueAtTime(750, now);
        e.sfxNoise.triggerAttackRelease(0.045, safeT('sfxNoise', now), 0.24);
        break;
      case 'swap':
        e.sfxFm.triggerAttackRelease(740, 0.045, now, 0.28);
        e.sfxTone.triggerAttackRelease(1040, 0.038, now + 0.02, 0.22);
        break;
      case 'hurt':
        e.sfxNoiseFilter.frequency.setValueAtTime(1500, now);
        e.sfxNoise.triggerAttackRelease(0.10, safeT('sfxNoise', now), 0.68);
        e.sfxLow.triggerAttackRelease(140, 0.18, safeT('sfxLow', now), 0.72);
        break;
      case 'playerDie':
        e.sfxTone.triggerAttackRelease(392, 0.14, now, 0.60);
        e.sfxTone.triggerAttackRelease(294, 0.14, now + 0.14, 0.60);
        e.sfxTone.triggerAttackRelease(196, 0.32, now + 0.28, 0.64);
        e.sfxLow.triggerAttackRelease(90, 0.38, safeT('sfxLow', now + 0.28), 0.78);
        break;
      case 'enemyDie':
        e.sfxNoiseFilter.frequency.setValueAtTime(2200, now);
        e.sfxNoise.triggerAttackRelease(0.13, safeT('sfxNoise', now), 0.64);
        e.sfxLow.triggerAttackRelease(160 * j, 0.12, safeT('sfxLow', now), 0.58);
        break;
      case 'bossHit':
        e.sfxLow.triggerAttackRelease(138 * j, 0.065, safeT('sfxLow', now), 0.58);
        e.sfxFm.triggerAttackRelease(220 * j, 0.045, now, 0.28);
        break;
      case 'phaseShift':
        sweepNote(e, 110, 480, 0.40, 0.70);
        e.sfxFm.triggerAttackRelease([220, 330, 440], 0.42, now + 0.10, 0.52);
        e.sfxNoiseFilter.frequency.setValueAtTime(1600, now);
        e.sfxNoise.triggerAttackRelease(0.28, safeT('sfxNoise', now), 0.56);
        break;
      case 'bossDie':
        e.sfxNoiseFilter.frequency.setValueAtTime(1800, now);
        e.sfxNoise.triggerAttackRelease(0.68, safeT('sfxNoise', now), 0.90);
        e.sfxLow.triggerAttackRelease(78, 0.62, safeT('sfxLow', now), 0.92);
        e.sfxFm.triggerAttackRelease([110, 165, 220], 0.75, now + 0.08, 0.58);
        break;
      case 'slam':
        e.sfxLow.triggerAttackRelease(68, 0.30, safeT('sfxLow', now), 0.92);
        e.sfxNoiseFilter.frequency.setValueAtTime(1050, now);
        e.sfxNoise.triggerAttackRelease(0.25, safeT('sfxNoise', now), 0.78);
        break;
      case 'pickup':
        [659, 988, 1319].forEach((f, i) => e.sfxFm.triggerAttackRelease(f, 0.16, now + i * 0.075, 0.44));
        break;
      case 'checkpoint':
        [523, 659, 784].forEach((f, i) => e.sfxFm.triggerAttackRelease(f, 0.20, now + i * 0.085, 0.40));
        break;
      case 'door':
        [330, 440, 554, 659].forEach((f, i) => e.sfxFm.triggerAttackRelease(f, 0.18, now + i * 0.075, 0.42));
        break;
      case 'victory':
        [523, 659, 784, 1047].forEach((f, i) => e.sfxFm.triggerAttackRelease(f, 0.24, now + i * 0.10, 0.52));
        e.sfxFm.triggerAttackRelease([523, 659, 784, 1047], 0.78, now + 0.45, 0.58);
        break;
      case 'heal':
        e.sfxFm.triggerAttackRelease(523, 0.15, now, 0.38);
        e.sfxFm.triggerAttackRelease(784, 0.18, now + 0.08, 0.40);
        e.sfxFm.triggerAttackRelease(1047, 0.22, now + 0.16, 0.38);
        break;
      case 'boom':
        e.sfxNoiseFilter.frequency.setValueAtTime(1450, now);
        e.sfxNoise.triggerAttackRelease(0.34, safeT('sfxNoise', now), 0.90);
        e.sfxLow.triggerAttackRelease(62, 0.32, safeT('sfxLow', now), 0.90);
        break;
      case 'tell':
        e.sfxFm.triggerAttackRelease(1047, 0.075, now, 0.34);
        break;
      case 'dive':
        sweepNote(e, 920, 150, 0.24, 0.52);
        break;
      case 'uiMove':
        e.sfxTone.triggerAttackRelease(740, 0.032, now, 0.24);
        break;
      case 'uiSelect':
        e.sfxFm.triggerAttackRelease(587, 0.08, now, 0.36);
        e.sfxFm.triggerAttackRelease(880, 0.11, now + 0.038, 0.30);
        break;
      case 'pause':
        e.sfxTone.triggerAttackRelease(520, 0.08, now, 0.34);
        e.sfxTone.triggerAttackRelease(330, 0.10, now + 0.045, 0.28);
        break;
      case 'dash':
        e.sfxNoiseFilter.frequency.setValueAtTime(3600, now);
        e.sfxNoise.triggerAttackRelease(0.10, safeT('sfxNoise', now), 0.48);
        e.sfxFm.triggerAttackRelease(620 * j, 0.075, now, 0.32);
        e.sfxFm.triggerAttackRelease(980 * j, 0.065, now + 0.03, 0.26);
        break;
      case 'core':
        [784, 1047, 1319, 1568].forEach((f, i) =>
          e.sfxFm.triggerAttackRelease(f, 0.20, now + i * 0.055, 0.42));
        break;
      case 'rank':
        e.sfxFm.triggerAttackRelease([523, 659, 784, 1047], 0.50, now, 0.48);
        e.sfxLow.triggerAttackRelease(130, 0.20, safeT('sfxLow', now), 0.52);
        break;
      case 'spring':
        sweepNote(e, 240, 980, 0.20, 0.48);
        e.sfxFm.triggerAttackRelease(784, 0.14, now + 0.03, 0.30);
        break;
      case 'crumble':
        e.sfxNoiseFilter.frequency.setValueAtTime(900, now);
        e.sfxNoise.triggerAttackRelease(0.15, safeT('sfxNoise', now), 0.52);
        e.sfxLow.triggerAttackRelease(95, 0.13, safeT('sfxLow', now), 0.48);
        break;
    }
  }

  function play(name, opts) {
    try { playSfx(name, opts); } catch (e) {}
  }

  function startExternal(kind, relPath) {
    if (typeof Audio === 'undefined' || extFailed[kind]) return false;
    try {
      stopMusic();
      const root = (typeof window !== 'undefined' && window.__ASSET_ROOT) ? window.__ASSET_ROOT : '';
      const a = new Audio(root + relPath);
      a.loop = true;
      a.volume = Math.max(0, Math.min(1, volLin(muted ? 0 : Settings.data.musicVol) * 0.72));
      a.onerror = () => {
        extFailed[kind] = true;
        if (extAudio === a) { extAudio = null; startMusic(kind); }
      };
      extAudio = a;
      currentKind = kind;
      const p = a.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
      return true;
    } catch (e) {
      extFailed[kind] = true;
      return false;
    }
  }

  function startMusic(kind) {
    if (muted || Settings.data.musicVol <= 0) { stopMusic(); return; }
    if (currentKind === kind && (repeatId !== null || extAudio)) return;
    if (pendingKind === kind && !isCtxRunning()) return; // zero per-frame unlock spam!

    const extPath = EXTERNAL_TRACKS[kind];
    if (extPath && !extFailed[kind]) {
      if (startExternal(kind, extPath)) return;
    }

    const e = initEngine();
    if (!e) return;

    const map = trackMap();
    const tr = map[kind] ?? map.grass;
    if (!tr) return;

    if (!isCtxRunning()) {
      pendingKind = kind;
      return;
    }

    stopMusic();
    pendingKind = null;
    currentKind = kind;
    currentTrack = tr;
    stepCounter = 0;
    lastDuckT = -1;

    try {
      const transport = Tone.getTransport();
      transport.cancel(0);
      transport.bpm.value = tr.bpm * (intensityLevel === 3 ? 1.05 : 1.0);
      transport.swing = tr.swing ?? 0;
      transport.swingSubdivision = '16n';
      applyTrackPalette(tr);
      repeatId = transport.scheduleRepeat((time) => tickMusic(time), '16n');
      transport.start();
    } catch (err) {
      repeatId = null;
    }
  }

  function stopMusic() {
    currentKind = null;
    pendingKind = null;
    currentTrack = null;
    if (engine && hasTone()) {
      try {
        const transport = Tone.getTransport();
        if (repeatId !== null) {
          transport.clear(repeatId);
          repeatId = null;
        }
        transport.stop();
        transport.cancel(0);
        engine.lead.releaseAll();
        engine.leadFm.releaseAll();
        engine.counter.releaseAll();
        engine.pad.releaseAll();
        engine.arp.releaseAll();
        engine.bass.triggerRelease();
      } catch (e) {
        repeatId = null;
      }
    }
    if (extAudio) {
      try { extAudio.pause(); extAudio.currentTime = 0; } catch (e) {}
      extAudio = null;
    }
  }

  return {
    play,
    startMusic,
    stopMusic,
    setVolume,
    toggleMute,
    isMuted: () => muted || (Settings.data.musicVol <= 0 && Settings.data.sfxVol <= 0),
    setIntensity,
    setPaused,
    paused: () => pausedState,
    intensity: () => intensityLevel,
    tracks: () => Object.keys(trackMap()),
    engineName: () => (hasTone() ? 'tone' : 'noop'),
    engineStats: () => ({
      lookAhead: LOOK_AHEAD,
      reverbFixed: true,
      sidechainMinGap: SIDECHAIN_MIN_GAP,
      maxOscPerVoice: MAX_OSC_PER_VOICE,
    }),
    EXTERNAL_TRACKS,
  };
})();
window.Sound = Sound;
