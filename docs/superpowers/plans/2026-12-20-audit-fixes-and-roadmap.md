# Steel Runner — Full Game Audit, Fix Plan & Feature Roadmap

**Date:** 2026-12-20  
**Branch / Commit:** `feat/hd-overhaul` (`2ed537b`)  
**Baseline Verification:** `node tests/smoke.js` → `PASS` (all 10 levels, 2 bosses, Tone.js audio, 6 weapons)  
**Asset Footprint:** `assets/` `2.1 MB`, `vendor/Tone.js` `344 KB` (`~80 KB` gzipped), source `~384 KB`.

---

## 1. Findings & Bugs (Ordered by Severity)

### High Severity (Gameplay Feel / Usability / Broken Flows)
1. **L5 Mid-Boss Victory Kicks Players Back to Menu (`screens/screen.game.js:114-140, 429-448`)**
   - Beating `MECHA GUARDIAN` on `level5.html` sets `victory = true` and only offers `PRESS ENTER OR ESC TO RETURN TO MENU` (`../index.html`) instead of proceeding directly to `level6.html`.
   - The Victory overlay also has **no mouse click handler**.
2. **`W` / `ArrowUp` Dual-Binding Conflict (`entities/player.js:241, 309`)**
   - Pressing `W` or `ArrowUp` to aim straight upward (`aimUp`) from the ground immediately triggers `jumpBuffer`, launching the player upward when they only wanted to fire overhead.
3. **Missing `<meta name="viewport">` on All 10 Level Pages (`levels/level1.html` – `levels/level10.html`)**
   - Only `index.html` has a viewport meta tag; mobile/tablet browsers render all 10 levels zoomed out with unreadable HUD/weapon bar.
4. **`hard` Difficulty HP Math Skips `1 HP` Critical State (`config/game.config.js:58`, `entities/player.js:440`, `screens/screen.game.js:460`)**
   - `playerHealth: 5`, `damage: 1.25`: hits go `5 → 3.75 (HUD 4) → 2.5 (HUD 3) → 1.25 (HUD 2) → 0 (DEAD)`. Players never see `1/5` HP or the critical heartbeat vignette on standard 1-damage hits.

### Medium Severity (UX, Audio, Architecture & Polish)
5. **No Pause Settings / Audio Ducking (`screens/screen.pause.js`, `systems/sound.js`)**
   - Players cannot adjust `MUSIC VOL`, `SFX VOL`, `SCREEN SHAKE`, or `CRT` while inside a level.
   - Pausing keeps background music playing at full volume instead of gently ducking / lowering filter cutoff.
6. **`Camera.shake(power, dur)` Ignores `dur` & `baseY` Assumes Fixed Height (`systems/camera.js:19, 29-36`)**
   - `dur` is unused (`shakeTime = Math.max(shakeTime, 0)`), and decay is hardcoded (`dt * 2.4`).
   - `baseY` starts at `0`, which breaks vertical framing if taller levels (`h > 270`) are introduced.
7. **Turrets Fire Without Telegraph (`entities/enemies.js:215-231`)**
   - Unlike chargers, hoppers, bombers, and both bosses, turrets fire the instant `cooldown <= 0` with line-of-sight, without a brief charging glow or lock flash.
8. **Invalid `?level=` Query Accepts Decimals (`index.html:16-19`)**
   - `?level=1.5` passes `Number(q) >= 1 && Number(q) <= 10` and redirects to `levels/level1.5.html` (404).
9. **Level Select Modal Has No Visible Close Button (`screens/screen.menu.js:200-240`)**
   - Mouse-only players must know to press `ESC` to close Level Select.
10. **No `RESET PROGRESS` Option (`screens/screen.menu.js`, `levels/level.loader.js`)**
    - Once `CONTINUE L10` is reached, players cannot reset progress from the UI without clearing `localStorage`.

### Low Severity (Performance / Hygiene / Hosting)
11. **Both Boss Sprites Preloaded on Every Boss Level (`systems/assets.js:126-128`)**
    - L5 loads `boss_wraith.png` and L10 loads `boss_guardian.png` unnecessarily.
12. **Vercel Cache & Security Headers (`vercel.json`)**
    - `vendor/Tone.js` lacks a long-term `Cache-Control` header; basic static headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy`) are not configured.
13. **Version Drift (`config/game.config.js:8`)**
    - Still reports `VERSION: '0.9.0'` after combo/up-attack, 8 player frames, bespoke projectiles, modular bosses, and Tone.js audio.
14. **Silent `try/catch` in `Sound.play()` & No Console Warning Switch (`systems/sound.js:518`)**
    - Good for runtime stability, but makes diagnosing future synth typos harder.
15. **No Touch Controls for Mobile (`boot.js`, `systems/input.js`)**
    - `#game` sets `touch-action: none`, yet there are no on-screen touch buttons on narrow viewports.
16. **Menu `CONTINUE` vs Boss Checkpoints / Replay Stats**
    - No per-level best time, death count, or star/rank badge saved to `localStorage`.

---

## 2. Complete Fix Plan (4 Small Verified Phases)

