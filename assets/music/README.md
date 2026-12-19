# STEEL RUNNER — Custom Level Music Drop-In Guide

By default, STEEL RUNNER uses its built-in key-free WebAudio synthesizer (`systems/sound.js`), so the game works immediately with zero external audio files and zero console errors.

When you generate your own music tracks (for example using Lyria, Suno, Udio, or any music model), save them right into this folder (`assets/music/`) and enable each track with **one line** inside `EXTERNAL_TRACKS` in `systems/sound.js`:

```js
const EXTERNAL_TRACKS = {
  grass:   'assets/music/grass.mp3',
  desert:  'assets/music/desert.mp3',
  mine:    'assets/music/mine.mp3',
  factory: 'assets/music/factory.mp3',
  boss:    'assets/music/boss.mp3',
  jungle:  'assets/music/jungle.mp3',
  ice:     'assets/music/ice.mp3',
  sky:     'assets/music/sky.mp3',
  volcano: 'assets/music/volcano.mp3',
  core:    'assets/music/core.mp3',
};
```

> All tracks automatically loop (`<audio loop>`), respect the live **MUSIC VOL** slider in Settings, work over `file://`, and fall back to the built-in WebAudio track if a file fails to load.

## Suggested Tracks & Prompts (Loopable Instrumental, 60–90s)

| File | Level | BPM | Suggested Prompt |
|---|---|---|---|
| `grass.mp3` | L1 — FIRST STEPS | 126 | Uplifting modern indie action-platformer synth-rock instrumental, bright hopeful melody in A minor, driving punchy drums, warm bassline, seamless loop, no vocals |
| `desert.mp3` | L2 — DESERT OUTPOST | 104 | Sci-fi desert outpost platformer soundtrack, warm phrygian synth oud lead, steady caravan percussion, atmospheric dusty pads, D minor, loopable instrumental |
| `mine.mp3` | L3 — CRYSTAL MINES | 92 | Mysterious echoing subterranean crystal cavern music, glassy arpeggio chimes, deep warm sub bass, sparse atmospheric drums, E minor, loopable instrumental |
| `factory.mp3` | L4 — IRON FACTORY | 148 | Driving industrial cyberpunk foundry synthwave, metallic percussion, gritty sawtooth bass riff, high-energy action tempo, C minor, seamless loop |
| `boss.mp3` | L5 — GUARDIAN GATE | 164 | Relentless orchestral-electronic boss battle theme, heavy harmonic minor guitar-synth riffs, pounding double-kick drums, epic tension, A minor, loopable |
| `jungle.mp3` | L6 — CANOPY OUTPOST | 118 | Lush futuristic canopy jungle platformer track, bright marimba-like synths, tribal energetic drums, shimmering bioluminescent pads, C major, loopable |
| `ice.mp3` | L7 — GLACIER VAULT | 96 | Ethereal arctic glacier synth soundtrack, crystalline bells, sweeping aurora ambient pads, slow crisp percussion, E minor, seamless loop |
| `sky.mp3` | L8 — SKY ARCHIPELAGO | 112 | Soaring sunlit sky-island action music, sparkling synth arpeggios, airy uplifting chord progression in D major, buoyant breakbeat, loopable |
| `volcano.mp3` | L9 — MAGMA WORKS | 152 | Intense molten lava foundry action metal-synth, aggressive phrygian lead, rapid snare and tom fills, urgent heat, E minor, seamless loop |
| `core.mp3` | L10 — THE IRON CORE | 172 | Climactic final boss electro-metal anthem, razor-sharp futuristic synth leads, thunderous drums, high-voltage sci-fi energy, D minor, loopable |
