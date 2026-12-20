<div align="center">

<img src="assets/branding/logo.png" alt="STEEL RUNNER Logo" width="210" />

<h1>STEEL RUNNER</h1>

<p><strong>A fast, zero-build HD 2D action-platformer built with vanilla HTML5 Canvas, modular JavaScript, Nano Banana HD art, and a stutter-free Tone.js v15 audio engine.</strong></p>

<p>
  <a href="https://steel-runner.vercel.app"><img src="https://img.shields.io/badge/PLAY_LIVE-steel--runner.vercel.app-ffd23f?style=for-the-badge&labelColor=0a0c16" alt="Play Live" /></a>
  <img src="https://img.shields.io/badge/VERSION-1.0.0-4fd6e0?style=for-the-badge&labelColor=0a0c16" alt="Version 1.0.0" />
  <img src="https://img.shields.io/badge/ZERO_BUILD-HTML5_%2B_JS-5ce085?style=for-the-badge&labelColor=0a0c16" alt="Zero Build" />
  <img src="https://img.shields.io/badge/AUDIO-Tone.js_v15-b35df0?style=for-the-badge&labelColor=0a0c16" alt="Tone.js v15" />
</p>

<br />

<a href="https://steel-runner.vercel.app">
  <img src="assets/branding/banner.jpg" alt="STEEL RUNNER Hero Banner" width="100%" />
</a>

<br /><br />

<p>
  <a href="https://steel-runner.vercel.app"><strong>▶ Play in Browser</strong></a>
  &nbsp;·&nbsp;
  <a href="#features">Features</a>
  &nbsp;·&nbsp;
  <a href="#the-10-worlds">10 Worlds</a>
  &nbsp;·&nbsp;
  <a href="#controls">Controls</a>
  &nbsp;·&nbsp;
  <a href="#architecture">Architecture</a>
  &nbsp;·&nbsp;
  <a href="#local-development--testing">Run Locally</a>
</p>

</div>

---

## Overview

**STEEL RUNNER** drops you across **10 handcrafted sci-fi worlds** with responsive platforming, a **6-weapon arsenal**, a **3-hit plasma sword combo**, **upward aiming**, **dash dodge-rolling with i-frames**, **interactive biome hazards**, **3 hidden Data Cores per exploration stage**, and **two telegraphed 3-phase bosses** — all running natively in the browser with **zero build tools** and full **`file://`** compatibility.

---

## Features

| Pillar | Highlights |
| :--- | :--- |
| **HD Visuals & Art** | DPR-aware `1280×720` (up to `1920×1080`) rendering over crisp `480×270` logical physics coordinates; 40+ Nano Banana HD backdrops, seamless tiles, 8 aligned player animation frames, enemies, bosses, props, and weapons. |
| **Bespoke Projectiles** | Custom visual silhouettes, motion trails, and matched impact FX for every shot: gold `pistol` needles, fiery `shotgun` pellets, crackling cyan `laser` rail-beams, locking `seeker` micro-missiles, grounded `wave` shockwaves, spinning `plasma` orbs, jagged `bolt` lightning, and target-reticle `bomb` ordnance. |
| **Fluid Combat & Feel** | Fixed-timestep `60 Hz` loop with `alpha` interpolation, `hitstop`, coyote time, jump buffering, apex hang-time, ceiling corner correction, 6-node physics scarf, **3-hit Sword Combo** (deflects small orbs!), **Upward Attack (`W+X`)**, and **Dash / Dodge Roll (`Shift`/`C`)** with cyan afterimages & i-frames. |
| **Modular Fair Bosses** | Clean `bosses/` engine powering **MECHA GUARDIAN** (L5) and **VOLT WRAITH** (L10). Every attack is telegraphed before firing, mutually exclusive (no mid-dive radial spam or mid-air shockwaves), with smart spacing and `VULNERABLE` punish windows. |
| **Biome Hazards** | Interactive mechanics across L2–L9 via `systems/hazards.js`: crumbling sandstone, moving rail platforms, conveyor belts, timed laser gates, bouncy spore pads, slippery ice & falling icicles, sky updraft columns, and erupting magma geysers. |
| **Replayability & UI** | **3 hidden Data Cores** per exploration stage, live Speedrun timer, persistent **S / A / B / C ranks** & `HITLESS` stars, frosted dark-steel glass UI with corner brackets, keycap hint bars, clickable **5×2 Level Select**, Pause `SETTINGS` with audio ducking, and auto-detected mobile **Touch Controls**. |
| **Tone.js v15 Audio** | Locally bundled `vendor/Tone.js` (`~80 KB` gz) driving **10 multi-section `A/B` soundtracks** (8 bars each) with dedicated `FMSynth` leads, dual-lane drums, smooth click-free sidechain ducking, pre-baked low-CPU reverb, dynamic boss phase escalation (`P1 → P2 → P3`), and pooled combat SFX. Drop in custom `.mp3` tracks anytime via [assets/music/README.md](assets/music/README.md). |

---

## Controls

| Action | Keys / Input |
| :--- | :--- |
| **Move** | `A` / `D` or `←` / `→` |
| **Jump / Double Jump** | `Space` (tap twice mid-air; optional `UP TO JUMP` in Settings) |
| **Dash / Dodge Roll** | `Shift` or `C` (brief i-frames + 1 air dash per jump) |
| **Fire / Melee Combo** | `X` or `F` (hold to autofire; 3-hit combo with Sword) |
| **Aim / Strike Up** | Hold `W` or `↑` + `X` / `F` |
| **Switch Weapon** | `1`–`6`, `Q` / `E`, mouse wheel, or click `#weaponbar` |
| **Pause / Menu** | `Escape` (includes in-level `SETTINGS` & `SND` mute toggle) |
| **Level Select** | `L` from Main Menu (or click `LEVEL SELECT`) |
| **Mobile / Touch** | Automatic on-screen touch pad on coarse-pointer devices |