### Phase A — Critical Bug Fixes & Input Precision
1. **Fix `?level=` Validation (`index.html`)** — require integer `1..10` (`const n = Number(q); if (Number.isInteger(n) && n >= 1 && n <= 10)`).
2. **Add `<meta name="viewport">` to `levels/level1.html` – `levels/level10.html`** (or inject it inside `boot.js` as single source of truth too).
3. **Fix L5 Mid-Boss Victory Flow (`screens/screen.game.js`)** — when beating L5 (`levelIndex === 4`), display `NEXT LEVEL` (`level6.html`) + `MENU` (`../index.html`) clickable buttons; keep L10 as final Victory screen with clickable `PLAY AGAIN` / `MENU`.
4. **Fix `hard` Difficulty HP Readability (`config/game.config.js` or `entities/player.js`)** — change `hard` damage multiplier from `1.25` to `1.5` with `6 HP` (or keep `5 HP` with `damage: 1.0`, faster enemies `1.18`, tighter boss cooldown `0.80`) so every hit is a clean whole-heart step and `1 HP` critical warning always triggers.
5. **Fix `W`/`ArrowUp` Jump vs Aim-Up Conflict (`entities/player.js`, `systems/input.js`)** — bind jump strictly to `Space` (keep `W`/`ArrowUp` for aim-up, OR add a quick setting toggle `upToJump: false` / only trigger jump on `W`/`ArrowUp` when NOT holding `x`/`f`).

### Phase B — Pause UX, Audio Ducking & Camera/Enemy Polish
6. **Add `SETTINGS` Access + Audio Lowpass Ducking in Pause (`screens/screen.pause.js`, `screens/screen.settings.js`, `systems/sound.js`)**
   - Add `SETTINGS` row inside Pause (tracking `returnTo` screen in `ScreenSettings`), plus a `Sound.setPaused(bool)` method that smoothly dims music volume and closes the filter during Pause.
7. **Fix `Camera.shake(power, dur)` & `baseY` Init (`systems/camera.js`)**
   - Track real `shakeDur` decay rate (`1 / Math.max(0.08, dur)`) and snap `baseY` on the first `follow()` frame after `reset()`.
8. **Add Turret Charge Telegraph (`entities/enemies.js`)**
   - Show a bright red warning flare / laser sight line during the final `0.35s` before firing.
9. **Add Close (`×`) Button to Level Select + `RESET PROGRESS` in Settings (`screens/screen.menu.js`, `screens/screen.settings.js`)**.

### Phase C — Hosting, Asset Hygiene & Version Bump
10. **Preload Only the Active Boss Sprite (`systems/assets.js`)** — pass `bossKind` or level index to `preloadLevel`.
11. **Update `vercel.json`** — add immutable/long cache header for `/vendor/(.*)` plus `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`.
12. **Bump `CONFIG.VERSION` to `1.0.0-rc1`** (or `0.10.0`).
13. **Add Regression Tests (`tests/smoke.js`)** — cover integer `?level=` helper, L5 `NEXT LEVEL` transition, `Camera.shake` duration honor, turret telegraph state, and clean `hard` whole-HP steps.

### Phase D — Optional Mobile Support
14. **Responsive Virtual Touch Pad (`systems/touch.js`)** — auto-shows only on touch devices (`pointer: coarse`): Left/Right, Jump, Fire, Aim-Up, Weapon Swap.

---

## 3. Recommended Next Features & Level Roadmap

### Gameplay & Level Mechanics (High Impact)
1. **Interactive Hazards & Level Gimmicks** (give each biome a signature mechanic!):
   - `desert`: **Quicksand** & crumbling sandstone bridges.
   - `mine`: **Moving minecarts / rail platforms** & breakable crystal walls.
   - `factory`: **Conveyor belts**, timed steam vents, laser gates.
   - `ice`: **Low-friction icy floors** & falling icicles with floor warning reticles.
   - `sky`: **Updraft wind tunnels** & bouncy cloud/jump pads.
   - `volcano`: **Rising/pulsing magma geysers** & timed lava drips.
2. **Collectibles & Replayability**
   - **3 Hidden Data Cores / Stars per level** (saved in `localStorage`) + **Speedrun Timer & Rank (`S/A/B/C`)**.
   - **Best-time badge** displayed on the 5×2 Level Select grid.
3. **Player Abilities & Combat Depth**
   - **Dash / Dodge Roll (`Shift` or `C`)** with brief i-frames + cyan afterimages — transforms boss fights and platforming feel!
   - **Charge Shot** on Pistol/Laser or **Weapon Upgrades** unlocked at L3, L6, L9.
   - **Checkpoints & Boss Practice Mode** (jump directly to L5/L10 with full stats & hitless badge).
4. **Story & World Polish**
   - Brief **2-line mission briefing / comic card** before L1, L5, and L10.
   - **Animated Victory Ending Sequence** on L10 showing total clear time, deaths, collectibles, and rank.
   - **Custom generated music drop-in** (your own Suno/Udio/Lyria `.mp3` files into `assets/music/` via `EXTERNAL_TRACKS`).
5. **New Levels / Boss Rush**
   - **Level 11–15 (World 3)** with a **3rd Boss** (`CRYO TITAN` or `OMEGA CORE`).
   - **Boss Rush Mode** (Guardian → Wraith back-to-back with a single HP bar & leaderboard timer).
   - **Localization Toggle (`EN / AR`)** with RTL-friendly menu labels.
