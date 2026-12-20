/* =============================================================
 * systems/sound.js — Tone.js v15 studio audio engine + opt-in
 * drop-in hook for user-generated music files (EXTERNAL_TRACKS).
 *
 * Architecture (deep module seam):
 *  - Master chain: Limiter(-1) <- Compressor <- [MusicBus, SFXBus]
 *  - MusicBus: Filter (intensity-reactive) -> SidechainDuck -> Gain
 *  - Sends: Procedural Tone.Reverb + tempo-synced PingPongDelay + Chorus
 *  - Voices: Fat Detuned Lead, FM Counter/Bell, MonoSynth Bass,
 *    Lush 4-Note Chorus Pad, Sparkling FM Arp, Dual-Lane Drum Rack
 *  - Dynamic intensity (1/2/3): unlocks layers, opens filter,
 *    and bumps boss overdrive tempo seamlessly.
 *  - Pooled SFX rack with micro-pitch jitter, monotonic safe
 *    trigger timestamps, and rising 3-hit sword combo audio.
 *  - Gracefully no-ops in headless Node (smoke tests) or before
 *    AudioContext unlock.
 * ============================================================= */
const Sound = (() => {
  // Leave empty until you place your own generated audio files in assets/music/.
  // Example: grass: 'assets/music/grass.mp3'
  const EXTERNAL_TRACKS = {};

  const midiHz = (n) => 440 * Math.pow(2, (n - 69) / 12);
  const jitter = (pct = 0.04) => 1 + (Math.random() * 2 - 1) * pct;
  const volLin = (v) => Math.max(0, Math.min(1, v / 10));
  const linToDb = (v) => (v <= 0.0005 ? -60 : 20 * Math.log10(v));

  let engine = null;
  let booted = false;
  let unlockBound = false;
  let extAudio = null;
  let extFailed = {};

  let currentKind = null;
  let pendingKind = null;
  let currentTrack = null;
  let intensityLevel = 1;
  let pausedState = false;
  let stepCounter = 0;
  let repeatId = null;

  // Monotonic timestamp guard prevents Tone.js "Start time must be strictly greater" errors
  const voiceLast = Object.create(null);
  function safeT(id, t, minGap = 0.008) {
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

  function bindUnlock() {
    if (unlockBound || typeof window === 'undefined' || !window.addEventListener) return;
    unlockBound = true;
    const onGesture = () => {
      if (!hasTone()) return;
      try {
        const p = Tone.start();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            if (pendingKind && Settings.data.musicVol > 0) {
              const k = pendingKind;
              pendingKind = null;
              startMusic(k);
            }
          }).catch(() => {});
        }
      } catch (e) {}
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
      const dest = Tone.getDestination();
      const limiter = new Tone.Limiter(-1).connect(dest);
      const comp = new Tone.Compressor({ threshold: -15, ratio: 3.8, attack: 0.006, release: 0.22 }).connect(limiter);

      const sfxGain = new Tone.Gain(0.85).connect(comp);
      const musicGain = new Tone.Gain(0.82).connect(comp);
      const sidechain = new Tone.Gain(1).connect(musicGain);
      const musicFilter = new Tone.Filter({ type: 'lowpass', frequency: 4200, Q: 0.65 }).connect(sidechain);

      const reverb = new Tone.Reverb({ decay: 2.4, preDelay: 0.015, wet: 1 }).connect(sidechain);
      const reverbSend = new Tone.Gain(0.24).connect(reverb);
      const sfxReverbSend = new Tone.Gain(0.16).connect(reverb);

      const delay = new Tone.PingPongDelay({ delayTime: '8n.', feedback: 0.28, wet: 1 }).connect(sidechain);
      const delaySend = new Tone.Gain(0.14).connect(delay);

      const chorus = new Tone.Chorus({ frequency: 1.5, delayTime: 3.2, depth: 0.35, wet: 0.42 }).connect(musicFilter);
      if (typeof chorus.start === 'function') chorus.start();

      // ---- Musical Voices ----
      const lead = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'fatsawtooth', count: 3, spread: 16 },
        envelope: { attack: 0.012, decay: 0.16, sustain: 0.45, release: 0.25 },
      });
      lead.maxPolyphony = 6;
      const leadFilter = new Tone.Filter({ type: 'lowpass', frequency: 3400, Q: 1.1 }).connect(musicFilter);
      leadFilter.connect(reverbSend);
      leadFilter.connect(delaySend);
      lead.connect(leadFilter);
      lead.volume.value = -10;

      // Dedicated FM lead voice for expressive oud/crystal/marimba/bell worlds
      const leadFm = new Tone.PolySynth(Tone.FMSynth, {
        harmonicity: 3.5,
        modulationIndex: 5.5,
        oscillator: { type: 'sine' },
        modulation: { type: 'triangle' },
        envelope: { attack: 0.01, decay: 0.32, sustain: 0.24, release: 0.55 },
        modulationEnvelope: { attack: 0.006, decay: 0.22, sustain: 0.12, release: 0.32 },
      });
      leadFm.maxPolyphony = 6;
      leadFm.connect(leadFilter);
      leadFm.volume.value = -10;

      const counter = new Tone.PolySynth(Tone.FMSynth, {
        harmonicity: 3,
        modulationIndex: 5,
        oscillator: { type: 'sine' },
        modulation: { type: 'triangle' },
        envelope: { attack: 0.008, decay: 0.24, sustain: 0.15, release: 0.32 },
        modulationEnvelope: { attack: 0.005, decay: 0.16, sustain: 0.1, release: 0.2 },
      });
      counter.maxPolyphony = 6;
      counter.connect(musicFilter);
      counter.connect(reverbSend);
      counter.connect(delaySend);
      counter.volume.value = -17;

      const bass = new Tone.MonoSynth({
        oscillator: { type: 'sawtooth' },
        filter: { type: 'lowpass', Q: 2.4 },
        envelope: { attack: 0.005, decay: 0.16, sustain: 0.38, release: 0.12 },
        filterEnvelope: { attack: 0.004, decay: 0.14, sustain: 0.28, release: 0.1, baseFrequency: 140, octaves: 2.8 },
      }).connect(musicFilter);
      bass.volume.value = -6;

      const pad = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'fatsawtooth', count: 3, spread: 20 },
        envelope: { attack: 0.42, decay: 0.45, sustain: 0.65, release: 0.95 },
      });
      pad.maxPolyphony = 8;
      const padFilter = new Tone.Filter({ type: 'lowpass', frequency: 1350, Q: 0.7 }).connect(chorus);
      padFilter.connect(reverbSend);
      pad.connect(padFilter);
      pad.volume.value = -18;

      const arp = new Tone.PolySynth(Tone.FMSynth, {
        harmonicity: 2,
        modulationIndex: 2.8,
        envelope: { attack: 0.003, decay: 0.12, sustain: 0.05, release: 0.14 },
        modulationEnvelope: { attack: 0.002, decay: 0.08, sustain: 0.02, release: 0.1 },
      });
      arp.maxPolyphony = 8;
      arp.connect(musicFilter);
      arp.connect(delaySend);
      arp.connect(reverbSend);
      arp.volume.value = -16;

      // ---- Dual-Lane Drum Rack ----
      const kick = new Tone.MembraneSynth({
        pitchDecay: 0.045, octaves: 6.2,
        oscillator: { type: 'sine' },
        envelope: { attack: 0.002, decay: 0.24, sustain: 0.01, release: 0.12 },
      }).connect(musicGain);
      kick.volume.value = -2;

      const subKick = new Tone.MembraneSynth({
        pitchDecay: 0.07, octaves: 7.4,
        oscillator: { type: 'sine' },
        envelope: { attack: 0.002, decay: 0.34, sustain: 0.02, release: 0.16 },
      }).connect(musicGain);
      subKick.volume.value = -1;

      const snareFilter = new Tone.Filter({ type: 'bandpass', frequency: 2400, Q: 0.6 }).connect(musicGain);
      snareFilter.connect(reverbSend);
      const snareNoise = new Tone.NoiseSynth({
        noise: { type: 'white' },
        envelope: { attack: 0.001, decay: 0.13, sustain: 0, release: 0.05 },
      }).connect(snareFilter);
      snareNoise.volume.value = -7;

      const snareBody = new Tone.MembraneSynth({
        pitchDecay: 0.03, octaves: 2.4,
        oscillator: { type: 'triangle' },
        envelope: { attack: 0.001, decay: 0.10, sustain: 0, release: 0.04 },
      }).connect(musicGain);
      snareBody.volume.value = -9;

      const clapFilter = new Tone.Filter({ type: 'bandpass', frequency: 1450, Q: 1.4 }).connect(musicGain);
      clapFilter.connect(reverbSend);
      const clap = new Tone.NoiseSynth({
        noise: { type: 'pink' },
        envelope: { attack: 0.002, decay: 0.14, sustain: 0, release: 0.08 },
      }).connect(clapFilter);
      clap.volume.value = -9;

      const hatFilter = new Tone.Filter({ type: 'highpass', frequency: 7600, Q: 0.6 }).connect(musicGain);
      const hatClosed = new Tone.NoiseSynth({
        noise: { type: 'white' },
        envelope: { attack: 0.001, decay: 0.036, sustain: 0, release: 0.015 },
      }).connect(hatFilter);
      hatClosed.volume.value = -16;

      const hatOpen = new Tone.NoiseSynth({
        noise: { type: 'white' },
        envelope: { attack: 0.002, decay: 0.22, sustain: 0, release: 0.08 },
      }).connect(hatFilter);
      hatOpen.volume.value = -15;

      const crashFilter = new Tone.Filter({ type: 'highpass', frequency: 5200, Q: 0.5 }).connect(musicGain);
      crashFilter.connect(reverbSend);
      const crash = new Tone.NoiseSynth({
        noise: { type: 'white' },
        envelope: { attack: 0.004, decay: 0.95, sustain: 0, release: 0.35 },
      }).connect(crashFilter);
      crash.volume.value = -15;

      const tom = new Tone.MembraneSynth({
        pitchDecay: 0.05, octaves: 3.4,
        envelope: { attack: 0.002, decay: 0.22, sustain: 0, release: 0.08 },
      }).connect(musicGain);
      tom.connect(reverbSend);
      tom.volume.value = -7;

      const rim = new Tone.Synth({
        oscillator: { type: 'triangle' },
        envelope: { attack: 0.001, decay: 0.03, sustain: 0, release: 0.01 },
      }).connect(musicGain);
      rim.volume.value = -14;

      // ---- Pooled Studio SFX Rack ----
      const sfxTone = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'triangle' },
        envelope: { attack: 0.002, decay: 0.14, sustain: 0, release: 0.06 },
      });
      sfxTone.maxPolyphony = 10;
      sfxTone.connect(sfxGain);

      const sfxFm = new Tone.PolySynth(Tone.FMSynth, {
        harmonicity: 3,
        modulationIndex: 7,
        envelope: { attack: 0.002, decay: 0.16, sustain: 0.05, release: 0.09 },
        modulationEnvelope: { attack: 0.002, decay: 0.10, sustain: 0.02, release: 0.06 },
      });
      sfxFm.maxPolyphony = 8;
      sfxFm.connect(sfxGain);
      sfxFm.connect(sfxReverbSend);

      const sfxLow = new Tone.MembraneSynth({
        pitchDecay: 0.06, octaves: 5.5,
        envelope: { attack: 0.002, decay: 0.28, sustain: 0, release: 0.12 },
      }).connect(sfxGain);
      sfxLow.connect(sfxReverbSend);

      const sfxNoiseFilter = new Tone.Filter({ type: 'lowpass', frequency: 2800, Q: 0.8 }).connect(sfxGain);
      sfxNoiseFilter.connect(sfxReverbSend);
      const sfxNoise = new Tone.NoiseSynth({
        noise: { type: 'white' },
        envelope: { attack: 0.002, decay: 0.18, sustain: 0, release: 0.08 },
      }).connect(sfxNoiseFilter);

      const sfxLead = new Tone.MonoSynth({
        oscillator: { type: 'sawtooth' },
        filter: { type: 'lowpass', Q: 2.0 },
        envelope: { attack: 0.003, decay: 0.18, sustain: 0.05, release: 0.08 },
        filterEnvelope: { attack: 0.002, decay: 0.15, sustain: 0.1, release: 0.08, baseFrequency: 320, octaves: 3.2 },
      }).connect(sfxGain);
      sfxLead.connect(sfxReverbSend);

      engine = {
        limiter, comp, sfxGain, musicGain, sidechain, musicFilter,
        reverb, reverbSend, sfxReverbSend, delay, delaySend, chorus,
        lead, leadFm, leadFilter, counter, bass, pad, padFilter, arp,
        kick, subKick, snareNoise, snareBody, clap, hatClosed, hatOpen, crash, tom, rim,
        sfxTone, sfxFm, sfxLow, sfxNoise, sfxNoiseFilter, sfxLead,
      };
      setVolume();
      return engine;
    } catch (e) {
      engine = null;
      return null;
    }
  }

  function setVolume() {
    const mv = volLin(Settings.data.musicVol) * (pausedState ? 0.35 : 1.0);
    const sv = volLin(Settings.data.sfxVol);
    if (extAudio) extAudio.volume = Math.max(0, Math.min(1, mv * 0.72));
    if (engine) {
      const now = Tone.now();
      engine.musicGain.gain.rampTo(mv * 0.86, 0.04, now);
      engine.sfxGain.gain.rampTo(sv * 0.90, 0.03, now);
    }
    if (volLin(Settings.data.musicVol) <= 0 && (repeatId !== null || extAudio || pendingKind)) stopMusic();
  }

  function applyTrackPalette(tr) {
    if (!engine || !tr) return;
    const p = tr.palette;
    if (tr.reverb) {
      engine.reverb.decay = tr.reverb.decay ?? 2.4;
      engine.reverbSend.gain.value = tr.reverb.wet ?? 0.24;
    }
    if (tr.delay) {
      try { engine.delay.delayTime.value = tr.delay.time ?? '8n.'; } catch (e) {}
      engine.delay.feedback.value = tr.delay.feedback ?? 0.28;
      engine.delaySend.gain.value = tr.delay.wet ?? 0.14;
    }
    if (p.lead) {
      engine.leadFilter.frequency.value = p.lead.cutoff ?? 3400;
      if (p.lead.kind === 'fm') {
        engine.leadFm.volume.value = p.lead.vol ?? -10;
        engine.leadFm.set({
          harmonicity: p.lead.harmonicity ?? 3.5,
          modulationIndex: p.lead.modIndex ?? 5.5,
          envelope: {
            attack: p.lead.attack ?? 0.01,
            decay: p.lead.decay ?? 0.32,
            sustain: p.lead.sustain ?? 0.24,
            release: p.lead.release ?? 0.55,
          },
        });
      } else {
        engine.lead.volume.value = p.lead.vol ?? -10;
        engine.lead.set({
          oscillator: { type: p.lead.osc || 'fatsawtooth', count: p.lead.count || 3, spread: p.lead.spread || 16 },
          envelope: {
            attack: p.lead.attack ?? 0.01,
            decay: p.lead.decay ?? 0.16,
            sustain: p.lead.sustain ?? 0.45,
            release: p.lead.release ?? 0.24,
          },
        });
      }
    }
    if (p.counter) {
      engine.counter.volume.value = p.counter.vol ?? -17;
      engine.counter.set({
        harmonicity: p.counter.harmonicity ?? 3,
        modulationIndex: p.counter.modIndex ?? 5,
        envelope: {
          attack: p.counter.attack ?? 0.008,
          decay: p.counter.decay ?? 0.2,
          sustain: p.counter.sustain ?? 0.14,
          release: p.counter.release ?? 0.28,
        },
      });
    }
    if (p.bass) {
      engine.bass.volume.value = p.bass.vol ?? -6;
      engine.bass.set({
        oscillator: { type: p.bass.osc || 'sawtooth' },
        filter: { Q: p.bass.Q ?? 2.2 },
        filterEnvelope: { baseFrequency: Math.max(90, (p.bass.cutoff ?? 700) * 0.28), octaves: 2.6 },
        envelope: {
          attack: p.bass.attack ?? 0.005,
          decay: p.bass.decay ?? 0.16,
          sustain: p.bass.sustain ?? 0.38,
          release: p.bass.release ?? 0.12,
        },
      });
    }
    if (p.pad) {
      engine.pad.volume.value = p.pad.vol ?? -18;
      engine.padFilter.frequency.value = p.pad.cutoff ?? 1350;
      // Keep FatOscillator type consistent (fattriangle vs fatsawtooth) for zero-glitch warm stereo pads
      const padOscType = p.pad.osc === 'triangle' ? 'fattriangle' : (p.pad.osc || 'fatsawtooth');
      engine.pad.set({
        oscillator: { type: padOscType, count: p.pad.count || 3, spread: p.pad.spread || 20 },
        envelope: {
          attack: p.pad.attack ?? 0.4,
          decay: p.pad.decay ?? 0.45,
          sustain: p.pad.sustain ?? 0.65,
          release: p.pad.release ?? 0.95,
        },
      });
    }
    if (p.arp) {
      engine.arp.volume.value = p.arp.vol ?? -16;
      engine.arp.set({
        harmonicity: p.arp.harmonicity ?? 2,
        modulationIndex: p.arp.modIndex ?? 3,
        envelope: {
          attack: p.arp.attack ?? 0.003,
          decay: p.arp.decay ?? 0.12,
          sustain: p.arp.sustain ?? 0.05,
          release: p.arp.release ?? 0.14,
        },
      });
    }
    applyIntensityMix();
  }

  function applyIntensityMix() {
    if (!engine || !currentTrack) return;
    const baseCut = currentTrack.filterCutoff ?? 4200;
    const mult = intensityLevel === 3 ? 1.65 : (intensityLevel === 2 ? 1.25 : 1.0);
    const targetCut = pausedState ? 780 : Math.min(11500, baseCut * mult);
    const now = Tone.now();
    try {
      engine.musicFilter.frequency.rampTo(targetCut, 0.22, now);
      const transport = Tone.getTransport();
      const targetBpm = currentTrack.bpm * (intensityLevel === 3 ? 1.055 : 1.0);
      transport.bpm.rampTo(targetBpm, 0.4, now);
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

  function duckSidechain(time, depth) {
    if (!engine || !depth) return;
    try {
      const g = engine.sidechain.gain;
      g.cancelScheduledValues(time);
      g.setValueAtTime(1.0, time);
      g.linearRampToValueAtTime(Math.max(0.28, 1.0 - depth), time + 0.008);
      g.exponentialRampToValueAtTime(1.0, time + 0.19);
    } catch (e) {}
  }

  function noteSpan(arr, idx, maxSteps = 8) {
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
    const stepDur = 60 / (tr.bpm * (intensityLevel === 3 ? 1.055 : 1.0)) / 4;

    // 1. Lush 4-note chord pad swell on every bar start
    if (stepInBar === 0 && sec.chords && sec.chords[bar]) {
      const freqs = sec.chords[bar].map(midiHz);
      engine.pad.triggerAttackRelease(freqs, stepDur * 15.2, time, 0.72);
    }

    // 2. Bassline (with resonant filter punch)
    const bn = sec.bass[s];
    if (bn) {
      const bSpan = Math.min(3, noteSpan(sec.bass, s, 3));
      const bTime = safeT('bass', time, 0.005);
      engine.bass.triggerAttackRelease(midiHz(bn), stepDur * (bSpan * 0.92), bTime, stepInBar % 4 === 0 ? 0.92 : 0.74);
    }

    // 3. Lead melody (legato-aware duration; routes FM worlds to real Tone.FMSynth!)
    const ln = sec.lead[s];
    if (ln) {
      const lSpan = noteSpan(sec.lead, s, 6);
      const vel = (stepInBar % 4 === 0 ? 0.9 : 0.76) * (intensityLevel === 3 ? 1.05 : 1.0);
      const leadVoice = (tr.palette.lead && tr.palette.lead.kind === 'fm') ? engine.leadFm : engine.lead;
      leadVoice.triggerAttackRelease(midiHz(ln), stepDur * Math.max(0.75, lSpan * 0.88), time, Math.min(1, vel));
      // Overdrive octave shimmer layer for final intensity
      if (intensityLevel === 3) {
        engine.counter.triggerAttackRelease(midiHz(ln + 12), stepDur * Math.min(2.2, lSpan * 0.7), time, 0.42);
      }
    }

    // 4. Counter-melody / FM Bell hook (always active in Section B, or Intensity >= 2)
    const cn = sec.counter && sec.counter[s];
    if (cn && (secIdx === 1 || intensityLevel >= 2 || stepInBar % 4 === 0)) {
      const cSpan = noteSpan(sec.counter, s, 5);
      engine.counter.triggerAttackRelease(midiHz(cn), stepDur * Math.max(0.8, cSpan * 0.78), time, intensityLevel >= 2 ? 0.72 : 0.54);
    }

    // 5. Sparkling stereo Arp (sparse in Section A, full shimmer in Section B / Intensity >= 2)
    const chord = sec.chords && sec.chords[bar];
    const pat = tr.arpPattern || [0, 1, 2, 3];
    const playArp = secIdx === 1 || intensityLevel >= 2 || stepInBar % 2 === 0;
    if (chord && playArp) {
      const pIdx = pat[stepInBar % pat.length];
      const note = pIdx === 4 ? chord[0] + 12 : chord[pIdx % chord.length] + 12;
      engine.arp.triggerAttackRelease(midiHz(note), stepDur * 0.72, time, intensityLevel >= 2 ? 0.62 : 0.42);
    }

    // 6. Dual-lane Drums (Kick/Snare/Clap/Tom/Rim) + Hats/Crash
    const dStr = sec.drums[bar] || '';
    const hStr = (sec.hats && sec.hats[bar]) || '';
    const dc = dStr[stepInBar] || '.';
    const hc = hStr[stepInBar] || '.';

    if (dc === 'k') {
      engine.kick.triggerAttackRelease('C1', '8n', safeT('kick', time), 0.92);
      duckSidechain(time, tr.sidechain ?? 0.38);
    } else if (dc === 'K') {
      engine.subKick.triggerAttackRelease('B0', '8n', safeT('subKick', time), 1.0);
      duckSidechain(time, Math.min(0.68, (tr.sidechain ?? 0.42) + 0.14));
    } else if (dc === 's') {
      engine.snareNoise.triggerAttackRelease('16n', safeT('snareN', time), 0.85);
      engine.snareBody.triggerAttackRelease('D3', '16n', safeT('snareB', time), 0.72);
    } else if (dc === 'c') {
      engine.clap.triggerAttackRelease('16n', safeT('clap', time), 0.82);
    } else if (dc === 'S') {
      engine.snareNoise.triggerAttackRelease('16n', safeT('snareN', time), 0.95);
      engine.snareBody.triggerAttackRelease('D3', '16n', safeT('snareB', time), 0.84);
      engine.clap.triggerAttackRelease('16n', safeT('clap', time), 0.68);
    } else if (dc === 't') {
      engine.tom.triggerAttackRelease('G2', '16n', safeT('tom', time), 0.84);
    } else if (dc === 'T') {
      engine.tom.triggerAttackRelease('D2', '8n', safeT('tom', time), 0.90);
    } else if (dc === 'r') {
      engine.rim.triggerAttackRelease('E5', '32n', safeT('rim', time), 0.65);
    }

    if (hc === 'h' || hc === 'p') {
      engine.hatClosed.triggerAttackRelease('32n', safeT('hatC', time), hc === 'p' ? 0.45 : (stepInBar % 2 === 0 ? 0.72 : 0.46));
    } else if (hc === 'o') {
      engine.hatOpen.triggerAttackRelease('8n', safeT('hatO', time), 0.75);
    } else if (hc === 'x') {
      engine.crash.triggerAttackRelease('2n', safeT('crash', time), 0.82);
    }

    // Extra overdrive off-beat closed hat sheen for Phase 3 energy
    if (intensityLevel === 3 && hc === '.' && stepInBar % 2 === 1) {
      engine.hatClosed.triggerAttackRelease('32n', safeT('hatC', time), 0.40);
    }

    stepCounter++;
  }

  /* ---- Layered Studio Combat & UI SFX ---- */
  function playSfx(name, opts) {
    const e = initEngine();
    if (!e || Settings.data.sfxVol <= 0) return;
    if (Tone.getContext().state !== 'running') {
      try { Tone.start().catch(() => {}); } catch (err) {}
    }
    const now = Tone.now() + 0.002;
    const j = jitter(0.045);

    switch (name) {
      case 'pistol': {
        e.sfxTone.triggerAttackRelease(580 * j, 0.06, now, 0.62);
        e.sfxLow.triggerAttackRelease(170 * j, 0.065, safeT('sfxLow', now), 0.42);
        break;
      }
      case 'shotgun': {
        e.sfxNoiseFilter.frequency.setValueAtTime(2400, now);
        e.sfxNoise.triggerAttackRelease(0.15, safeT('sfxNoise', now), 0.92);
        e.sfxLow.triggerAttackRelease(110 * j, 0.14, safeT('sfxLow', now), 0.82);
        break;
      }
      case 'laser': {
        const lt = safeT('sfxLead', now);
        e.sfxLead.triggerAttackRelease(1280 * j, 0.14, lt, 0.56);
        e.sfxLead.frequency.exponentialRampToValueAtTime(220 * j, lt + 0.13);
        e.sfxFm.triggerAttackRelease(980 * j, 0.11, now, 0.36);
        break;
      }
      case 'sword': {
        const combo = (opts && opts.combo) ? opts.combo : 1;
        const mult = combo === 3 ? 1.48 : (combo === 2 ? 1.22 : 1.0);
        e.sfxNoiseFilter.frequency.setValueAtTime(3400 * mult, now);
        e.sfxNoise.triggerAttackRelease(combo === 3 ? 0.16 : 0.10, safeT('sfxNoise', now), combo === 3 ? 0.84 : 0.60);
        if (combo === 3) {
          e.sfxFm.triggerAttackRelease([523, 784, 1047], 0.22, now, 0.55);
          e.sfxLow.triggerAttackRelease(135, 0.16, safeT('sfxLow', now), 0.72);
        } else {
          e.sfxFm.triggerAttackRelease(640 * mult * j, 0.10, now, 0.42);
        }
        break;
      }
      case 'grenade': {
        e.sfxNoiseFilter.frequency.setValueAtTime(1600, now);
        e.sfxNoise.triggerAttackRelease(0.06, safeT('sfxNoise', now), 0.50);
        e.sfxLow.triggerAttackRelease(190 * j, 0.12, safeT('sfxLow', now), 0.62);
        break;
      }
      case 'seeker': {
        const lt = safeT('sfxLead', now);
        e.sfxFm.triggerAttackRelease(660 * j, 0.12, now, 0.44);
        e.sfxLead.triggerAttackRelease(520 * j, 0.14, lt, 0.36);
        e.sfxLead.frequency.exponentialRampToValueAtTime(1320 * j, lt + 0.13);
        break;
      }
      case 'jump': {
        e.sfxTone.triggerAttackRelease(260, 0.08, now, 0.46);
        e.sfxTone.triggerAttackRelease(440, 0.09, now + 0.03, 0.36);
        break;
      }
      case 'jump2': {
        e.sfxFm.triggerAttackRelease(480, 0.10, now, 0.42);
        e.sfxTone.triggerAttackRelease(880, 0.11, now + 0.025, 0.32);
        break;
      }
      case 'land': {
        e.sfxLow.triggerAttackRelease(95, 0.07, safeT('sfxLow', now), 0.44);
        e.sfxNoiseFilter.frequency.setValueAtTime(750, now);
        e.sfxNoise.triggerAttackRelease(0.05, safeT('sfxNoise', now), 0.28);
        break;
      }
      case 'swap': {
        e.sfxFm.triggerAttackRelease(740, 0.05, now, 0.32);
        e.sfxTone.triggerAttackRelease(1040, 0.04, now + 0.02, 0.24);
        break;
      }
      case 'hurt': {
        e.sfxNoiseFilter.frequency.setValueAtTime(1500, now);
        e.sfxNoise.triggerAttackRelease(0.11, safeT('sfxNoise', now), 0.72);
        e.sfxLow.triggerAttackRelease(140, 0.20, safeT('sfxLow', now), 0.78);
        break;
      }
      case 'playerDie': {
        e.sfxTone.triggerAttackRelease(392, 0.15, now, 0.65);
        e.sfxTone.triggerAttackRelease(294, 0.15, now + 0.14, 0.65);
        e.sfxTone.triggerAttackRelease(196, 0.36, now + 0.28, 0.70);
        e.sfxLow.triggerAttackRelease(90, 0.42, safeT('sfxLow', now + 0.28), 0.85);
        break;
      }
      case 'enemyDie': {
        e.sfxNoiseFilter.frequency.setValueAtTime(2200, now);
        e.sfxNoise.triggerAttackRelease(0.14, safeT('sfxNoise', now), 0.68);
        e.sfxLow.triggerAttackRelease(160 * j, 0.14, safeT('sfxLow', now), 0.64);
        break;
      }
      case 'bossHit': {
        e.sfxLow.triggerAttackRelease(138 * j, 0.07, safeT('sfxLow', now), 0.62);
        e.sfxFm.triggerAttackRelease(220 * j, 0.05, now, 0.30);
        break;
      }
      case 'phaseShift': {
        const lt = safeT('sfxLead', now);
        e.sfxLead.triggerAttackRelease(110, 0.42, lt, 0.78);
        e.sfxLead.frequency.exponentialRampToValueAtTime(480, lt + 0.38);
        e.sfxFm.triggerAttackRelease([220, 330, 440], 0.48, now + 0.12, 0.56);
        e.sfxNoiseFilter.frequency.setValueAtTime(1600, now);
        e.sfxNoise.triggerAttackRelease(0.32, safeT('sfxNoise', now), 0.62);
        break;
      }
      case 'bossDie': {
        e.sfxNoiseFilter.frequency.setValueAtTime(1800, now);
        e.sfxNoise.triggerAttackRelease(0.75, safeT('sfxNoise', now), 0.96);
        e.sfxLow.triggerAttackRelease(78, 0.68, safeT('sfxLow', now), 1.0);
        e.sfxFm.triggerAttackRelease([110, 165, 220], 0.85, now + 0.08, 0.62);
        break;
      }
      case 'slam': {
        e.sfxLow.triggerAttackRelease(68, 0.34, safeT('sfxLow', now), 0.98);
        e.sfxNoiseFilter.frequency.setValueAtTime(1050, now);
        e.sfxNoise.triggerAttackRelease(0.28, safeT('sfxNoise', now), 0.85);
        break;
      }
      case 'pickup': {
        [659, 988, 1319].forEach((f, i) => e.sfxFm.triggerAttackRelease(f, 0.18, now + i * 0.075, 0.48));
        break;
      }
      case 'checkpoint': {
        [523, 659, 784].forEach((f, i) => e.sfxFm.triggerAttackRelease(f, 0.22, now + i * 0.085, 0.44));
        break;
      }
      case 'door': {
        [330, 440, 554, 659].forEach((f, i) => e.sfxFm.triggerAttackRelease(f, 0.20, now + i * 0.075, 0.46));
        break;
      }
      case 'victory': {
        [523, 659, 784, 1047].forEach((f, i) => e.sfxFm.triggerAttackRelease(f, 0.26, now + i * 0.10, 0.56));
        e.sfxFm.triggerAttackRelease([523, 659, 784, 1047], 0.85, now + 0.45, 0.64);
        break;
      }
      case 'heal': {
        e.sfxFm.triggerAttackRelease(523, 0.16, now, 0.42);
        e.sfxFm.triggerAttackRelease(784, 0.20, now + 0.08, 0.44);
        e.sfxFm.triggerAttackRelease(1047, 0.26, now + 0.16, 0.40);
        break;
      }
      case 'boom': {
        e.sfxNoiseFilter.frequency.setValueAtTime(1450, now);
        e.sfxNoise.triggerAttackRelease(0.38, safeT('sfxNoise', now), 0.96);
        e.sfxLow.triggerAttackRelease(62, 0.36, safeT('sfxLow', now), 0.96);
        break;
      }
      case 'tell': {
        e.sfxFm.triggerAttackRelease(1047, 0.08, now, 0.38);
        break;
      }
      case 'dive': {
        const lt = safeT('sfxLead', now);
        e.sfxLead.triggerAttackRelease(920, 0.26, lt, 0.58);
        e.sfxLead.frequency.exponentialRampToValueAtTime(150, lt + 0.24);
        break;
      }
      case 'uiMove': {
        e.sfxTone.triggerAttackRelease(740, 0.035, now, 0.28);
        break;
      }
      case 'uiSelect': {
        e.sfxFm.triggerAttackRelease(587, 0.09, now, 0.40);
        e.sfxFm.triggerAttackRelease(880, 0.12, now + 0.04, 0.34);
        break;
      }
      case 'pause': {
        e.sfxTone.triggerAttackRelease(520, 0.09, now, 0.38);
        e.sfxTone.triggerAttackRelease(330, 0.11, now + 0.05, 0.32);
        break;
      }
      case 'dash': {
        e.sfxNoiseFilter.frequency.setValueAtTime(3800, now);
        e.sfxNoise.triggerAttackRelease(0.11, safeT('sfxNoise', now), 0.52);
        e.sfxFm.triggerAttackRelease(620 * j, 0.08, now, 0.34);
        e.sfxFm.triggerAttackRelease(980 * j, 0.07, now + 0.03, 0.28);
        break;
      }
      case 'core': {
        [784, 1047, 1319, 1568].forEach((f, i) =>
          e.sfxFm.triggerAttackRelease(f, 0.22, now + i * 0.055, 0.46));
        break;
      }
      case 'rank': {
        e.sfxFm.triggerAttackRelease([523, 659, 784, 1047], 0.55, now, 0.52);
        e.sfxLow.triggerAttackRelease(130, 0.22, safeT('sfxLow', now), 0.58);
        break;
      }
      case 'spring': {
        const lt = safeT('sfxLead', now);
        e.sfxLead.triggerAttackRelease(240, 0.22, lt, 0.52);
        e.sfxLead.frequency.exponentialRampToValueAtTime(980, lt + 0.18);
        e.sfxFm.triggerAttackRelease(784, 0.16, now + 0.03, 0.34);
        break;
      }
      case 'crumble': {
        e.sfxNoiseFilter.frequency.setValueAtTime(900, now);
        e.sfxNoise.triggerAttackRelease(0.16, safeT('sfxNoise', now), 0.58);
        e.sfxLow.triggerAttackRelease(95, 0.14, safeT('sfxLow', now), 0.54);
        break;
      }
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
      a.volume = Math.max(0, Math.min(1, volLin(Settings.data.musicVol) * 0.72));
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
    if (Settings.data.musicVol <= 0) { stopMusic(); return; }
    if (currentKind === kind && (repeatId !== null || extAudio)) return;

    const extPath = EXTERNAL_TRACKS[kind];
    if (extPath && !extFailed[kind]) {
      if (startExternal(kind, extPath)) return;
    }

    const e = initEngine();
    if (!e) return;

    const map = trackMap();
    const tr = map[kind] ?? map.grass;
    if (!tr) return;

    if (Tone.getContext().state !== 'running') {
      pendingKind = kind;
      try { Tone.start().catch(() => {}); } catch (err) {}
      return;
    }

    stopMusic();
    pendingKind = null;
    currentKind = kind;
    currentTrack = tr;
    stepCounter = 0;

    try {
      const transport = Tone.getTransport();
      transport.cancel(0);
      transport.bpm.value = tr.bpm * (intensityLevel === 3 ? 1.055 : 1.0);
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
    setIntensity,
    setPaused,
    paused: () => pausedState,
    intensity: () => intensityLevel,
    tracks: () => Object.keys(trackMap()),
    engineName: () => (hasTone() ? 'tone' : 'noop'),
    EXTERNAL_TRACKS,
  };
})();
window.Sound = Sound;
