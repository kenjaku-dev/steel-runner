/* =============================================================
 * systems/sound.js — key-free upgraded WebAudio engine + opt-in
 * drop-in hook for user-generated music tracks (EXTERNAL_TRACKS).
 *
 * Upgrades over v0.8:
 *  - Warm master lowpass filter (~10.5 kHz) + DynamicsCompressor
 *  - Subtle algorithmic feedback delay bus for atmospheric worlds
 *  - Soft filtered leads + sustained chord pad swells per bar
 *  - Micro pitch variation (±4%) on repeated combat SFX
 *  - Smooth live volume ramping via Sound.setVolume()
 *  - New SFX: swap, land, phaseShift
 *
 * Drop-in music later (see assets/music/README.md): populate
 * EXTERNAL_TRACKS below (empty by default = zero failed requests).
 * ============================================================= */
const Sound = (() => {
  // Leave empty until you generate & place your own audio files.
  // Example: grass: 'assets/music/grass.mp3'
  const EXTERNAL_TRACKS = {};

  let ctx = null, sfx = null, music = null, musicBus = null, master = null, warmth = null;
  let delayNode = null, delayFb = null, delayWet = null;
  let noiseBuf = null;
  let musicTimer = null, musicStep = 0, musicNext = 0;
  let musicSong = null, song = null;
  let extAudio = null, extFailed = {};

  function init() {
    if (ctx) return ctx;
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      sfx = ctx.createGain();
      music = ctx.createGain();
      musicBus = ctx.createBiquadFilter ? ctx.createBiquadFilter() : music;
      if (musicBus !== music) {
        musicBus.type = 'lowpass';
        musicBus.frequency.value = 3600;
        musicBus.Q.value = 0.7;
        music.connect(musicBus);
      }

      // Warm master tone filter glues harsh square/saw edges softly
      warmth = ctx.createBiquadFilter ? ctx.createBiquadFilter() : null;
      const postTarget = warmth || ctx.destination;
      if (warmth) {
        warmth.type = 'lowpass';
        warmth.frequency.value = 10500;
        warmth.Q.value = 0.4;
      }

      if (ctx.createDynamicsCompressor) {
        master = ctx.createDynamicsCompressor();
        master.threshold.value = -16;
        master.knee.value = 22;
        master.ratio.value = 4.5;
        master.attack.value = 0.005;
        master.release.value = 0.24;
        sfx.connect(master);
        musicBus.connect(master);
        master.connect(postTarget);
      } else {
        sfx.connect(postTarget);
        musicBus.connect(postTarget);
      }
      if (warmth) warmth.connect(ctx.destination);

      // Subtle feedback delay send for atmospheric depth
      if (ctx.createDelay) {
        delayNode = ctx.createDelay(0.6);
        delayFb = ctx.createGain();
        delayWet = ctx.createGain();
        delayNode.delayTime.value = 0.19;
        delayFb.gain.value = 0.28;
        delayWet.gain.value = 0.10;
        musicBus.connect(delayNode);
        delayNode.connect(delayFb);
        delayFb.connect(delayNode);
        delayNode.connect(delayWet);
        delayWet.connect(master || postTarget);
      }

      // 0.4s noise buffer for percussion & impacts
      noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.4), ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      setVolume();
    } catch (e) { ctx = null; }
    return ctx;
  }

  const vol = (v) => Math.max(0, Math.min(1, v / 10));
  const jitter = (pct = 0.04) => 1 + (Math.random() * 2 - 1) * pct;

  function setVolume() {
    const mv = vol(Settings.data.musicVol);
    const sv = vol(Settings.data.sfxVol);
    if (extAudio) {
      extAudio.volume = Math.max(0, Math.min(1, mv * 0.72));
    }
    if (!ctx) return;
    const now = ctx.currentTime;
    if (sfx && sfx.gain.setTargetAtTime) sfx.gain.setTargetAtTime(sv * 0.88, now, 0.025);
    else if (sfx) sfx.gain.value = sv * 0.88;
    if (music && music.gain.setTargetAtTime) music.gain.setTargetAtTime(mv * 0.92, now, 0.03);
    else if (music) music.gain.value = mv * 0.92;
    if (mv <= 0 && (musicTimer || extAudio)) stopMusic();
  }

  function sfxOut() {
    init();
    if (!ctx) return null;
    if (ctx.state === 'suspended') ctx.resume();
    sfx.gain.value = vol(Settings.data.sfxVol) * 0.88;
    return sfx;
  }

  function tone(dst, when, freq0, freq1, dur, type, vol0, cutoff) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, freq0), when);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, freq1), when + dur);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(vol0, when + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0002, when + dur);

    if (cutoff && ctx.createBiquadFilter) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(cutoff, when);
      o.connect(f); f.connect(g);
    } else {
      o.connect(g);
    }
    g.connect(dst);
    o.start(when); o.stop(when + dur + 0.025);
  }

  function noise(dst, when, dur, vol0, rate, cutoff) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.playbackRate.value = rate ?? 1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(vol0, when + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0002, when + dur);
    if (cutoff && ctx.createBiquadFilter) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(cutoff, when);
      src.connect(f); f.connect(g);
    } else {
      src.connect(g);
    }
    g.connect(dst);
    src.start(when); src.stop(when + dur + 0.025);
  }

  const t = () => ctx.currentTime;

  const fx = {
    pistol: (dst) => { const j = jitter(0.045); tone(dst, t(), 520 * j, 155 * j, 0.09, 'square', 0.22, 2400); },
    shotgun: (dst) => {
      const j = jitter(0.04);
      noise(dst, t(), 0.16, 0.30, 0.65 * j, 2200);
      tone(dst, t(), 220 * j, 52, 0.13, 'sawtooth', 0.24, 1400);
    },
    laser: (dst) => {
      const j = jitter(0.03);
      tone(dst, t(), 1450 * j, 200 * j, 0.14, 'sawtooth', 0.18, 3200);
      tone(dst, t(), 920 * j, 340 * j, 0.10, 'triangle', 0.10);
    },
    sword: (dst) => {
      const j = jitter(0.05);
      noise(dst, t(), 0.10, 0.22, 2.1 * j, 4200);
      tone(dst, t(), 960 * j, 240 * j, 0.11, 'sawtooth', 0.13, 2800);
    },
    grenade: (dst) => {
      noise(dst, t(), 0.06, 0.18, 0.6, 1600);
      tone(dst, t(), 180, 68, 0.12, 'triangle', 0.22);
    },
    seeker: (dst) => {
      const j = jitter(0.035);
      tone(dst, t(), 600 * j, 1280 * j, 0.11, 'triangle', 0.15);
      noise(dst, t(), 0.08, 0.09, 2.0, 2600);
    },
    jump: (dst) => tone(dst, t(), 240, 560, 0.09, 'triangle', 0.18),
    jump2: (dst) => {
      tone(dst, t(), 420, 920, 0.10, 'triangle', 0.16);
      noise(dst, t(), 0.05, 0.06, 2.4, 3000);
    },
    land: (dst) => {
      noise(dst, t(), 0.06, 0.13, 0.45, 700);
      tone(dst, t(), 115, 48, 0.07, 'sine', 0.16);
    },
    swap: (dst) => {
      tone(dst, t(), 680, 980, 0.04, 'triangle', 0.09);
      noise(dst, t(), 0.02, 0.06, 3.0, 3200);
    },
    hurt: (dst) => {
      noise(dst, t(), 0.09, 0.22, 0.7, 1400);
      tone(dst, t(), 320, 72, 0.19, 'sawtooth', 0.24, 1500);
    },
    playerDie: (dst) => {
      tone(dst, t(), 400, 280, 0.14, 'square', 0.24, 2000);
      tone(dst, t() + 0.13, 290, 180, 0.14, 'square', 0.24, 1700);
      tone(dst, t() + 0.26, 190, 52, 0.34, 'sawtooth', 0.26, 1200);
    },
    enemyDie: (dst) => {
      const j = jitter(0.06);
      noise(dst, t(), 0.14, 0.24, 1.3 * j, 2200);
      tone(dst, t(), 260 * j, 48, 0.13, 'square', 0.18, 1600);
    },
    bossHit: (dst) => { const j = jitter(0.05); tone(dst, t(), 155 * j, 82, 0.06, 'square', 0.18, 1200); },
    phaseShift: (dst) => {
      tone(dst, t(), 110, 420, 0.36, 'sawtooth', 0.22, 1800);
      tone(dst, t() + 0.12, 520, 240, 0.34, 'square', 0.14, 2200);
      noise(dst, t(), 0.28, 0.18, 0.55, 1100);
    },
    bossDie: (dst) => {
      noise(dst, t(), 0.65, 0.34, 0.45, 1600);
      tone(dst, t(), 200, 34, 0.62, 'sawtooth', 0.28, 1400);
      tone(dst, t() + 0.18, 140, 28, 0.48, 'triangle', 0.22);
    },
    slam: (dst) => { noise(dst, t(), 0.30, 0.32, 0.38, 1000); tone(dst, t(), 95, 32, 0.26, 'sine', 0.30); },
    pickup: (dst) => {
      tone(dst, t(), 660, 660, 0.07, 'triangle', 0.20);
      tone(dst, t() + 0.08, 990, 990, 0.12, 'triangle', 0.20);
      tone(dst, t() + 0.16, 1320, 1320, 0.14, 'sine', 0.14);
    },
    checkpoint: (dst) => {
      tone(dst, t(), 523, 659, 0.10, 'triangle', 0.18);
      tone(dst, t() + 0.09, 659, 784, 0.14, 'triangle', 0.16);
    },
    door: (dst) => {
      [330, 440, 554, 659].forEach((f, i) =>
        tone(dst, t() + i * 0.08, f, f, 0.12, 'triangle', 0.18));
    },
    victory: (dst) => {
      [523, 659, 784, 1047, 784, 1047].forEach((f, i) =>
        tone(dst, t() + i * 0.11, f, f, 0.16, 'triangle', 0.20));
    },
    heal: (dst) => {
      tone(dst, t(), 520, 780, 0.12, 'sine', 0.18);
      tone(dst, t() + 0.09, 780, 1170, 0.16, 'triangle', 0.16);
    },
    boom: (dst) => {
      noise(dst, t(), 0.38, 0.38, 0.48, 1500);
      tone(dst, t(), 130, 28, 0.32, 'sawtooth', 0.28, 900);
    },
    tell: (dst) => tone(dst, t(), 960, 1020, 0.06, 'triangle', 0.13),
    dive: (dst) => tone(dst, t(), 920, 165, 0.26, 'sawtooth', 0.20, 2200),
    uiMove: (dst) => tone(dst, t(), 680, 720, 0.032, 'triangle', 0.10),
    uiSelect: (dst) => tone(dst, t(), 440, 880, 0.08, 'triangle', 0.16),
    pause: (dst) => tone(dst, t(), 480, 250, 0.10, 'triangle', 0.16),
  };

  function play(name) {
    const dst = sfxOut();
    if (!dst || !fx[name]) return;
    try { fx[name](dst); } catch (e) {}
  }

  /* ---- 10 themed WebAudio tracks (with pad swell + delay wet) ---- */
  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
  const bassOf = (roots, pat) => roots.flatMap((r) => pat.map((o) => (o === null ? 0 : r + o)));
  const arpOf = (chords) => chords.flatMap((c) => Array.from({ length: 16 }, (_, i) => c[i % c.length]));

  const SONGS = {
    grass: {
      bpm: 126, leadWave: 'square', leadVol: 0.11, bassVol: 0.38, arpVol: 0.045, padVol: 0.055, drumsVol: 0.80, wet: 0.10,
      roots: [45, 41, 36, 43],
      bassPat: [0, null, null, 0, null, null, 0, null, 12, null, null, 0, null, null, 7, null],
      lead: [
        76, 0, 0, 72, 0, 74, 0, 72, 69, 0, 0, 72, 0, 74, 76, 0,
        74, 0, 0, 69, 0, 72, 0, 74, 72, 0, 0, 69, 0, 65, 0, 0,
        72, 0, 0, 67, 0, 72, 0, 76, 79, 0, 76, 0, 72, 0, 76, 0,
        74, 0, 72, 0, 67, 0, 72, 0, 69, 0, 0, 0, 67, 0, 69, 0,
      ],
      arpChords: [[57, 60, 64, 69], [53, 57, 60, 65], [48, 55, 60, 64], [55, 59, 62, 67]],
      drums: ['k..hs..hk..hs..h', 'k..hs..hk..hs..h', 'k..hs..hk..hs..h', 'k.hhs..hk..hs.hh'],
    },
    desert: {
      bpm: 104, leadWave: 'square', leadVol: 0.11, bassVol: 0.36, arpVol: 0.04, padVol: 0.06, drumsVol: 0.72, wet: 0.14,
      roots: [38, 46, 41, 36],
      bassPat: [0, null, null, null, 0, null, null, 7, 0, null, null, null, 10, null, 7, null],
      lead: [
        74, 0, 0, 0, 72, 0, 74, 0, 70, 0, 0, 0, 0, 0, 0, 0,
        65, 0, 0, 0, 63, 0, 65, 0, 62, 0, 0, 0, 0, 0, 0, 0,
        70, 0, 0, 65, 0, 69, 0, 70, 72, 0, 0, 70, 0, 69, 0, 0,
        65, 0, 63, 0, 62, 0, 0, 0, 60, 0, 0, 0, 0, 0, 0, 0,
      ],
      arpChords: [[50, 53, 57, 62], [46, 50, 53, 58], [53, 57, 60, 65], [48, 52, 55, 60]],
      drums: ['k.......s.....h.', 'k.......s....h..', 'k.......s.....h.', 'k.....k.s...h.h.'],
    },
    mine: {
      bpm: 92, leadWave: 'triangle', leadVol: 0.16, bassVol: 0.40, arpVol: 0.04, padVol: 0.075, drumsVol: 0.68, echo: 0.16, wet: 0.24,
      roots: [40, 36, 45, 47],
      bassPat: [0, null, null, null, null, null, 0, null, 0, null, 7, null, null, null, 7, null],
      lead: [
        76, 0, 0, 0, 0, 0, 0, 0, 74, 0, 0, 0, 0, 0, 0, 0,
        71, 0, 0, 0, 0, 0, 0, 0, 67, 0, 0, 0, 0, 0, 0, 0,
        69, 0, 0, 71, 0, 0, 74, 0, 76, 0, 0, 0, 0, 0, 74, 0,
        71, 0, 0, 0, 74, 0, 71, 0, 68, 0, 0, 0, 0, 0, 0, 0,
      ],
      arpChords: [[52, 55, 59, 64], [48, 52, 55, 60], [45, 52, 57, 60], [47, 51, 54, 59]],
      drums: ['k.......s...h...', 'k.......s...h..k', 'k.......s...h...', 'k..k....s..hh.h.'],
    },
    factory: {
      bpm: 148, leadWave: 'sawtooth', leadVol: 0.09, bassVol: 0.40, arpVol: 0.045, padVol: 0.04, drumsVol: 0.90, wet: 0.08,
      roots: [36, 44, 46, 43],
      bassPat: [0, 0, null, 0, 0, null, 0, null, 0, 0, null, 0, 12, 0, 7, 0],
      lead: [
        72, 0, 72, 0, 75, 0, 72, 0, 70, 0, 72, 0, 75, 0, 79, 0,
        75, 0, 0, 0, 72, 0, 0, 0, 68, 0, 70, 0, 72, 0, 0, 0,
        70, 0, 70, 0, 74, 0, 70, 0, 75, 0, 70, 0, 74, 0, 79, 0,
        79, 0, 79, 0, 74, 0, 71, 0, 79, 0, 0, 0, 67, 0, 0, 0,
      ],
      arpChords: [[48, 51, 55, 60], [44, 48, 51, 56], [46, 50, 53, 58], [43, 47, 50, 55]],
      drums: ['k.h.k.h.s.h.k.hh', 'k.h.k.h.s.h.k.hh', 'k.h.k.h.s.h.k.hh', 'k.hkk.h.s.hhk.h.'],
    },
    boss: {
      bpm: 164, leadWave: 'square', leadVol: 0.11, bassVol: 0.44, arpVol: 0.05, padVol: 0.05, drumsVol: 0.96, wet: 0.10,
      roots: [45, 45, 41, 40],
      bassPat: [0, 0, 12, 0, 7, 0, 12, 0, 0, 0, 12, 0, 10, 0, 7, 0],
      lead: [
        69, 0, 69, 72, 76, 0, 72, 0, 69, 0, 69, 72, 76, 0, 80, 0,
        76, 0, 80, 0, 81, 0, 80, 0, 76, 0, 72, 0, 69, 0, 0, 0,
        77, 0, 77, 81, 0, 77, 0, 81, 84, 0, 81, 0, 77, 0, 0, 0,
        68, 0, 68, 71, 0, 68, 0, 71, 75, 0, 71, 0, 68, 0, 64, 0,
      ],
      arpChords: [[57, 60, 64, 69], [57, 60, 64, 69], [53, 57, 60, 65], [52, 56, 59, 64]],
      drums: ['k.hks.hks.hk.s.h', 'k.hks.hks.hk.s.h', 'k.hks.hks.hk.s.h', 'kkhhk.hks.hks.hh'],
    },
    jungle: {
      bpm: 118, leadWave: 'triangle', leadVol: 0.15, bassVol: 0.38, arpVol: 0.045, padVol: 0.06, drumsVol: 0.78, wet: 0.14,
      roots: [48, 43, 45, 41],
      bassPat: [0, null, 0, null, 7, null, 0, null, 0, null, 10, null, 7, null, 12, null],
      lead: [
        72, 0, 76, 0, 79, 0, 76, 0, 72, 0, 67, 0, 72, 0, 76, 0,
        74, 0, 71, 0, 74, 0, 79, 0, 74, 0, 71, 0, 67, 0, 71, 0,
        69, 0, 72, 0, 76, 0, 72, 0, 81, 0, 79, 0, 76, 0, 72, 0,
        77, 0, 74, 0, 72, 0, 69, 0, 72, 0, 74, 0, 72, 0, 69, 0,
      ],
      arpChords: [[48, 55, 60, 64], [43, 50, 55, 59], [45, 52, 57, 60], [41, 48, 53, 57]],
      drums: ['k..hs..kk..hs.h.', 'k..hs..kk..hs..h', 'k..hs..kk..hs.h.', 'k.hhss.kkhhss.hh'],
    },
    ice: {
      bpm: 96, leadWave: 'triangle', leadVol: 0.15, bassVol: 0.38, arpVol: 0.045, padVol: 0.085, drumsVol: 0.62, echo: 0.22, wet: 0.26,
      roots: [40, 36, 43, 38],
      bassPat: [0, null, null, null, null, null, 0, null, null, null, 7, null, null, null, null, null],
      lead: [
        79, 0, 0, 0, 76, 0, 0, 0, 74, 0, 0, 0, 71, 0, 0, 0,
        72, 0, 0, 0, 71, 0, 0, 0, 67, 0, 0, 0, 0, 0, 0, 0,
        79, 0, 0, 0, 78, 0, 0, 0, 74, 0, 0, 0, 71, 0, 0, 0,
        72, 0, 74, 0, 76, 0, 0, 0, 74, 0, 0, 0, 0, 0, 0, 0,
      ],
      arpChords: [[52, 59, 64, 67], [48, 55, 60, 64], [55, 62, 67, 71], [50, 57, 62, 66]],
      drums: ['k.......s...h...', 'k.......s...h...', 'k.......s...h..k', 'k...h...s...h...'],
    },
    sky: {
      bpm: 112, leadWave: 'square', leadVol: 0.095, bassVol: 0.34, arpVol: 0.075, padVol: 0.08, drumsVol: 0.66, wet: 0.20,
      roots: [38, 45, 47, 43],
      bassPat: [0, null, null, 7, null, null, 0, null, 0, null, null, 7, null, null, 12, null],
      lead: [
        74, 0, 78, 0, 81, 0, 78, 0, 74, 0, 78, 0, 81, 0, 85, 0,
        81, 0, 76, 0, 73, 0, 76, 0, 81, 0, 76, 0, 73, 0, 0, 0,
        75, 0, 78, 0, 82, 0, 78, 0, 75, 0, 78, 0, 82, 0, 86, 0,
        79, 0, 74, 0, 71, 0, 74, 0, 79, 0, 83, 0, 86, 0, 0, 0,
      ],
      arpChords: [[50, 57, 62, 66], [45, 52, 57, 61], [47, 54, 59, 63], [43, 50, 55, 59]],
      drums: ['k...h...s.h.h...', 'k...h...s.h.h...', 'k...h...s.h.h...', 'k...h..ks.hh.h..'],
    },
    volcano: {
      bpm: 152, leadWave: 'sawtooth', leadVol: 0.09, bassVol: 0.42, arpVol: 0.045, padVol: 0.045, drumsVol: 0.90, wet: 0.09,
      roots: [40, 41, 43, 40],
      bassPat: [0, 0, null, 0, 0, null, 0, null, 0, 0, null, 0, 12, 0, 10, 0],
      lead: [
        76, 76, 0, 76, 79, 0, 76, 0, 76, 76, 0, 76, 83, 0, 79, 0,
        77, 77, 0, 77, 80, 0, 77, 0, 77, 77, 0, 77, 84, 0, 80, 0,
        79, 79, 0, 79, 83, 0, 79, 0, 86, 0, 84, 0, 83, 0, 79, 0,
        76, 0, 76, 0, 74, 0, 72, 0, 71, 0, 72, 0, 74, 0, 76, 0,
      ],
      arpChords: [[52, 55, 59, 64], [53, 57, 60, 65], [55, 59, 62, 67], [52, 55, 59, 64]],
      drums: ['k.hkk.h.s.hkk.h.', 'k.hkk.h.s.hkk.h.', 'k.hkk.h.s.hkk.h.', 'kkhhk.h.sshhkkhh'],
    },
    core: {
      bpm: 172, leadWave: 'square', leadVol: 0.11, bassVol: 0.44, arpVol: 0.05, padVol: 0.06, drumsVol: 0.96, wet: 0.16,
      roots: [38, 38, 36, 45],
      bassPat: [0, 0, 12, 0, 10, 0, 12, 0, 0, 0, 12, 0, 10, 0, 7, 0],
      lead: [
        74, 0, 74, 77, 81, 0, 77, 0, 74, 0, 74, 77, 81, 0, 86, 0,
        74, 0, 74, 77, 81, 0, 77, 0, 74, 0, 77, 0, 80, 0, 77, 0,
        72, 0, 72, 76, 79, 0, 76, 0, 72, 0, 72, 76, 79, 0, 84, 0,
        81, 0, 80, 0, 77, 0, 81, 0, 85, 0, 84, 0, 80, 0, 77, 0,
      ],
      arpChords: [[50, 53, 57, 62], [50, 53, 57, 62], [48, 52, 55, 60], [45, 49, 52, 57]],
      drums: ['kkhhks.hkkhhks.h', 'kkhhks.hkkhhks.h', 'kkhhks.hkkhhks.h', 'kkhhks.hkskkks.h'],
    },
  };

  for (const s of Object.values(SONGS)) {
    s.padRoots = s.roots.slice();
    s.bass = bassOf(s.roots, s.bassPat);
    s.arp = arpOf(s.arpChords);
    s.drums = s.drums.join('');
    delete s.roots; delete s.bassPat; delete s.arpChords;
  }

  function mNote(dst, when, freq, dur, type, vol0, attack = 0.008) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, when);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(vol0, when + attack);
    const rel = Math.max(when + attack + 0.01, when + dur - 0.04);
    g.gain.setValueAtTime(vol0, rel);
    g.gain.linearRampToValueAtTime(0.0001, when + dur);
    o.connect(g); g.connect(dst);
    o.start(when); o.stop(when + dur + 0.03);
  }

  function mKick(dst, when, v) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(148, when);
    o.frequency.exponentialRampToValueAtTime(38, when + 0.11);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(0.5 * v, when + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0002, when + 0.14);
    o.connect(g); g.connect(dst);
    o.start(when); o.stop(when + 0.17);
  }
  function mSnare(dst, when, v) {
    noise(dst, when, 0.09, 0.25 * v, 1.5, 3200);
    tone(dst, when, 185, 118, 0.06, 'triangle', 0.12 * v);
  }
  function mHat(dst, when, v) {
    noise(dst, when, 0.032, 0.13 * v, 3.3, 6000);
  }

  function schedule() {
    if (!ctx || !song) return;
    const v = vol(Settings.data.musicVol);
    const stepDur = 60 / song.bpm / 4;
    while (musicNext < ctx.currentTime + 0.12) {
      const when = Math.max(musicNext, ctx.currentTime);
      const i = musicStep % song.bass.length;
      const b = song.bass[i], l = song.lead[i], a = song.arp[i], d = song.drums[i];
      if (b) mNote(music, when, midi(b), stepDur * 1.7, 'triangle', v * song.bassVol);
      if (l) mNote(music, when, midi(l), stepDur * 1.65, song.leadWave, v * song.leadVol);
      if (a) mNote(music, when, midi(a), stepDur * 0.85, 'triangle', v * song.arpVol);
      // Warm sustained root+fifth chord pad swell at each bar start
      if (i % 16 === 0 && song.padVol) {
        const barIdx = Math.floor(i / 16) % song.padRoots.length;
        const r = song.padRoots[barIdx] + 12;
        mNote(music, when, midi(r), stepDur * 15.5, 'sine', v * song.padVol, 0.16);
        mNote(music, when, midi(r + 7), stepDur * 15.5, 'triangle', v * song.padVol * 0.55, 0.18);
      }
      if (d === 'k') mKick(music, when, v * song.drumsVol);
      else if (d === 's') mSnare(music, when, v * song.drumsVol);
      else if (d === 'h') mHat(music, when, v * song.drumsVol);
      if (song.echo && l) {
        mNote(music, when + song.echo, midi(l), stepDur, song.leadWave, v * song.leadVol * 0.30);
      }
      musicNext += stepDur;
      musicStep++;
    }
  }

  function startExternal(kind, relPath) {
    if (typeof Audio === 'undefined' || extFailed[kind]) return false;
    try {
      stopMusic();
      const root = (typeof window !== 'undefined' && window.__ASSET_ROOT) ? window.__ASSET_ROOT : '';
      const a = new Audio(root + relPath);
      a.loop = true;
      a.volume = Math.max(0, Math.min(1, vol(Settings.data.musicVol) * 0.72));
      a.onerror = () => {
        extFailed[kind] = true;
        if (extAudio === a) { extAudio = null; startMusic(kind); }
      };
      extAudio = a;
      musicSong = kind;
      const p = a.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => { /* autoplay blocked until user gesture */ });
      }
      return true;
    } catch (e) {
      extFailed[kind] = true;
      return false;
    }
  }

  function startMusic(kind) {
    if (Settings.data.musicVol <= 0) { stopMusic(); return; }
    if (musicSong === kind && (song || extAudio)) return;

    const extPath = EXTERNAL_TRACKS[kind];
    if (extPath && !extFailed[kind]) {
      if (startExternal(kind, extPath)) return;
    }

    if (!init()) return;
    const s = SONGS[kind] ?? SONGS.grass;
    if (ctx.state === 'suspended') {
      ctx.resume();
      if (ctx.state === 'suspended') return;
    }
    if (delayWet) delayWet.gain.value = s.wet ?? 0.10;
    musicSong = kind;
    song = s;
    musicStep = 0;
    musicNext = ctx.currentTime;
    if (musicTimer) clearInterval(musicTimer);
    musicTimer = setInterval(schedule, 25);
    schedule();
  }

  function stopMusic() {
    musicSong = null;
    song = null;
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
    if (extAudio) {
      try { extAudio.pause(); extAudio.currentTime = 0; } catch (e) {}
      extAudio = null;
    }
  }

  return { play, startMusic, stopMusic, setVolume, EXTERNAL_TRACKS };
})();
window.Sound = Sound;
