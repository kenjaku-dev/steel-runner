/* =============================================================
 * audio/tracks.js — 10 multi-section (A + B = 8 bars / 128 steps)
 * Tone.js soundtracks with dual drum lanes, 4-note chord voicings,
 * legato-aware leads, counter-melody hooks, and world-specific
 * synth palettes (FM bells, detuned supersaws, sub basses, plucks).
 *
 * Drum lane (`drums`, 4x16 chars):
 *   k=kick  K=heavy sub kick  s=snare  c=clap  S=snare+clap
 *   t=hi tom  T=lo tom  r=rim
 * Hat/cymbal lane (`hats`, 4x16 chars):
 *   h=closed hat  o=open hat  x=crash  p=shaker/pulse
 * ============================================================= */
const AUDIO_TRACKS = (() => {
  const bOf = (roots, pat) => roots.flatMap((r) => pat.map((o) => (o === null ? 0 : r + o)));
  const rOf = (arr) => arr; // explicit 64-step line helper

  const TRACKS = {
    /* ---- L1: FIRST STEPS (Uplifting Indie Synth-Rock, A minor, 126 BPM) ---- */
    grass: {
      title: 'FIRST STEPS',
      bpm: 126,
      swing: 0.04,
      reverb: { decay: 2.1, wet: 0.22 },
      delay: { time: '8n.', feedback: 0.26, wet: 0.14 },
      filterCutoff: 4200,
      sidechain: 0.42,
      palette: {
        lead:    { kind: 'fat', osc: 'fatsawtooth', count: 3, spread: 14, attack: 0.012, decay: 0.16, sustain: 0.45, release: 0.26, vol: -10, cutoff: 3400 },
        counter: { kind: 'fm',  harmonicity: 3, modIndex: 5, attack: 0.008, decay: 0.24, sustain: 0.15, release: 0.35, vol: -18 },
        bass:    { kind: 'mono', osc: 'sawtooth', attack: 0.006, decay: 0.18, sustain: 0.35, release: 0.12, cutoff: 760, Q: 2.2, oct: 0, vol: -7 },
        pad:     { kind: 'pad', osc: 'fatsawtooth', count: 3, spread: 18, attack: 0.35, decay: 0.4, sustain: 0.65, release: 0.85, cutoff: 1350, vol: -18 },
        arp:     { kind: 'fm',  harmonicity: 2, modIndex: 2.4, attack: 0.004, decay: 0.12, sustain: 0.05, release: 0.14, vol: -17 },
      },
      arpPattern: [0, 1, 2, 3, 2, 1, 4, 2],
      sections: [
        {
          chords: [
            [57, 60, 64, 67], // Am7
            [53, 57, 60, 64], // Fmaj7
            [48, 52, 55, 62], // Cadd9
            [55, 59, 62, 67], // G
          ],
          bass: bOf([45, 41, 36, 43], [0, null, 0, null, 7, null, 0, null, 0, null, 12, null, 7, null, 10, null]),
          lead: rOf([
            76, 0, 0, 72, 0, 74, 0, 76, 79, 0, 0, 76, 0, 74, 72, 0,
            74, 0, 0, 69, 0, 72, 0, 74, 72, 0, 0, 69, 0, 65, 0, 0,
            72, 0, 0, 67, 0, 72, 0, 76, 79, 0, 76, 0, 74, 0, 72, 0,
            74, 0, 72, 0, 71, 0, 67, 0, 69, 0, 0, 0, 71, 0, 72, 0,
          ]),
          counter: rOf([
            0, 0, 0, 0, 81, 0, 0, 0, 0, 0, 0, 0, 79, 0, 0, 0,
            0, 0, 0, 0, 77, 0, 0, 0, 0, 0, 0, 0, 76, 0, 0, 0,
            0, 0, 0, 0, 79, 0, 0, 0, 0, 0, 0, 0, 84, 0, 0, 0,
            0, 0, 0, 0, 79, 0, 0, 0, 0, 0, 81, 0, 79, 0, 0, 0,
          ]),
          drums: ['k...s...k..ks...', 'k...s...k...s.r.', 'k...s...k..ks...', 'k...s..kk..cs.tT'],
          hats:  ['x.h.h.h.h.h.h.o.', 'h.h.h.h.h.h.h.o.', 'h.h.h.h.h.h.h.o.', 'h.h.h.h.h.h.o.hh'],
        },
        {
          chords: [
            [53, 57, 60, 64], // Fmaj7
            [55, 59, 62, 69], // G6
            [52, 55, 59, 62], // Em7
            [57, 60, 64, 71], // Am9
          ],
          bass: bOf([41, 43, 40, 45], [0, null, 0, 0, 12, null, 7, null, 0, null, 0, 7, 12, null, 7, null]),
          lead: rOf([
            81, 0, 79, 0, 76, 0, 77, 0, 81, 0, 0, 79, 76, 0, 72, 0,
            79, 0, 76, 0, 74, 0, 79, 0, 83, 0, 0, 81, 79, 0, 74, 0,
            76, 0, 79, 0, 83, 0, 79, 0, 76, 0, 74, 0, 71, 0, 74, 0,
            76, 0, 79, 0, 81, 0, 0, 79, 81, 0, 0, 0, 76, 0, 74, 0,
          ]),
          counter: rOf([
            72, 0, 0, 72, 0, 0, 77, 0, 76, 0, 0, 0, 72, 0, 0, 0,
            74, 0, 0, 74, 0, 0, 79, 0, 76, 0, 0, 0, 74, 0, 0, 0,
            71, 0, 0, 71, 0, 0, 76, 0, 74, 0, 0, 0, 71, 0, 0, 0,
            72, 0, 0, 76, 0, 0, 81, 0, 84, 0, 81, 0, 76, 0, 0, 0,
          ]),
          drums: ['K...S...k..kS...', 'k...S...k.k.S.r.', 'k...S...k..kS...', 'K.k.S.k.S.tSttTT'],
          hats:  ['x.h.o.h.h.h.o.h.', 'h.h.o.h.h.h.o.h.', 'h.h.o.h.h.h.o.h.', 'h.o.h.o.h.h.o.oo'],
        },
      ],
    },

    /* ---- L2: DESERT OUTPOST (Phrygian Sci-Fi Caravan, D minor/Phrygian, 106 BPM) ---- */
    desert: {
      title: 'DESERT OUTPOST',
      bpm: 106,
      swing: 0.08,
      reverb: { decay: 3.1, wet: 0.30 },
      delay: { time: '8n.', feedback: 0.38, wet: 0.22 },
      filterCutoff: 3500,
      sidechain: 0.36,
      palette: {
        lead:    { kind: 'fm',   harmonicity: 2.5, modIndex: 6.5, attack: 0.008, decay: 0.28, sustain: 0.32, release: 0.34, vol: -10 },
        counter: { kind: 'fm',   harmonicity: 4, modIndex: 3.2, attack: 0.01, decay: 0.18, sustain: 0.12, release: 0.25, vol: -19 },
        bass:    { kind: 'mono', osc: 'triangle', attack: 0.008, decay: 0.26, sustain: 0.42, release: 0.18, cutoff: 580, Q: 1.8, oct: 0, vol: -6 },
        pad:     { kind: 'pad',  osc: 'fatsawtooth', count: 3, spread: 22, attack: 0.48, decay: 0.5, sustain: 0.68, release: 1.1, cutoff: 1100, vol: -18 },
        arp:     { kind: 'fm',   harmonicity: 3, modIndex: 2.0, attack: 0.004, decay: 0.14, sustain: 0.05, release: 0.16, vol: -18 },
      },
      arpPattern: [0, 2, 1, 3, 4, 2, 1, 0],
      sections: [
        {
          chords: [
            [50, 53, 57, 62], // Dm
            [51, 55, 58, 63], // Eb (Phrygian color)
            [46, 50, 53, 58], // Bb
            [48, 52, 55, 60], // C
          ],
          bass: bOf([38, 39, 34, 36], [0, null, null, 7, 0, null, null, null, 0, null, 7, null, 10, null, 7, null]),
          lead: rOf([
            74, 0, 0, 75, 74, 0, 70, 0, 69, 0, 0, 0, 67, 0, 69, 0,
            75, 0, 0, 74, 70, 0, 67, 0, 69, 0, 0, 0, 0, 0, 65, 0,
            70, 0, 0, 65, 0, 69, 0, 70, 72, 0, 0, 70, 0, 69, 0, 0,
            67, 0, 65, 0, 63, 0, 62, 0, 60, 0, 0, 0, 62, 0, 0, 0,
          ]),
          counter: rOf([
            0, 0, 69, 0, 0, 0, 0, 0, 74, 0, 0, 0, 0, 0, 0, 0,
            0, 0, 70, 0, 0, 0, 0, 0, 75, 0, 0, 0, 0, 0, 0, 0,
            0, 0, 74, 0, 0, 0, 0, 0, 70, 0, 0, 0, 0, 0, 0, 0,
            0, 0, 72, 0, 0, 0, 0, 0, 67, 0, 69, 0, 0, 0, 0, 0,
          ]),
          drums: ['K..r..t.s...T...', 'k..r..t.s.r.k...', 'K..r..t.s...T...', 'k..k..t.s.tTs.TT'],
          hats:  ['x..p.h.p..p.o...', 'h..p.h.p..p.h.p.', 'h..p.h.p..p.o...', 'h.pp.h.pp.h.o.pp'],
        },
        {
          chords: [
            [50, 54, 57, 62], // D major Phrygian dominant lift
            [51, 55, 58, 62], // Ebmaj7
            [45, 50, 55, 58], // Gm/A tension
            [50, 53, 57, 62], // Dm
          ],
          bass: bOf([38, 39, 33, 38], [0, null, 0, 7, null, 0, 12, null, 0, null, 7, null, 10, 7, 3, null]),
          lead: rOf([
            78, 0, 74, 0, 75, 0, 74, 0, 78, 0, 81, 0, 79, 0, 75, 0,
            74, 0, 75, 0, 79, 0, 75, 0, 74, 0, 70, 0, 69, 0, 0, 0,
            79, 0, 75, 0, 74, 0, 70, 0, 74, 0, 75, 0, 79, 0, 78, 0,
            74, 0, 0, 70, 69, 0, 67, 0, 69, 0, 0, 0, 74, 0, 0, 0,
          ]),
          counter: rOf([
            81, 0, 0, 0, 78, 0, 0, 0, 74, 0, 0, 0, 75, 0, 0, 0,
            79, 0, 0, 0, 74, 0, 0, 0, 70, 0, 0, 0, 69, 0, 0, 0,
            75, 0, 0, 0, 74, 0, 0, 0, 70, 0, 0, 0, 74, 0, 0, 0,
            78, 0, 75, 0, 74, 0, 0, 0, 69, 0, 0, 0, 0, 0, 0, 0,
          ]),
          drums: ['K..t.r.kS..tT.r.', 'K..t.r.kS..t.kT.', 'K..t.r.kS..tT.r.', 'K.k.t.t.S.tTccTT'],
          hats:  ['x.p.h.p.o.p.h.p.', 'h.p.h.p.o.p.h.p.', 'h.p.h.p.o.p.h.p.', 'h.p.o.p.h.p.o.hh'],
        },
      ],
    },

    /* ---- L3: CRYSTAL MINES (Echoing Glass Caverns, E minor, 94 BPM) ---- */
    mine: {
      title: 'CRYSTAL MINES',
      bpm: 94,
      swing: 0.05,
      reverb: { decay: 4.0, wet: 0.40 },
      delay: { time: '4n.', feedback: 0.44, wet: 0.28 },
      filterCutoff: 3900,
      sidechain: 0.30,
      palette: {
        lead:    { kind: 'fm',   harmonicity: 3.5, modIndex: 4.8, attack: 0.015, decay: 0.55, sustain: 0.22, release: 0.9, vol: -9 },
        counter: { kind: 'fm',   harmonicity: 6, modIndex: 2.6, attack: 0.005, decay: 0.35, sustain: 0.05, release: 0.65, vol: -17 },
        bass:    { kind: 'mono', osc: 'sine', attack: 0.02, decay: 0.32, sustain: 0.55, release: 0.35, cutoff: 420, Q: 1.0, oct: 0, vol: -5 },
        pad:     { kind: 'pad',  osc: 'triangle', count: 2, spread: 16, attack: 0.65, decay: 0.6, sustain: 0.72, release: 1.4, cutoff: 1450, vol: -16 },
        arp:     { kind: 'fm',   harmonicity: 4, modIndex: 3.0, attack: 0.003, decay: 0.20, sustain: 0.04, release: 0.28, vol: -16 },
      },
      arpPattern: [0, 2, 3, 4, 3, 2, 1, 3],
      sections: [
        {
          chords: [
            [52, 55, 59, 64], // Em
            [48, 52, 55, 59], // Cmaj7
            [45, 52, 57, 60], // Am9
            [47, 51, 54, 59], // B7
          ],
          bass: bOf([40, 36, 45, 47], [0, null, null, null, null, null, 7, null, 0, null, null, null, null, null, 12, null]),
          lead: rOf([
            76, 0, 0, 0, 79, 0, 0, 0, 78, 0, 0, 0, 71, 0, 0, 0,
            72, 0, 0, 0, 76, 0, 0, 0, 71, 0, 0, 0, 67, 0, 0, 0,
            69, 0, 0, 71, 0, 0, 72, 0, 76, 0, 0, 0, 74, 0, 0, 0,
            71, 0, 0, 0, 75, 0, 0, 0, 71, 0, 0, 0, 66, 0, 0, 0,
          ]),
          counter: rOf([
            83, 0, 0, 0, 0, 0, 79, 0, 0, 0, 0, 0, 83, 0, 0, 0,
            79, 0, 0, 0, 0, 0, 76, 0, 0, 0, 0, 0, 79, 0, 0, 0,
            81, 0, 0, 0, 0, 0, 76, 0, 0, 0, 0, 0, 81, 0, 0, 0,
            78, 0, 0, 0, 0, 0, 75, 0, 0, 0, 0, 0, 71, 0, 0, 0,
          ]),
          drums: ['K.......s...r...', 'k.......s....k..', 'K.......s...r...', 'k..k....s..rt.T.'],
          hats:  ['x...h...o...h...', 'h...h...o...h...', 'h...h...o...h...', 'h...h.h.o...h.o.'],
        },
        {
          chords: [
            [48, 55, 59, 64], // Cmaj7#11 feel
            [50, 57, 62, 66], // D
            [47, 54, 59, 62], // Bm7
            [52, 55, 59, 66], // Em9
          ],
          bass: bOf([36, 38, 47, 40], [0, null, null, 7, null, null, 0, null, 0, null, null, 12, null, null, 7, null]),
          lead: rOf([
            83, 0, 0, 79, 0, 0, 76, 0, 79, 0, 0, 0, 84, 0, 0, 0,
            81, 0, 0, 78, 0, 0, 74, 0, 78, 0, 0, 0, 81, 0, 0, 0,
            79, 0, 0, 74, 0, 0, 71, 0, 74, 0, 0, 0, 78, 0, 0, 0,
            76, 0, 79, 0, 83, 0, 0, 0, 78, 0, 0, 0, 76, 0, 0, 0,
          ]),
          counter: rOf([
            76, 0, 79, 0, 83, 0, 0, 0, 79, 0, 76, 0, 0, 0, 0, 0,
            74, 0, 78, 0, 81, 0, 0, 0, 78, 0, 74, 0, 0, 0, 0, 0,
            71, 0, 74, 0, 79, 0, 0, 0, 74, 0, 71, 0, 0, 0, 0, 0,
            71, 0, 76, 0, 79, 0, 0, 0, 83, 0, 79, 0, 76, 0, 0, 0,
          ]),
          drums: ['K...r...S...r.t.', 'k...r...S...k.T.', 'K...r...S...r.t.', 'k..kr...S..tT.r.'],
          hats:  ['x.h.h.h.o.h.h.h.', 'h.h.h.h.o.h.h.h.', 'h.h.h.h.o.h.h.h.', 'h.h.o.h.h.o.h.o.'],
        },
      ],
    },

    /* ---- L4: IRON FACTORY (Industrial Cyberpunk Synthwave, C minor, 148 BPM) ---- */
    factory: {
      title: 'IRON FACTORY',
      bpm: 148,
      swing: 0.0,
      reverb: { decay: 1.7, wet: 0.18 },
      delay: { time: '8n', feedback: 0.24, wet: 0.14 },
      filterCutoff: 4800,
      sidechain: 0.52,
      palette: {
        lead:    { kind: 'fat',  osc: 'fatsawtooth', count: 3, spread: 20, attack: 0.005, decay: 0.14, sustain: 0.5, release: 0.16, vol: -10, cutoff: 3800 },
        counter: { kind: 'fm',   harmonicity: 1.5, modIndex: 9, attack: 0.004, decay: 0.12, sustain: 0.12, release: 0.15, vol: -18 },
        bass:    { kind: 'mono', osc: 'sawtooth', attack: 0.003, decay: 0.12, sustain: 0.40, release: 0.08, cutoff: 980, Q: 3.4, oct: 0, vol: -6 },
        pad:     { kind: 'pad',  osc: 'fatsawtooth', count: 3, spread: 24, attack: 0.22, decay: 0.3, sustain: 0.55, release: 0.5, cutoff: 1200, vol: -19 },
        arp:     { kind: 'fm',   harmonicity: 2, modIndex: 3.5, attack: 0.003, decay: 0.09, sustain: 0.04, release: 0.09, vol: -16 },
      },
      arpPattern: [0, 0, 2, 1, 3, 2, 4, 2],
      sections: [
        {
          chords: [
            [48, 51, 55, 60], // Cm
            [44, 48, 51, 56], // Ab
            [46, 50, 53, 58], // Bb
            [43, 47, 50, 55], // G
          ],
          bass: bOf([36, 44, 46, 43], [0, 0, null, 0, 0, null, 0, 12, 0, 0, null, 0, 12, 0, 7, 0]),
          lead: rOf([
            72, 0, 72, 0, 75, 0, 72, 0, 70, 0, 72, 0, 75, 0, 79, 0,
            75, 0, 0, 0, 72, 0, 0, 0, 68, 0, 70, 0, 72, 0, 0, 0,
            70, 0, 70, 0, 74, 0, 70, 0, 75, 0, 70, 0, 74, 0, 79, 0,
            79, 0, 79, 0, 74, 0, 71, 0, 79, 0, 0, 0, 67, 0, 0, 0,
          ]),
          counter: rOf([
            60, 0, 60, 0, 0, 0, 63, 0, 62, 0, 0, 0, 67, 0, 0, 0,
            56, 0, 56, 0, 0, 0, 60, 0, 63, 0, 0, 0, 60, 0, 0, 0,
            58, 0, 58, 0, 0, 0, 62, 0, 65, 0, 0, 0, 62, 0, 0, 0,
            55, 0, 55, 0, 59, 0, 62, 0, 67, 0, 62, 0, 55, 0, 0, 0,
          ]),
          drums: ['K..kS..kK..kS..k', 'K..kS..kK.k.S.c.', 'K..kS..kK..kS..k', 'K.kkS.kkS.tS.tTT'],
          hats:  ['x.h.h.o.h.h.h.o.', 'h.h.h.o.h.h.h.o.', 'h.h.h.o.h.h.h.o.', 'h.o.h.o.h.h.o.hh'],
        },
        {
          chords: [
            [48, 51, 55, 58], // Cm7
            [46, 50, 53, 56], // Bb7
            [44, 48, 51, 55], // Abmaj7
            [43, 47, 50, 53], // G7
          ],
          bass: bOf([36, 34, 32, 31], [0, 0, 12, 0, 0, 0, 7, 0, 0, 0, 12, 0, 10, 0, 7, 0]),
          lead: rOf([
            84, 0, 79, 0, 75, 0, 79, 0, 84, 0, 82, 0, 79, 0, 75, 0,
            82, 0, 77, 0, 74, 0, 77, 0, 82, 0, 79, 0, 77, 0, 74, 0,
            80, 0, 75, 0, 72, 0, 75, 0, 80, 0, 79, 0, 75, 0, 72, 0,
            79, 0, 74, 0, 71, 0, 74, 0, 79, 0, 83, 0, 86, 0, 0, 0,
          ]),
          counter: rOf([
            72, 72, 0, 75, 0, 72, 0, 79, 72, 0, 75, 0, 79, 0, 0, 0,
            70, 70, 0, 74, 0, 70, 0, 77, 70, 0, 74, 0, 77, 0, 0, 0,
            68, 68, 0, 72, 0, 68, 0, 75, 68, 0, 72, 0, 75, 0, 0, 0,
            67, 67, 0, 71, 0, 74, 0, 79, 79, 0, 74, 0, 71, 0, 67, 0,
          ]),
          drums: ['K.k.S.k.K.k.S.k.', 'K.k.S.k.K.kkS.c.', 'K.k.S.k.K.k.S.k.', 'KKk.S.k.SSc.ttTT'],
          hats:  ['xhhhohhhxhhhohhh', 'hhhhohhhhhhhohhh', 'hhhhohhhhhhhohhh', 'hhhohhhohhhhoooo'],
        },
      ],
    },

    /* ---- L5: GUARDIAN GATE (Relentless Boss Theme, A Harmonic Minor, 164 BPM) ---- */
    boss: {
      title: 'GUARDIAN GATE',
      bpm: 164,
      swing: 0.0,
      reverb: { decay: 2.0, wet: 0.22 },
      delay: { time: '8n', feedback: 0.22, wet: 0.14 },
      filterCutoff: 5200,
      sidechain: 0.56,
      palette: {
        lead:    { kind: 'fat',  osc: 'fatsawtooth', count: 3, spread: 24, attack: 0.004, decay: 0.12, sustain: 0.58, release: 0.16, vol: -9, cutoff: 4400 },
        counter: { kind: 'fm',   harmonicity: 2, modIndex: 10, attack: 0.003, decay: 0.15, sustain: 0.20, release: 0.20, vol: -15 },
        bass:    { kind: 'mono', osc: 'sawtooth', attack: 0.003, decay: 0.10, sustain: 0.45, release: 0.08, cutoff: 1150, Q: 3.6, oct: 0, vol: -5 },
        pad:     { kind: 'pad',  osc: 'fatsawtooth', count: 3, spread: 26, attack: 0.18, decay: 0.25, sustain: 0.65, release: 0.55, cutoff: 1450, vol: -17 },
        arp:     { kind: 'fm',   harmonicity: 3, modIndex: 4.0, attack: 0.002, decay: 0.08, sustain: 0.04, release: 0.08, vol: -15 },
      },
      arpPattern: [0, 1, 2, 4, 2, 1, 3, 2],
      sections: [
        {
          chords: [
            [57, 60, 64, 69], // Am
            [57, 60, 64, 68], // Am(maj7) menacing
            [53, 57, 60, 65], // F
            [52, 56, 59, 64], // E major (harmonic minor dominant!)
          ],
          bass: bOf([45, 45, 41, 40], [0, 0, 12, 0, 7, 0, 12, 0, 0, 0, 12, 0, 10, 0, 7, 0]),
          lead: rOf([
            69, 0, 69, 72, 76, 0, 72, 0, 69, 0, 69, 72, 76, 0, 80, 0,
            81, 0, 80, 0, 76, 0, 72, 0, 69, 0, 72, 0, 76, 0, 0, 0,
            77, 0, 77, 81, 0, 77, 0, 81, 84, 0, 81, 0, 77, 0, 0, 0,
            68, 0, 68, 71, 0, 68, 0, 71, 76, 0, 71, 0, 68, 0, 64, 0,
          ]),
          counter: rOf([
            81, 0, 0, 81, 84, 0, 0, 0, 81, 0, 0, 80, 81, 0, 84, 0,
            84, 0, 83, 0, 81, 0, 80, 0, 76, 0, 0, 0, 72, 0, 0, 0,
            81, 0, 0, 81, 84, 0, 0, 0, 88, 0, 84, 0, 81, 0, 0, 0,
            80, 0, 0, 80, 83, 0, 0, 0, 88, 0, 83, 0, 80, 0, 76, 0,
          ]),
          drums: ['KKk.S.k.KKk.S.k.', 'KKk.S.k.K.k.S.c.', 'KKk.S.k.KKk.S.k.', 'KKKKs.k.SSttTTTT'],
          hats:  ['xhhhohhhxhhhohhh', 'hhhhohhhhhhhohhh', 'hhhhohhhhhhhohhh', 'hhhohhhohhhoxooo'],
        },
        {
          chords: [
            [50, 53, 57, 62], // Dm
            [52, 56, 59, 64], // E
            [53, 57, 60, 64], // Fmaj7
            [52, 56, 59, 62], // E7
          ],
          bass: bOf([38, 40, 41, 40], [0, 0, 12, 0, 0, 0, 12, 7, 0, 0, 12, 0, 7, 0, 12, 10]),
          lead: rOf([
            81, 0, 77, 74, 81, 0, 77, 74, 86, 0, 81, 0, 77, 0, 74, 0,
            80, 0, 76, 71, 80, 0, 76, 71, 83, 0, 80, 0, 76, 0, 71, 0,
            84, 0, 81, 77, 84, 0, 81, 77, 88, 0, 84, 0, 81, 0, 77, 0,
            83, 0, 80, 0, 76, 0, 71, 0, 80, 0, 76, 0, 83, 0, 80, 0,
          ]),
          counter: rOf([
            74, 77, 81, 0, 74, 77, 81, 0, 86, 0, 81, 0, 77, 0, 74, 0,
            76, 80, 83, 0, 76, 80, 83, 0, 88, 0, 83, 0, 80, 0, 76, 0,
            77, 81, 84, 0, 77, 81, 84, 0, 89, 0, 84, 0, 81, 0, 77, 0,
            76, 80, 83, 0, 88, 0, 83, 0, 80, 0, 76, 0, 71, 0, 68, 0,
          ]),
          drums: ['KKk.S.kkKKk.S.kk', 'KKk.S.kkKKk.S.cc', 'KKk.S.kkKKk.S.kk', 'KKKKSSk.SSk.TTTT'],
          hats:  ['xhhohhhoxhhohhh.', 'hhhhohhhohhhohhh', 'hhhhohhhohhhohhh', 'xhhohhhoxhhoxooo'],
        },
      ],
    },

    /* ---- L6: CANOPY OUTPOST (Lush Bioluminescent Jungle, C major, 118 BPM) ---- */
    jungle: {
      title: 'CANOPY OUTPOST',
      bpm: 118,
      swing: 0.06,
      reverb: { decay: 2.5, wet: 0.27 },
      delay: { time: '8n.', feedback: 0.30, wet: 0.18 },
      filterCutoff: 4600,
      sidechain: 0.34,
      palette: {
        lead:    { kind: 'fm',   harmonicity: 4, modIndex: 3.4, attack: 0.005, decay: 0.22, sustain: 0.18, release: 0.24, vol: -10 },
        counter: { kind: 'fm',   harmonicity: 5, modIndex: 2.2, attack: 0.004, decay: 0.16, sustain: 0.10, release: 0.20, vol: -18 },
        bass:    { kind: 'mono', osc: 'triangle', attack: 0.008, decay: 0.20, sustain: 0.42, release: 0.14, cutoff: 680, Q: 1.6, oct: 0, vol: -6 },
        pad:     { kind: 'pad',  osc: 'triangle', count: 3, spread: 18, attack: 0.4, decay: 0.4, sustain: 0.65, release: 0.9, cutoff: 1700, vol: -17 },
        arp:     { kind: 'fm',   harmonicity: 3, modIndex: 2.0, attack: 0.004, decay: 0.12, sustain: 0.06, release: 0.15, vol: -17 },
      },
      arpPattern: [0, 2, 1, 3, 2, 4, 3, 1],
      sections: [
        {
          chords: [
            [48, 55, 60, 64], // C
            [43, 50, 55, 59], // G
            [45, 52, 57, 60], // Am
            [41, 48, 53, 57], // F
          ],
          bass: bOf([48, 43, 45, 41], [0, null, 0, null, 7, null, 0, null, 0, null, 10, null, 7, null, 12, null]),
          lead: rOf([
            72, 0, 76, 0, 79, 0, 76, 0, 72, 0, 67, 0, 72, 0, 76, 0,
            74, 0, 71, 0, 74, 0, 79, 0, 74, 0, 71, 0, 67, 0, 71, 0,
            69, 0, 72, 0, 76, 0, 72, 0, 81, 0, 79, 0, 76, 0, 72, 0,
            77, 0, 74, 0, 72, 0, 69, 0, 72, 0, 74, 0, 72, 0, 69, 0,
          ]),
          counter: rOf([
            0, 0, 84, 0, 0, 0, 79, 0, 0, 0, 84, 0, 0, 0, 0, 0,
            0, 0, 83, 0, 0, 0, 79, 0, 0, 0, 83, 0, 0, 0, 0, 0,
            0, 0, 81, 0, 0, 0, 76, 0, 0, 0, 84, 0, 0, 0, 0, 0,
            0, 0, 81, 0, 0, 0, 77, 0, 0, 0, 79, 0, 0, 0, 0, 0,
          ]),
          drums: ['K..ts..kk..ts.T.', 'k..ts..kK..ts.t.', 'K..ts..kk..ts.T.', 'k.ttss.kK.ttssTT'],
          hats:  ['x.p.h.p.o.p.h.p.', 'h.p.h.p.o.p.h.p.', 'h.p.h.p.o.p.h.p.', 'h.p.o.p.h.p.o.hh'],
        },
        {
          chords: [
            [41, 48, 53, 60], // Fmaj9 feel
            [48, 55, 60, 62], // Cadd9
            [43, 50, 55, 62], // Gsus4
            [45, 52, 57, 64], // Am7
          ],
          bass: bOf([41, 48, 43, 45], [0, null, 7, 0, null, 0, 12, null, 0, null, 7, null, 12, null, 7, null]),
          lead: rOf([
            77, 0, 81, 0, 84, 0, 81, 0, 79, 0, 77, 0, 72, 0, 77, 0,
            79, 0, 84, 0, 88, 0, 84, 0, 81, 0, 79, 0, 76, 0, 79, 0,
            83, 0, 79, 0, 74, 0, 79, 0, 83, 0, 86, 0, 83, 0, 79, 0,
            81, 0, 76, 0, 72, 0, 76, 0, 81, 0, 84, 0, 81, 0, 76, 0,
          ]),
          counter: rOf([
            72, 0, 0, 77, 0, 0, 81, 0, 77, 0, 0, 0, 72, 0, 0, 0,
            76, 0, 0, 79, 0, 0, 84, 0, 79, 0, 0, 0, 76, 0, 0, 0,
            74, 0, 0, 79, 0, 0, 83, 0, 79, 0, 0, 0, 74, 0, 0, 0,
            72, 0, 0, 76, 0, 0, 81, 0, 84, 0, 81, 0, 76, 0, 0, 0,
          ]),
          drums: ['K.t.S.k.k.tTS.t.', 'K.t.S.k.k.t.S.c.', 'K.t.S.k.k.tTS.t.', 'K.t.S.ttK.ccStTT'],
          hats:  ['x.p.o.p.h.p.o.p.', 'h.p.o.p.h.p.o.p.', 'h.p.o.p.h.p.o.p.', 'h.o.p.o.h.p.o.hh'],
        },
      ],
    },

    /* ---- L7: GLACIER VAULT (Ethereal Arctic Aurora, E minor, 96 BPM) ---- */
    ice: {
      title: 'GLACIER VAULT',
      bpm: 96,
      swing: 0.03,
      reverb: { decay: 4.5, wet: 0.44 },
      delay: { time: '4n.', feedback: 0.48, wet: 0.30 },
      filterCutoff: 4400,
      sidechain: 0.28,
      palette: {
        lead:    { kind: 'fm',   harmonicity: 5, modIndex: 3.6, attack: 0.02, decay: 0.60, sustain: 0.26, release: 1.1, vol: -9 },
        counter: { kind: 'fm',   harmonicity: 7, modIndex: 2.2, attack: 0.01, decay: 0.42, sustain: 0.06, release: 0.85, vol: -17 },
        bass:    { kind: 'mono', osc: 'sine', attack: 0.025, decay: 0.36, sustain: 0.52, release: 0.4, cutoff: 460, Q: 1.0, oct: 0, vol: -5 },
        pad:     { kind: 'pad',  osc: 'fatsawtooth', count: 3, spread: 24, attack: 0.72, decay: 0.6, sustain: 0.72, release: 1.5, cutoff: 1200, vol: -16 },
        arp:     { kind: 'fm',   harmonicity: 6, modIndex: 2.4, attack: 0.004, decay: 0.22, sustain: 0.05, release: 0.32, vol: -16 },
      },
      arpPattern: [0, 3, 2, 4, 3, 1, 2, 4],
      sections: [
        {
          chords: [
            [52, 59, 64, 67], // Em
            [48, 55, 60, 64], // Cmaj7
            [55, 62, 67, 71], // G
            [50, 57, 62, 66], // D
          ],
          bass: bOf([40, 36, 43, 38], [0, null, null, null, null, null, 0, null, null, null, 7, null, null, null, null, null]),
          lead: rOf([
            79, 0, 0, 0, 76, 0, 0, 0, 74, 0, 0, 0, 71, 0, 0, 0,
            72, 0, 0, 0, 76, 0, 0, 0, 67, 0, 0, 0, 0, 0, 0, 0,
            79, 0, 0, 0, 78, 0, 0, 0, 74, 0, 0, 0, 71, 0, 0, 0,
            72, 0, 74, 0, 76, 0, 0, 0, 74, 0, 0, 0, 0, 0, 0, 0,
          ]),
          counter: rOf([
            88, 0, 0, 0, 83, 0, 0, 0, 0, 0, 0, 0, 83, 0, 0, 0,
            84, 0, 0, 0, 79, 0, 0, 0, 0, 0, 0, 0, 76, 0, 0, 0,
            86, 0, 0, 0, 83, 0, 0, 0, 0, 0, 0, 0, 79, 0, 0, 0,
            81, 0, 0, 0, 78, 0, 0, 0, 0, 0, 0, 0, 74, 0, 0, 0,
          ]),
          drums: ['K.......r...s...', 'k.......r...s...', 'K.......r...s..k', 'k...r...s...t.T.'],
          hats:  ['x...h...o...h...', 'h...h...o...h...', 'h...h...o...h...', 'h...h...o...o.h.'],
        },
        {
          chords: [
            [48, 55, 60, 67], // Cadd9
            [50, 57, 62, 69], // Dadd9
            [52, 59, 64, 71], // Em9
            [47, 54, 59, 66], // Bm7
          ],
          bass: bOf([36, 38, 40, 47], [0, null, null, null, 7, null, null, null, 0, null, null, null, 12, null, null, null]),
          lead: rOf([
            84, 0, 0, 0, 83, 0, 0, 0, 79, 0, 0, 0, 76, 0, 0, 0,
            86, 0, 0, 0, 81, 0, 0, 0, 78, 0, 0, 0, 74, 0, 0, 0,
            88, 0, 0, 0, 83, 0, 0, 0, 79, 0, 0, 0, 76, 0, 0, 0,
            83, 0, 81, 0, 78, 0, 0, 0, 74, 0, 0, 0, 71, 0, 0, 0,
          ]),
          counter: rOf([
            79, 0, 84, 0, 88, 0, 0, 0, 84, 0, 79, 0, 0, 0, 0, 0,
            81, 0, 86, 0, 90, 0, 0, 0, 86, 0, 81, 0, 0, 0, 0, 0,
            83, 0, 88, 0, 91, 0, 0, 0, 88, 0, 83, 0, 0, 0, 0, 0,
            78, 0, 83, 0, 86, 0, 0, 0, 83, 0, 78, 0, 0, 0, 0, 0,
          ]),
          drums: ['K...r...S...r...', 'k...r...S...r.k.', 'K...r...S...r...', 'k..kr...S..tT.r.'],
          hats:  ['x.h.o.h.h.h.o.h.', 'h.h.o.h.h.h.o.h.', 'h.h.o.h.h.h.o.h.', 'h.h.o.h.h.o.o.hh'],
        },
      ],
    },

    /* ---- L8: SKY ARCHIPELAGO (Soaring Sunlit Breakbeat, D major, 114 BPM) ---- */
    sky: {
      title: 'SKY ARCHIPELAGO',
      bpm: 114,
      swing: 0.04,
      reverb: { decay: 2.9, wet: 0.30 },
      delay: { time: '8n.', feedback: 0.36, wet: 0.22 },
      filterCutoff: 5000,
      sidechain: 0.40,
      palette: {
        lead:    { kind: 'fat',  osc: 'fatsawtooth', count: 3, spread: 14, attack: 0.014, decay: 0.20, sustain: 0.46, release: 0.34, vol: -10, cutoff: 4000 },
        counter: { kind: 'fm',   harmonicity: 4, modIndex: 3.0, attack: 0.006, decay: 0.22, sustain: 0.14, release: 0.32, vol: -17 },
        bass:    { kind: 'mono', osc: 'triangle', attack: 0.008, decay: 0.22, sustain: 0.42, release: 0.16, cutoff: 760, Q: 1.5, oct: 0, vol: -6 },
        pad:     { kind: 'pad',  osc: 'fatsawtooth', count: 3, spread: 20, attack: 0.42, decay: 0.45, sustain: 0.68, release: 1.0, cutoff: 1850, vol: -16 },
        arp:     { kind: 'fm',   harmonicity: 3, modIndex: 2.6, attack: 0.003, decay: 0.14, sustain: 0.05, release: 0.18, vol: -14 },
      },
      arpPattern: [0, 1, 2, 3, 4, 3, 2, 1],
      sections: [
        {
          chords: [
            [50, 57, 62, 66], // D
            [45, 52, 57, 61], // A
            [47, 54, 59, 62], // Bm7
            [43, 50, 55, 59], // G
          ],
          bass: bOf([38, 45, 47, 43], [0, null, null, 7, null, null, 0, null, 0, null, null, 7, null, null, 12, null]),
          lead: rOf([
            74, 0, 78, 0, 81, 0, 78, 0, 74, 0, 78, 0, 81, 0, 86, 0,
            81, 0, 76, 0, 73, 0, 76, 0, 81, 0, 76, 0, 73, 0, 0, 0,
            74, 0, 78, 0, 83, 0, 78, 0, 74, 0, 78, 0, 83, 0, 86, 0,
            79, 0, 74, 0, 71, 0, 74, 0, 79, 0, 83, 0, 86, 0, 0, 0,
          ]),
          counter: rOf([
            0, 0, 0, 0, 86, 0, 0, 0, 0, 0, 0, 0, 81, 0, 0, 0,
            0, 0, 0, 0, 85, 0, 0, 0, 0, 0, 0, 0, 81, 0, 0, 0,
            0, 0, 0, 0, 86, 0, 0, 0, 0, 0, 0, 0, 83, 0, 0, 0,
            0, 0, 0, 0, 86, 0, 0, 0, 0, 0, 83, 0, 79, 0, 0, 0,
          ]),
          drums: ['K...s.....k.s...', 'k...s..k..k.s.r.', 'K...s.....k.s...', 'k...s..kk.c.s.tT'],
          hats:  ['x.h.h.h.o.h.h.h.', 'h.h.h.h.o.h.h.h.', 'h.h.h.h.o.h.h.h.', 'h.h.o.h.h.h.o.hh'],
        },
        {
          chords: [
            [43, 50, 55, 62], // Gadd9
            [45, 52, 57, 64], // Aadd9
            [47, 54, 59, 66], // Bm9
            [50, 57, 62, 69], // Dadd9
          ],
          bass: bOf([43, 45, 47, 38], [0, null, 0, 7, null, 0, 12, null, 0, null, 7, null, 12, null, 7, null]),
          lead: rOf([
            83, 0, 86, 0, 91, 0, 86, 0, 83, 0, 79, 0, 83, 0, 86, 0,
            85, 0, 81, 0, 76, 0, 81, 0, 85, 0, 88, 0, 85, 0, 81, 0,
            86, 0, 83, 0, 78, 0, 83, 0, 86, 0, 90, 0, 86, 0, 83, 0,
            86, 0, 81, 0, 78, 0, 81, 0, 86, 0, 0, 81, 86, 0, 0, 0,
          ]),
          counter: rOf([
            79, 0, 0, 83, 0, 0, 86, 0, 83, 0, 0, 0, 79, 0, 0, 0,
            81, 0, 0, 85, 0, 0, 88, 0, 85, 0, 0, 0, 81, 0, 0, 0,
            78, 0, 0, 83, 0, 0, 86, 0, 83, 0, 0, 0, 78, 0, 0, 0,
            74, 0, 0, 78, 0, 0, 81, 0, 86, 0, 81, 0, 74, 0, 0, 0,
          ]),
          drums: ['K..kS.....k.S.r.', 'K..kS..k..k.S.c.', 'K..kS.....k.S.r.', 'K.k.S.kkS.tS.tTT'],
          hats:  ['x.h.o.h.h.h.o.h.', 'h.h.o.h.h.h.o.h.', 'h.h.o.h.h.h.o.h.', 'h.o.h.o.h.h.o.oo'],
        },
      ],
    },

    /* ---- L9: MAGMA WORKS (Aggressive Molten Metal-Synth, E Phrygian, 152 BPM) ---- */
    volcano: {
      title: 'MAGMA WORKS',
      bpm: 152,
      swing: 0.0,
      reverb: { decay: 1.9, wet: 0.20 },
      delay: { time: '8n', feedback: 0.24, wet: 0.14 },
      filterCutoff: 5000,
      sidechain: 0.54,
      palette: {
        lead:    { kind: 'fat',  osc: 'fatsawtooth', count: 3, spread: 24, attack: 0.004, decay: 0.13, sustain: 0.55, release: 0.15, vol: -9, cutoff: 4300 },
        counter: { kind: 'fm',   harmonicity: 1.5, modIndex: 11, attack: 0.003, decay: 0.14, sustain: 0.16, release: 0.16, vol: -16 },
        bass:    { kind: 'mono', osc: 'sawtooth', attack: 0.003, decay: 0.11, sustain: 0.45, release: 0.08, cutoff: 1120, Q: 3.8, oct: 0, vol: -5 },
        pad:     { kind: 'pad',  osc: 'fatsawtooth', count: 3, spread: 26, attack: 0.20, decay: 0.28, sustain: 0.62, release: 0.52, cutoff: 1320, vol: -18 },
        arp:     { kind: 'fm',   harmonicity: 2, modIndex: 3.8, attack: 0.002, decay: 0.08, sustain: 0.04, release: 0.08, vol: -16 },
      },
      arpPattern: [0, 0, 1, 2, 3, 1, 4, 2],
      sections: [
        {
          chords: [
            [52, 55, 59, 64], // Em
            [53, 57, 60, 65], // F (Phrygian burn!)
            [55, 59, 62, 67], // G
            [52, 55, 59, 64], // Em
          ],
          bass: bOf([40, 41, 43, 40], [0, 0, null, 0, 0, null, 0, null, 0, 0, null, 0, 12, 0, 10, 0]),
          lead: rOf([
            76, 76, 0, 76, 79, 0, 76, 0, 76, 76, 0, 76, 83, 0, 79, 0,
            77, 77, 0, 77, 81, 0, 77, 0, 77, 77, 0, 77, 84, 0, 81, 0,
            79, 79, 0, 79, 83, 0, 79, 0, 86, 0, 84, 0, 83, 0, 79, 0,
            76, 0, 76, 0, 74, 0, 72, 0, 71, 0, 72, 0, 74, 0, 76, 0,
          ]),
          counter: rOf([
            64, 0, 64, 0, 67, 0, 64, 0, 71, 0, 67, 0, 64, 0, 0, 0,
            65, 0, 65, 0, 69, 0, 65, 0, 72, 0, 69, 0, 65, 0, 0, 0,
            67, 0, 67, 0, 71, 0, 67, 0, 74, 0, 71, 0, 67, 0, 0, 0,
            64, 0, 67, 0, 71, 0, 72, 0, 71, 0, 67, 0, 64, 0, 0, 0,
          ]),
          drums: ['K.kkS.k.K.kkS.k.', 'K.kkS.k.K.k.S.c.', 'K.kkS.k.K.kkS.k.', 'KKk.S.k.SSc.ttTT'],
          hats:  ['xhhhohhhxhhhohhh', 'hhhhohhhhhhhohhh', 'hhhhohhhhhhhohhh', 'hhhohhhohhhoxooo'],
        },
        {
          chords: [
            [53, 57, 60, 64], // Fmaj7
            [52, 56, 59, 64], // E
            [50, 53, 57, 62], // Dm
            [52, 55, 59, 62], // Em7
          ],
          bass: bOf([41, 40, 38, 40], [0, 0, 12, 0, 0, 0, 12, 0, 0, 0, 12, 0, 7, 0, 10, 0]),
          lead: rOf([
            84, 0, 81, 0, 77, 0, 81, 0, 88, 0, 84, 0, 81, 0, 77, 0,
            83, 0, 80, 0, 76, 0, 80, 0, 88, 0, 83, 0, 80, 0, 76, 0,
            86, 0, 81, 0, 77, 0, 81, 0, 86, 0, 84, 0, 81, 0, 77, 0,
            83, 0, 79, 0, 76, 0, 79, 0, 83, 0, 86, 0, 88, 0, 0, 0,
          ]),
          counter: rOf([
            77, 0, 81, 0, 84, 0, 81, 0, 77, 0, 84, 0, 88, 0, 0, 0,
            76, 0, 80, 0, 83, 0, 80, 0, 76, 0, 83, 0, 88, 0, 0, 0,
            74, 0, 77, 0, 81, 0, 77, 0, 74, 0, 81, 0, 86, 0, 0, 0,
            76, 0, 79, 0, 83, 0, 79, 0, 88, 0, 83, 0, 79, 0, 76, 0,
          ]),
          drums: ['KKk.S.kkKKk.S.kk', 'KKk.S.kkK.k.S.cc', 'KKk.S.kkKKk.S.kk', 'KKKKSSk.SSttTTTT'],
          hats:  ['xhhohhhoxhhohhh.', 'hhhhohhhohhhohhh', 'hhhhohhhohhhohhh', 'xhhohhhoxhhoxooo'],
        },
      ],
    },

    /* ---- L10: THE IRON CORE (Final Boss Electro-Metal Anthem, D minor, 172 BPM) ---- */
    core: {
      title: 'THE IRON CORE',
      bpm: 172,
      swing: 0.0,
      reverb: { decay: 2.3, wet: 0.25 },
      delay: { time: '8n', feedback: 0.28, wet: 0.16 },
      filterCutoff: 5600,
      sidechain: 0.58,
      palette: {
        lead:    { kind: 'fat',  osc: 'fatsawtooth', count: 3, spread: 26, attack: 0.004, decay: 0.11, sustain: 0.60, release: 0.16, vol: -9, cutoff: 4800 },
        counter: { kind: 'fm',   harmonicity: 2.5, modIndex: 11, attack: 0.003, decay: 0.14, sustain: 0.18, release: 0.18, vol: -15 },
        bass:    { kind: 'mono', osc: 'sawtooth', attack: 0.003, decay: 0.10, sustain: 0.48, release: 0.08, cutoff: 1280, Q: 4.0, oct: 0, vol: -5 },
        pad:     { kind: 'pad',  osc: 'fatsawtooth', count: 3, spread: 28, attack: 0.16, decay: 0.25, sustain: 0.66, release: 0.5, cutoff: 1650, vol: -17 },
        arp:     { kind: 'fm',   harmonicity: 3, modIndex: 4.5, attack: 0.002, decay: 0.075, sustain: 0.04, release: 0.08, vol: -14 },
      },
      arpPattern: [0, 2, 1, 4, 3, 2, 4, 1],
      sections: [
        {
          chords: [
            [50, 53, 57, 62], // Dm
            [50, 53, 56, 62], // Ddim electric tension
            [48, 52, 55, 60], // C
            [45, 49, 52, 57], // A7 dominant drive
          ],
          bass: bOf([38, 38, 36, 45], [0, 0, 12, 0, 10, 0, 12, 0, 0, 0, 12, 0, 10, 0, 7, 0]),
          lead: rOf([
            74, 0, 74, 77, 81, 0, 77, 0, 74, 0, 74, 77, 81, 0, 86, 0,
            74, 0, 74, 77, 80, 0, 77, 0, 74, 0, 77, 0, 80, 0, 77, 0,
            72, 0, 72, 76, 79, 0, 76, 0, 72, 0, 72, 76, 79, 0, 84, 0,
            81, 0, 80, 0, 77, 0, 81, 0, 85, 0, 84, 0, 81, 0, 76, 0,
          ]),
          counter: rOf([
            86, 0, 0, 86, 89, 0, 0, 0, 86, 0, 0, 85, 86, 0, 89, 0,
            86, 0, 0, 84, 86, 0, 0, 0, 80, 0, 0, 77, 80, 0, 84, 0,
            84, 0, 0, 84, 88, 0, 0, 0, 84, 0, 0, 82, 84, 0, 88, 0,
            85, 0, 84, 0, 81, 0, 76, 0, 85, 0, 88, 0, 93, 0, 0, 0,
          ]),
          drums: ['KKk.S.kkKKk.S.kk', 'KKk.S.kkKKk.S.cc', 'KKk.S.kkKKk.S.kk', 'KKKKSSk.SSttTTTT'],
          hats:  ['xhhhohhhxhhhohhh', 'hhhhohhhohhhohhh', 'hhhhohhhohhhohhh', 'xhhohhhoxhhoxooo'],
        },
        {
          chords: [
            [46, 50, 53, 58], // Bb
            [48, 52, 55, 60], // C
            [50, 53, 57, 64], // Dm9
            [45, 49, 52, 55], // A7
          ],
          bass: bOf([34, 36, 38, 33], [0, 0, 12, 0, 7, 0, 12, 0, 0, 0, 12, 0, 7, 0, 12, 10]),
          lead: rOf([
            82, 0, 77, 74, 82, 0, 77, 74, 86, 0, 82, 0, 77, 0, 74, 0,
            84, 0, 79, 76, 84, 0, 79, 76, 88, 0, 84, 0, 79, 0, 76, 0,
            86, 0, 81, 77, 86, 0, 81, 77, 89, 0, 86, 0, 81, 0, 77, 0,
            85, 0, 81, 0, 76, 0, 81, 0, 88, 0, 85, 0, 81, 0, 76, 0,
          ]),
          counter: rOf([
            74, 77, 82, 0, 74, 77, 82, 0, 89, 0, 82, 0, 77, 0, 74, 0,
            76, 79, 84, 0, 76, 79, 84, 0, 91, 0, 84, 0, 79, 0, 76, 0,
            77, 81, 86, 0, 77, 81, 86, 0, 93, 0, 86, 0, 81, 0, 77, 0,
            76, 81, 85, 0, 88, 0, 85, 0, 81, 0, 76, 0, 73, 0, 69, 0,
          ]),
          drums: ['KKk.S.kkKKk.S.kk', 'KKk.S.kkKKk.SScc', 'KKk.S.kkKKk.S.kk', 'KKKKSSKKSSctTTTT'],
          hats:  ['xhhohhhoxhhohhhx', 'hhhhohhhohhhohhh', 'xhhohhhoxhhohhh.', 'xhhohhhoxhhoxooo'],
        },
      ],
    },
  };

  return TRACKS;
})();
window.AUDIO_TRACKS = AUDIO_TRACKS;