---

## The 10 Worlds

| # | Level | Biome | Signature Mechanic / Boss | Play |
| :---: | :--- | :--- | :--- | :---: |
| **1** | **FIRST STEPS** | Grass | Warm-up, 3 Data Cores, core combat | [▶ L1](https://steel-runner.vercel.app/levels/level1.html) |
| **2** | **DESERT OUTPOST** | Desert | Key + locked door, **Crumbling Sandstone** | [▶ L2](https://steel-runner.vercel.app/levels/level2.html) |
| **3** | **CRYSTAL MINES** | Mine | Vertical climb, **Moving Rail Platforms** | [▶ L3](https://steel-runner.vercel.app/levels/level3.html) |
| **4** | **IRON FACTORY** | Factory | **Conveyor Belts** & **Timed Laser Gates** | [▶ L4](https://steel-runner.vercel.app/levels/level4.html) |
| **5** | **GUARDIAN GATE** | Fortress | **BOSS 1: MECHA GUARDIAN** (3 phases, hover jets, drop-slam) | [▶ L5](https://steel-runner.vercel.app/levels/level5.html) |
| **6** | **CANOPY OUTPOST** | Jungle | Hoppers debut, **Bioluminescent Bounce Pads** | [▶ L6](https://steel-runner.vercel.app/levels/level6.html) |
| **7** | **GLACIER VAULT** | Ice | Key + bombers, **Slippery Ice** & **Falling Icicles** | [▶ L7](https://steel-runner.vercel.app/levels/level7.html) |
| **8** | **SKY ARCHIPELAGO** | Sky | Chargers debut, **Updraft Wind Columns** | [▶ L8](https://steel-runner.vercel.app/levels/level8.html) |
| **9** | **MAGMA WORKS** | Volcano | Full gauntlet, **Erupting Magma Geysers** | [▶ L9](https://steel-runner.vercel.app/levels/level9.html) |
| **10** | **THE IRON CORE** | Core | **FINAL BOSS: VOLT WRAITH** (3 phases, volt pylons, dive crashes) | [▶ L10](https://steel-runner.vercel.app/levels/level10.html) |

---

## Architecture

Zero build step. `boot.js` is the single source of truth for script load order across `index.html` and every self-contained level page (`levels/levelN.html`).

```text
index.html                  Hub page (?level=1..10 deep link, favicon, OG preview)
boot.js                     Single source of HTML shell, glass dock CSS & script order
main.js                     60 Hz fixed-timestep loop + alpha render interpolation
config/
  game.config.js            Tunable physics, difficulty presets, palette tokens, version
  settings.js               localStorage settings (vol, shake, CRT, dmg nums, upToJump)
audio/
  tracks.js                 10 A/B multi-section Tone.js level soundtracks
vendor/
  Tone.js                   Local Tone.js v15.0.4 bundle (~80 KB gzipped, MIT)
assets/
  branding/                 Nano Banana README logo, hero banner & favicon
  maps/                     11 panoramic backdrops + 10 seamless ground/platform tiles
  sprites/                  8 aligned player frames + 6 enemies + 2 bosses
  weapons/ & props/         6 weapon sprites, key & heart pickups
  music/README.md           Drop-in guide for custom external .mp3 level tracks
bosses/
  defs.js                   BOSS_DEFS registry bag & shared BossKit telegraph helpers
  guardian.js               MECHA GUARDIAN (L5) 3-phase AI + procedural overlays
  wraith.js                 VOLT WRAITH (L10) 3-phase AI + orbiting volt pylons
weapons/
  defs.js, registry.js      Modular weapon registry (pistol, shotgun, laser, sword, grenade, seeker)
entities/
  player.js, enemies.js, bullets.js, boss.js
systems/
  assets.js, backdrop.js, camera.js, fx.js, hazards.js, hud.js,
  input.js, particles.js, physics.js, records.js, render.js,
  sound.js, touch.js, ui.js
screens/
  screen.menu.js, screen.settings.js, screen.game.js, screen.pause.js, screen.gameover.js
levels/
  level.loader.js           Catalog, progression, scaling curve, themes
  level1.html .. level10.html
tests/
  smoke.js                  Headless full-game Node test suite
vercel.json                 Static cache & security headers for Vercel
```

---

## Local Development & Testing

**Play locally** — open `index.html` directly, or serve via HTTP:

```bash
python3 -m http.server 8000
# Open http://localhost:8000
```

**Run the headless smoke test suite:**

```bash
node tests/smoke.js
```

Covers the 60 FPS loop, all screens, all 10 level pages & door navigation, both bosses (phase transitions, telegraphs, mutual exclusion, retry resets), bespoke projectile styles, `Dash` i-frames/cooldown, `Data Cores`, `Records` S/A/B/C rank math, all biome hazards (`crumble`, `mover`, `conveyor`, `laserGate`, `spring`, `ice`, `updraft`, `geyser`), `Tone.js` audio invariants & `toggleMute()`, `UI` widgets, and virtual touch controls.

---

<div align="center">
  <p>Built with HTML5 Canvas · Modular JavaScript · Tone.js · Nano Banana Art · Hosted on Vercel</p>
  <p><a href="https://steel-runner.vercel.app"><strong>https://steel-runner.vercel.app</strong></a></p>
</div>
