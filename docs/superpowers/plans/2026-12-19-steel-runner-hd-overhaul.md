# STEEL RUNNER HD Overhaul Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upgrade STEEL RUNNER to crisp DPR-aware HD rendering (`1280×720` base, up to `1920×1080`) over logical `480×270` coordinates, generate cohesive Nano Banana HD assets for all 10 worlds, entities, props, and weapons, fix combat/engine bugs and deliver butter-smooth feel, redesign the Game UI/HUD with Level Select and mouse+keyboard controls, and modestly enhance the key-free WebAudio engine with an opt-in music drop-in manifest.

**Architecture:** All level coordinates, AABBs, physics constants, and `localStorage` keys stay compatible (`Render.w === 480`, `Render.h === 270`). `Render` scales the backing buffer to native HD with `ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0)` and `imageSmoothingQuality = 'high'`. New `systems/assets.js` and `systems/ui.js` provide non-blocking asset loading with procedural HD fallbacks and pointer/glass-UI primitives. Execution is organized into **5 phases**, each governed by one dedicated skill.

**Tech Stack:** Vanilla HTML5 Canvas + JS (zero build tools, `file://`-safe), Node.js `v26` headless smoke tests (`tests/smoke.js`), Nano Banana (`image-generator` subagent) + Python Pillow `13.0.0` (one-off asset post-processing), WebAudio API (key-free).

**Spec:** [2026-12-19-steel-runner-hd-overhaul-design.md](file:///home/achraf/projects/steel-runner/docs/superpowers/specs/2026-12-19-steel-runner-hd-overhaul-design.md)

## Global Constraints

- **Zero-build `file://` execution:** `boot.js` stays the single source of HTML structure, CSS, and synchronous `document.write` script load order; works from both `index.html` and `levels/levelN.html`. No `fetch()`, no bundlers, no runtime npm dependencies, no external CDN fonts.
- **Asset root:** `boot.js` exposes `window.__ASSET_ROOT = ROOT` (`'../'` when `location.pathname.includes('/levels/') || here.startsWith('level')`, else `''`).
- **Logical coordinate contract:** `CONFIG.CANVAS = { width: 480, height: 270 }`; `Render.w === 480`, `Render.h === 270`. `levels/level1.html`…`level10.html` stay unchanged.
- **Backing HD resolution:** `CONFIG.RENDER = { width: 1280, height: 720, maxDpr: 2, maxWidth: 1920, maxHeight: 1080 }`.
- **Tainted-canvas safety:** Never call `getImageData()` / `toDataURL()` at runtime. Hit-flash uses offscreen canvas `drawImage` + `globalCompositeOperation = 'source-atop'` + `fillRect` (gracefully skipping on headless mocks).
- **Offline font stacks:**
  - UI/Display: `'Segoe UI', 'Inter', system-ui, -apple-system, 'Trebuchet MS', sans-serif`
  - Mono/Badges: `'JetBrains Mono', 'Cascadia Mono', 'SFMono-Regular', ui-monospace, monospace`
- **Keyboard menu index contract (preserves `tests/smoke.js`):**
  - Menu: `[CONTINUE L{n} (if progress > 1), START, SETTINGS, LEVEL SELECT]`
  - Settings: `[0: MUSIC VOL, 1: SFX VOL, 2: SCREEN SHAKE, 3: SHOW FPS, 4: DIFFICULTY, 5: RESET DEFAULTS, 6: CRT OVERLAY, 7: DAMAGE NUMBERS]`
  - Pause: `[RESUME, RESTART LEVEL, QUIT TO MENU]`
  - Game Over: `[RETRY FROM CHECKPOINT, QUIT TO MENU]`
- **Storage keys unchanged:** `steel-runner.settings.v1`, `steel-runner.progress.v1`.
- **Audio constraint:** No `gemini-api` CLI, no `GEMINI_API_KEY`, no failed `<audio>` requests (`Sound.EXTERNAL_TRACKS` starts as `{}`).

## Review Focus

1. **Wide-boss AABB AoE blast:** A friendly grenade exploding just beside `MECHA GUARDIAN`'s outer edge (`w: 48`, > `44px` from center) must still damage the boss via closest-point-on-AABB distance (pinned in Phase 3, Task 3.1).
2. **Hitstop bookkeeping & input safety:** During `Fx.hitstop()` freeze, dead-enemy sweep, `boss.phase` update, `player.dead → gameover`, and open-door `victory` still take effect immediately, and gameplay edge keys are not silently dropped on frozen ticks (pinned in Phase 1, Task 1.3 & Phase 3, Task 3.1/3.2).
3. **Missing/unloaded assets & headless `file://` resilience:** `Assets.get()` returns `null` safely in Node or before `onload`; zero `SecurityError` or blank frames occur; `Sound.EXTERNAL_TRACKS` is empty (pinned in Phase 1, Task 1.2 & Phase 4, Task 4.3).
4. **Level Select `?from=select` progress isolation:** Launching L9 via `?from=select` with `progress() === 1` keeps `CONTINUE` at 1 and does not mark L1–L8 as `REACHED`, while normal door navigation and boss victory still advance `CONTINUE` (pinned in Phase 4, Task 4.2).
5. **Interpolation snap on spawn/respawn/reset:** Player respawn, boss reset, and newly spawned bullets/enemies snap `prevX = x, prevY = y` so render interpolation never streaks from `(0, 0)` or a prior position (pinned in Phase 3, Task 3.1/3.2).

---

## 5-Phase Overview (1 Dedicated Skill per Phase)

| Phase | Dedicated Skill | Scope |
|---|---|---|
| **Phase 1** | `codebase-design` | HD renderer core, `CONFIG`/`Settings` tokens, `LevelLoader.CATALOG`, `systems/assets.js`, `systems/input.js` pointer/wheel, `boot.js`, `main.js` interpolation + hitstop loop |
| **Phase 2** | `dispatching-parallel-agents` | Parallel Nano Banana generation of all 38 HD assets (`bg_*`, `tile_*`, 9 sprites incl. unarmed `player.png`, 2 props, 6 right-facing weapons) + Pillow chroma-key cleanup & optimization |
| **Phase 3** | `tdd` | Test-first combat/physics bug fixes, butter-smooth camera/particles/fx/lighting, HD sprite animations + scarf + active weapon overlay, seamless parallax backdrop & painted tiles |
| **Phase 4** | `ui-design` | `systems/ui.js`, redesigned Menu + Level Select (1–10 `?from=select`), Settings (rows 0–7), Pause, Game Over, HD HUD + progress rail + clickable `#weaponbar`, upgraded key-free `Sound` + `assets/music/README.md` |
| **Phase 5** | `verification-before-completion` | Full `tests/smoke.js` expansion + green run, live browser visual inspection across hub/menu/levels/bosses, `README.md` update, clean `git status` & diff review |

---

## Phase 1: Core HD Architecture & Deep Module Seams
**Dedicated Skill:** `codebase-design` — design clean, small interfaces (`Render`, `Assets`, `Input`, `LevelLoader.CATALOG`) so all later phases consume stable APIs without leaking HD scaling or `file://` quirks.

### Task 1.1: Update `tests/smoke.js` Path & Canvas Mock Harness
**Files:**
- Modify: `tests/smoke.js:6-35`

**Interfaces:**
- Produces: runnable baseline `node tests/smoke.js` pointing at repo root (`path.resolve(__dirname, '..')`) with no-op canvas mocks for HD drawing methods (`setTransform`, `roundRect`, `createPattern`, `quadraticCurveTo`, `ellipse`, `clip`, `rect`, `setLineDash`, `shadowBlur`, `shadowColor`, `globalCompositeOperation`, `imageSmoothingQuality`, `lineCap`, `lineJoin`, `moveTo`, `lineTo`, `closePath`, `fill`, plus `location.pathname = '/index.html'`, `location.search = ''`, `devicePixelRatio = 1`, `matchMedia` absent-safe, and `boot.js` `window.__ASSET_ROOT` stub-safe).

- [ ] **Step 1: Update `DIR` and extend `ctxMock` / `location` / `weaponBarMock` stubs in `tests/smoke.js`**
  Replace line 8 hardcoded path with `const path = require('path'); const DIR = path.resolve(__dirname, '..');`. Add the harmless 2D context methods above and `location.pathname = '/index.html'`, `location.search = ''`, `addEventListener`/`dataset` stub on `weaponBarMock`.
- [ ] **Step 2: Run baseline smoke test to confirm existing behavior passes**
  Run: `node tests/smoke.js`
  Expected: `SMOKE TEST PASSED — steps 1-9 OK: ...`
- [ ] **Step 3: Commit**
  ```bash
  git add tests/smoke.js
  git commit -m "test: resolve smoke test repo root dynamically and stub HD canvas methods"
  ```

### Task 1.2: Tokens, `LevelLoader.CATALOG`, `Assets`, `Input`, `Render`, `boot.js`
**Files:**
- Modify: `config/game.config.js`
- Modify: `config/settings.js`
- Modify: `levels/level.loader.js`
- Create: `systems/assets.js`
- Modify: `systems/render.js`
- Modify: `systems/input.js`
- Modify: `boot.js`
- Test: `tests/smoke.js`

**Interfaces:**
- Produces:
  - `CONFIG.RENDER = { width: 1280, height: 720, maxDpr: 2, maxWidth: 1920, maxHeight: 1080 }`
  - `CONFIG.UI.fontDisplay`, `CONFIG.UI.fontMono`, `CONFIG.FEEL = { apexVy: 32, apexGravScale: 0.68, cornerCorrectPx: 4, lookaheadPx: 38, deadzoneY: 18, maxParticles: 280 }`
  - `CONFIG.VERSION = '0.9.0'`
  - `Settings.data.crtOverlay` (default `false`), `Settings.data.showDmgNums` (default `true`)
  - `LevelLoader.CATALOG`: array of 10 `{ slot, level, name, theme, boss }` entries (`0..9`), matching `levels/level1.html`…`level10.html` verbatim.
  - `Assets`: `{ get(key), has(key), pattern(key, ctx), flash(key), preload(keys), preloadLevel(level, isBoss), WEAPON_ANCHORS, ENEMY_FILES, THEME_LIST, get ready() }`
    - `WEAPON_ANCHORS`: per-weapon `{ w, h, gripX, gripY, muzzleX, muzzleY, melee }` in logical px for overlaying `assets/weapons/<key>.png` on unarmed `player.png`.
    - Returns `null` cleanly when `typeof Image === 'undefined'` or before load completes.
  - `Render`: preserves `w === 480`, `h === 270`, `init`, `resize`, `clear`, `text`, `box`; adds `pixelScale`, `beginFrame()`, `roundBox(x, y, w, h, r, opts)`, `glowText(str, x, y, opts)`, `line(x1, y1, x2, y2, opts)`, `circle(x, y, r, opts)`, `sprite(img, x, y, w, h, opts)`.
  - `Input`: preserves all existing methods; adds `pointer` (`{ x, y, down, moved, clicked }`), `wheel` (number delta, cleared in `endFrame`), `consumeClick() -> boolean`, `resetMouse()`.
  - `window.__ASSET_ROOT` exported by `boot.js`; `SCRIPTS` includes `systems/assets.js` and `systems/ui.js` (stubbed? No — create minimal `systems/ui.js` in Phase 4 or create a clean shell in Task 1.2? Wait: adding `systems/ui.js` to `boot.js` right when we create `systems/ui.js` in Phase 4 avoids a dead missing file! Keep `systems/assets.js` in `boot.js` now, add `systems/ui.js` in Task 4.1).

- [ ] **Step 1: Add Phase 1 assertions to `tests/smoke.js`**
  Add checks at the end of `tests/smoke.js`:
  - `assert.strictEqual(Render.w, 480)` and `assert.strictEqual(Render.h, 270)`
  - `assert.strictEqual(CONFIG.RENDER.width, 1280)` and `assert.strictEqual(CONFIG.RENDER.height, 720)`
  - `assert.strictEqual(LevelLoader.CATALOG.length, 10)` and `assert.strictEqual(LevelLoader.CATALOG[4].boss, true)` and `assert.strictEqual(LevelLoader.CATALOG[9].boss, true)`
  - `assert.strictEqual(Assets.get('player'), null)` (headless safe, no throw)
  - `assert.strictEqual(typeof Assets.WEAPON_ANCHORS.pistol, 'object')`
  - `assert.strictEqual(Settings.data.crtOverlay, false)` and `assert.strictEqual(Settings.data.showDmgNums, true)`
  - `assert.strictEqual(typeof Input.consumeClick, 'function')` and `assert.strictEqual(Input.pointer.x, 0)`
- [ ] **Step 2: Run `node tests/smoke.js` to verify failure**
  Expected: FAIL (`CONFIG.RENDER` / `LevelLoader.CATALOG` / `Assets` undefined).
- [ ] **Step 3: Implement updates in `config/game.config.js`, `config/settings.js`, `levels/level.loader.js`, `systems/assets.js`, `systems/render.js`, `systems/input.js`, and `boot.js`**
  - `boot.js`: export `window.__ASSET_ROOT = ROOT;`, replace `image-rendering: pixelated` with smooth HD canvas framing + dark steel CSS for `#weaponbar` (including `.wslot .wcd` cooldown bar overlay and `.wicon-img`), add `'systems/assets.js'` after `'systems/render.js'`.
  - `systems/assets.js`: non-blocking `Image` cache + `source-atop` offscreen white-flash generator (`try/catch` guarded) + `createPattern` cache + `preloadLevel(level, isBoss)` loading only the current level's `bg_<theme>`, `tile_<theme>`, `player`, `key`, `heart`, 6 weapons, active enemy types, and boss sprite when `isBoss`.
  - `systems/render.js`: HD backing buffer sizing (`min(maxWidth, round(cssW * min(dpr, maxDpr)))`), `imageSmoothingEnabled = true`, `imageSmoothingQuality = 'high'`, `ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0)` in `resize()` and `beginFrame()`, plus `roundBox`, `glowText`, `line`, `circle`, `sprite`.
  - `systems/input.js`: attach `pointermove`/`pointerdown`/`pointerup`/`wheel` listeners mapping client coords through `canvas.getBoundingClientRect()` into logical `480×270` space. Clear `pointer.clicked` and `wheel` on `endFrame()` and `blur`.
  - `levels/level.loader.js`: add `CATALOG` with exact level names/themes copied from `levels/level1.html`…`level10.html` (`FIRST STEPS`/`grass`, `DESERT OUTPOST`/`desert`, `CRYSTAL MINES`/`mine`, `IRON FACTORY`/`factory`, `GUARDIAN GATE`/`boss`, `CANOPY OUTPOST`/`jungle`, `GLACIER VAULT`/`ice`, `SKY ARCHIPELAGO`/`sky`, `MAGMA WORKS`/`volcano`, `THE IRON CORE`/`core`). Keep `THEMES`, `solo()`, `progress()`, `saveProgress()` untouched.
- [ ] **Step 4: Run `node tests/smoke.js` to verify pass**
  Expected: PASS.
- [ ] **Step 5: Commit**
  ```bash
  git add config/game.config.js config/settings.js levels/level.loader.js systems/assets.js systems/render.js systems/input.js boot.js tests/smoke.js
  git commit -m "feat: add HD renderer, asset loader, pointer input, and level catalog"
  ```

### Task 1.3: Fixed-Timestep Interpolation & Hitstop-Safe Loop (`main.js`)
**Files:**
- Modify: `main.js`
- Test: `tests/smoke.js`

**Interfaces:**
- Consumes: `Render.beginFrame()`, `Input.endFrame()`, `CONFIG.LOOP.step`, optional `window.Fx.hitstopActive?.()` (wired fully in Phase 3; safely optional here).
- Produces:
  - Calls `current.draw(alpha)` with `alpha = Math.max(0, Math.min(1, acc / STEP))`.
  - Tightens `MAX_DT = 0.1` to prevent spiral-of-death lag jumps.
  - Passes `Input.endFrame()` only when the active screen is **not** frozen by hitstop (menus/pause/gameover always clear edges every tick; gameplay preserves edges pressed during hitstop until the next sim tick consumes them).
  - Draws FPS pill cleanly in top-right via `Render.roundBox` + `Render.text` using `CONFIG.UI.fontMono`.

- [ ] **Step 1: Add interpolation `alpha` smoke check in `tests/smoke.js`**
  Spy on `ScreenGame.draw` briefly to assert `typeof alpha === 'number' && alpha >= 0 && alpha <= 1` during `pump(2)`.
- [ ] **Step 2: Run `node tests/smoke.js` to verify failure**
  Expected: FAIL (`typeof alpha` is `'undefined'`).
- [ ] **Step 3: Update `main.js`**
  Update loop to invoke `Render.beginFrame()` before `current.draw(alpha)`, tighten `MAX_DT` to `0.1`, skip `Input.endFrame()` only when `current === screens.game && window.Fx && typeof Fx.hitstopActive === 'function' && Fx.hitstopActive()`. Note: make sure `ScreenGame.update()` still guards hitstop internally so `Fx.update(dt)` decays `hitstopT` down to zero!
- [ ] **Step 4: Run `node tests/smoke.js` to verify pass**
  Expected: PASS.
- [ ] **Step 5: Commit**
  ```bash
  git add main.js tests/smoke.js
  git commit -m "feat: add render interpolation and hitstop-aware fixed-timestep loop"
  ```

---

## Phase 2: Parallel Nano Banana HD Asset Pipeline
**Dedicated Skill:** `dispatching-parallel-agents` — fan out cohesive Nano Banana `image-generator` batches in parallel, then run a single clean Python Pillow post-processing pass to remove chroma backgrounds, defringe edges, crop tightly, and resize to budget (~4–6 MB total).

> **Unified Style Anchor (include verbatim in every prompt):**  
> `"Stylized 2D HD sci-fi action-platformer game art, crisp dark ink outlines, clean cel-shaded metallic painted finish, vibrant rim lighting, strong figure-ground contrast, no text, no UI, no watermarks, no frame borders."`

### Task 2.1: Generate 11 Panoramic HD Backdrops (`assets/maps/bg_*.jpg`)
**Files:**
- Create: `assets/maps/bg_menu.jpg`, `bg_grass.jpg`, `bg_desert.jpg`, `bg_mine.jpg`, `bg_factory.jpg`, `bg_boss.jpg`, `bg_jungle.jpg`, `bg_ice.jpg`, `bg_sky.jpg`, `bg_volcano.jpg`, `bg_core.jpg`

- [ ] **Step 1: Dispatch 2–3 parallel `image-generator` batches** (16:9 wide scenic backgrounds, soft open lower-mid contrast, no ground platform bar obstructing bottom gameplay area, harmonious left/right edges for mirrored parallax tiling).
- [ ] **Step 2: Resize/compress with Python Pillow to `1280×720` JPEG Q85** into `assets/maps/bg_<name>.jpg`. Verify dimensions and file size (`< 250KB` each).
- [ ] **Step 3: Visually inspect sample backdrops via `read_file`** (e.g., `bg_menu.jpg`, `bg_grass.jpg`, `bg_boss.jpg`, `bg_ice.jpg`) to verify cohesive style, no text/watermarks, and crisp horizon contrast.
- [ ] **Step 4: Commit**
  ```bash
  git add assets/maps/bg_*.jpg
  git commit -m "assets: add Nano Banana HD backdrops for menu and 10 worlds"
  ```

### Task 2.2: Generate 10 World Surface Tile Textures (`assets/maps/tile_*.jpg`)
**Files:**
- Create: `assets/maps/tile_grass.jpg`, `tile_desert.jpg`, `tile_mine.jpg`, `tile_factory.jpg`, `tile_boss.jpg`, `tile_jungle.jpg`, `tile_ice.jpg`, `tile_sky.jpg`, `tile_volcano.jpg`, `tile_core.jpg`

- [ ] **Step 1: Dispatch parallel `image-generator` batches** for 10 flat orthographic seamless square ground-interior textures (stone/moss/sandstone/crystal-rock/riveted-iron/obsidian-plating/jungle-brick/glacier-ice/sky-masonry/basalt-slag/core-alloy).
- [ ] **Step 2: Resize/crop and make edge-seamless (offset-blend mirror or Pillow seamless check) at `256×256` JPEG Q85** into `assets/maps/tile_<theme>.jpg`.
- [ ] **Step 3: Visually inspect a contact sheet or sample tiles via `read_file`**.
- [ ] **Step 4: Commit**
  ```bash
  git add assets/maps/tile_*.jpg
  git commit -m "assets: add Nano Banana seamless tile textures for all 10 worlds"
  ```

### Task 2.3: Generate Player, 6 Enemies, 2 Bosses, 2 Props & 6 Weapon Sprites
**Files:**
- Create: `assets/sprites/player.png`, `enemy_walker.png`, `enemy_flyer.png`, `enemy_turret.png`, `enemy_hopper.png`, `enemy_bomber.png`, `enemy_charger.png`, `boss_guardian.png`, `boss_wraith.png`
- Create: `assets/props/key.png`, `assets/props/heart.png`
- Create: `assets/weapons/pistol.png`, `shotgun.png`, `laser.png`, `sword.png`, `grenade.png`, `seeker.png`

**Chroma rules:**
- Use **solid flat `#FF00FF` magenta** background for `player`, `walker`, `turret`, `hopper`, `bomber`, `charger`, `guardian`, `key`, `heart`, and weapons.
- Use **solid flat `#00FF00` pure green** background for violet/purple entities (`flyer`, `boss_wraith`).
- **Critical constraints:** `player.png` MUST be **unarmed with an open forward right hand and NO scarf**. All sprites and all 6 weapon images MUST be **clean side-view facing RIGHT** with full body/object inside frame and generous padding.

- [ ] **Step 1: Dispatch parallel `image-generator` batches** for sprites, props, and weapons.
- [ ] **Step 2: Run Python Pillow post-processor** (kept in conversation scratch dir, NOT shipped in repo) to:
  - Flood-fill / chroma-key remove background from edges (preserving internal dark outlines and inner glow/highlights),
  - Defringe color-spill along alpha borders,
  - Tight-crop to alpha bounding box with small padding (`2–4px`),
  - Resize cleanly with `LANCZOS`: `player.png` max `160px` tall; enemies `128–160px`; bosses `320px`; props `96px`; weapons `96px` wide/tall.
- [ ] **Step 3: Visually inspect every transparent sprite on a dark checkerboard composite image via `read_file`** to confirm zero chroma halo, right-facing orientation, unarmed player, and crisp readable silhouettes. Regenerate any flawed sprite immediately!
- [ ] **Step 4: Measure exact grip/muzzle normalized ratios** for the 6 weapons and update `Assets.WEAPON_ANCHORS` in `systems/assets.js` if needed so held weapons line up cleanly with `player.png`'s hand.
- [ ] **Step 5: Check total `assets/` folder size (`du -sh assets`)** — target ~4–7 MB total.
- [ ] **Step 6: Commit**
  ```bash
  git add assets/sprites/ assets/props/ assets/weapons/ systems/assets.js
  git commit -m "assets: add Nano Banana transparent HD sprites, props, and weapons"
  ```

---

## Phase 3: Butter-Smooth Gameplay Logic, Entities, Combat & World FX
**Dedicated Skill:** `tdd` — write failing regression tests in `tests/smoke.js` BEFORE each fix/feature, watch them fail, then implement clean minimal code and verify green.

### Task 3.1: Combat, AABB Blast, Interpolation & Hitstop Core (`systems/fx.js`, `systems/particles.js`, `systems/camera.js`, `entities/bullets.js`)
**Files:**
- Modify: `systems/fx.js`
- Modify: `systems/particles.js`
- Modify: `systems/camera.js`
- Modify: `entities/bullets.js`
- Test: `tests/smoke.js`

**Interfaces:**
- Produces:
  - `Fx`: `{ hit(power), flash(dur), hitstop(dur), hitstopActive(), dmg(x, y, amount, color), toast(title, sub, color, dur), fadeIn(dur), update(dt), draw(), drawWorld(ctx), reset() }`
  - `Particles`: capped at `CONFIG.FEEL.maxParticles` (`280`); adds `ring(x, y, r0, r1, life, color, lineW)`, `glow(x, y, vx, vy, life, color, size)`, `smoke(x, y, vx, vy, life, color, size)`, `cullAndDraw(ctx, camX, camY, viewW, viewH)`.
  - `Camera`: adds `prevX`, `prevY`, `zoom`, `punchZoom(amt)`, `setArena(isBoss)`, `follow(target, world, dt)`, `apply(ctx, alpha)`. Uses directional lookahead (`±38px`), vertical deadzone (`±18px`), exponential damping, and `trauma²` smooth shake honoring `Settings.data.screenShake`.
  - `Bullets`: initializes `prevX = x, prevY = y`, preserves `seek`/`turn` in `fire()` and `spawnRaw()`, adds `explode()` closest-point-on-AABB distance check, emits `Fx.dmg(...)` + `Fx.hitstop(...)` + `Particles.ring(...)` on blasts/hits, draws tracer ribbons and lock-on rings, interpolates draw position via `alpha`.

- [ ] **Step 1: Write failing tests in `tests/smoke.js`**
  - Wide-boss AABB blast: spawn `MECHA GUARDIAN` (`x: 200, y: 202, w: 48, h: 44` — center `(224, 224)`, left edge `200`). Trigger a friendly grenade blast via `Bullets.spawnRaw` aimed to explode at `(168, 224)` (`56px` from center > `44px`, only `32px` from left edge < `44px`) and assert boss HP decreases!
  - Bullet `prevX/prevY`: immediately after `Bullets.fire(...)`, assert `b.prevX === b.x && b.prevY === b.y`.
  - Particle cap: spawn `400` particles and assert `Particles.count() <= 280`.
  - Hitstop decay: `Fx.hitstop(0.05); assert.strictEqual(Fx.hitstopActive(), true); Fx.update(0.06); assert.strictEqual(Fx.hitstopActive(), false);`.
  - Floating damage numbers & toast safety: `Fx.dmg(10, 20, 2, '#ffd23f'); Fx.toast('TEST', 'SUB'); Fx.update(0.2); Fx.draw();`.
  - Camera trauma & lookahead: facing right shifts target camera ahead; `Camera.shake` honors `screenShake = false`.
- [ ] **Step 2: Run `node tests/smoke.js` to confirm failure**
- [ ] **Step 3: Implement `systems/fx.js`, `systems/particles.js`, `systems/camera.js`, and `entities/bullets.js`**
  - `systems/fx.js`: cached offscreen scanline pattern (only drawn when `Settings.data.crtOverlay`), cached vignette, red corner damage gradient (intensified at low HP), white flash, `hitstopT` timer, floating damage numbers (`Settings.data.showDmgNums`), toast queue, and `fadeInT` wipe on page entry.
  - `entities/bullets.js`: helper `distSqToRect(px, py, r)` clamping point to `[r.x, r.x+r.w] × [r.y, r.y+r.h]`; pass `alpha` into `Bullets.draw(ctx, alpha)`.
- [ ] **Step 4: Run `node tests/smoke.js` to confirm PASS**
- [ ] **Step 5: Commit**
  ```bash
  git add systems/fx.js systems/particles.js systems/camera.js entities/bullets.js tests/smoke.js
  git commit -m "feat: add hitstop, AABB blast fix, interpolation, trauma camera, and FX pool"
  ```

### Task 3.2: Player Feel, Corner Correction, Apex Hang, Scarf & Weapon Overlay (`entities/player.js`)
**Files:**
- Modify: `entities/player.js`
- Test: `tests/smoke.js`

**Interfaces:**
- Consumes: `Assets.get('player')`, `Assets.get('weapon_' + key)`, `Assets.flash('player')`, `Assets.WEAPON_ANCHORS`, `CONFIG.FEEL`, `Fx.hitstop`, `Particles.ring`.
- Produces: `player.prevX`, `player.prevY`, `player.swapPop`, `player.draw(ctx, alpha)`, `player.scarf` (6-node physics ribbon), corner correction (`<= 4px`), apex hang-time (`|vy| < 32` while jump held → `0.68×` gravity), turnaround dust puff, double-jump expanding ring, grounded contact shadow, unarmed HD sprite + overlaid active weapon with recoil/slash swing animation, fallback pixel sprite with `'G': '#345870'` fixed.

- [ ] **Step 1: Write failing tests in `tests/smoke.js`**
  - Fallback `PAL` fix: assert `player.js` source includes `G:` inside `PAL`.
  - Respawn interpolation snap: move player to `(500, 100)`, call `player.respawn()`, assert `player.prevX === player.x && player.prevY === player.y`.
  - Corner correction: place a floating solid platform overhead overlapping the player's top-left corner by `3px`, jump upward into it, assert player is nudged cleanly sideways past the corner and keeps upward velocity (`vy < -100`).
  - Apex hang-time: verify rising with jump held near `vy = -20` accelerates downward slower than falling without jump held.
- [ ] **Step 2: Run `node tests/smoke.js` to confirm failure**
- [ ] **Step 3: Implement `entities/player.js`**
  Include clean HD rendering using `Assets.get('player')` scaled proportionally with feet anchored strictly to `(x + w/2, y + h)` (collision bottom center!), dynamic scarf behind neck, active weapon sprite overlay anchored from `Assets.WEAPON_ANCHORS[key]`, soft sinusoidal invulnerability shimmer, contact shadow cast to nearest solid surface below, and fallback pixel sprite if `Assets.get('player')` is `null`.
- [ ] **Step 4: Run `node tests/smoke.js` to confirm PASS**
- [ ] **Step 5: Commit**
  ```bash
  git add entities/player.js tests/smoke.js
  git commit -m "feat: polish player feel with corner correction, apex hang, scarf, and HD sprite overlay"
  ```

### Task 3.3: Enemies, Bosses, Seamless Backdrop & Game World (`entities/enemies.js`, `entities/boss.js`, `systems/backdrop.js`, `screens/screen.game.js`)
**Files:**
- Modify: `entities/enemies.js`
- Modify: `entities/boss.js`
- Modify: `systems/backdrop.js`
- Modify: `screens/screen.game.js`
- Test: `tests/smoke.js`

**Interfaces:**
- Consumes: `Assets.get(...)`, `Assets.pattern(...)`, `Assets.flash(...)`, `Fx.dmg`, `Fx.toast`, `Fx.hitstop`, `Camera.punchZoom`, `Particles.ring`.
- Produces:
  - `Enemies`: `prevX/prevY`, immediate dead-enemy removal inside `Enemies.hurt()` (so corpse sweep never lags behind hitstop), HD sprites with procedural bounce/flap/rotor/squash/stun stars/turret laser-sight telegraph/bomber ground reticle, cached white-silhouette hit-flash, micro health bar when `hp < maxHp`, `draw(ctx, alpha)`.
  - `Boss`: `prevX/prevY` snapped on spawn & reset, **synchronous `boss.phase` update inside `boss.hurt()`**, phase-shift toast (`PHASE 2`, `OVERDRIVE`) + hitstop + camera zoom punch + shockwave ring, HD sprites for both bosses with reactor/aura/arc/telegraph overlays, `draw(ctx, b, alpha)`.
  - `Backdrop`: mirrored seamless Nano Banana HD backdrop scroll + horizon color glaze + layered procedural mid-ground silhouettes/shafts/aurora/lightning + glowing HD motes; clean procedural fallback if image is `null`.
  - `ScreenGame`: hitstop-aware `update(dt)` (freezes motion/AI/bullets during hitstop while still running `Fx.update`, `Camera.update`, `player.dead → gameover`, checkpoint/key/pickup? Wait: keep door `victory` check running even during hitstop!), calls `Assets.preloadLevel(level, isBoss)` and `Fx.fadeIn(0.45)` + `Fx.toast('LEVEL ' + (levelIndex + 1), level.name, T.groundTop, 1.8)` on `enter()`, renders tiled Nano Banana ground/platforms with lit bevel rim caps & drop shadows, animated checkpoints/key/hearts/shimmering portal, additive ambient lighting pass, and passes `alpha` to all world `draw` calls.

- [ ] **Step 1: Write failing tests in `tests/smoke.js`**
  - Synchronous boss phase shift: after `boss.hurt(16)` on Guardian (`45 -> 29`) **before** any `pump()`, assert `boss.phase === 2`.
  - Immediate sword kill sweep even with hitstop active: `key('x'); pump(1);` (after spawning walker in reach) asserts `Enemies.count() === 0` and `Fx.hitstopActive()` doesn't prevent victory/gameover transitions.
  - Backdrop draws cleanly with `alpha` and missing image fallback across all 10 themes.
- [ ] **Step 2: Run `node tests/smoke.js` to confirm failure**
- [ ] **Step 3: Implement `entities/enemies.js`, `entities/boss.js`, `systems/backdrop.js`, and `screens/screen.game.js`**
  - Note: in `ScreenGame.enter()`, check `new URLSearchParams(location.search).get('from') === 'select'` — when true, skip `LevelLoader.saveProgress(levelIndex + 1)` so Level Select previewing does not overwrite `CONTINUE` (also verified in Task 4.2!).
  - Note: keep `ScreenGame.draw()` intro card sleek and non-blocking (translucent banner strip instead of dark full-screen box covering the whole start frame!).
- [ ] **Step 4: Run `node tests/smoke.js` to confirm PASS**
- [ ] **Step 5: Commit**
  ```bash
  git add entities/enemies.js entities/boss.js systems/backdrop.js screens/screen.game.js tests/smoke.js
  git commit -m "feat: upgrade enemies, bosses, parallax backdrops, tiles, and world lighting"
  ```

---

## Phase 4: Modern Game UI, Interactive Menus, HUD & Key-Free Audio
**Dedicated Skill:** `ui-design` — clear visual hierarchy (1 focal point per view), cohesive dark-steel/amber design tokens, consistent component states (default/hover/active/focus), zero overlap, mouse+keyboard parity.

### Task 4.1: `systems/ui.js` & Upgraded `systems/hud.js` + Clickable `#weaponbar`
**Files:**
- Create: `systems/ui.js`
- Modify: `boot.js` (register `systems/ui.js` before `systems/hud.js`)
- Modify: `systems/hud.js`
- Test: `tests/smoke.js`

**Interfaces:**
- Produces:
  - `UI`: `{ panel(x, y, w, h, opts), button(rect, label, opts), pill(x, y, w, h, text, opts), hit(rect), progressBar(x, y, w, h, value, max, trail, opts), statRow(x, y, w, label, value, color) }` — crisp frosted glass cards, hover glow states, mouse hit detection using `Input.pointer`.
  - `HUD.draw({ player, world, level, levelIndex, hasKey })`:
    - Top-left: glass card with HD hearts (`Assets.get('heart')` or crisp vector heart) + smooth delayed damage-trail HP bar, level badge (`L1 · FIRST STEPS`), key pill (when `level.key`), air-jump wing pips.
    - Top-center (boss): cinematic boss frame with delayed damage trail, color shift by phase, phase ticks, phase-3 warning glow.
    - Top-right: compact level-progress rail (`player.x / exit.x`, checkpoint flag ticks, key pip, portal pip).
    - Bottom: dynamic controls hint reading `Weapons.count()` (`1-6` instead of hardcoded `1-4`) + scroll-wheel cue.
  - `HUD.weaponBar(player)`: renders real `assets/weapons/<key>.png` thumbnails inside `#weaponbar` (fallback color swatch if missing/error), live `.wcd` cooldown bar height/width synced from `player.cooldown / def.fireRate`, clickable slots calling `player.switchWeapon(i)`, plus mouse wheel cycling (`Input.wheel`) hook in `Player.update()` or `ScreenGame.update()`.

- [ ] **Step 1: Add failing tests in `tests/smoke.js`**
  - Verify `HUD.draw` calls `Render.text` with `'1-6'` (and NOT `'1-4'`).
  - Verify `UI.hit` accurately reports inside/outside rects against `Input.pointer`.
  - Verify `HUD.weaponBar(player)` writes `data-i` slots matching `Weapons.count()` (`6`) and safely includes `.wcd` element markup.
- [ ] **Step 2: Run `node tests/smoke.js` to confirm failure**
- [ ] **Step 3: Implement `systems/ui.js`, register it in `boot.js`, upgrade `systems/hud.js`, and wire `Input.wheel` weapon cycling in `entities/player.js`**
- [ ] **Step 4: Run `node tests/smoke.js` to confirm PASS**
- [ ] **Step 5: Commit**
  ```bash
  git add systems/ui.js boot.js systems/hud.js entities/player.js tests/smoke.js
  git commit -m "feat: add UI primitives, modern HD HUD, progress rail, and clickable weapon dock"
  ```

### Task 4.2: Menu + Level Select (`?from=select`), Settings, Pause & Game Over
**Files:**
- Modify: `screens/screen.menu.js`
- Modify: `screens/screen.settings.js`
- Modify: `screens/screen.pause.js`
- Modify: `screens/screen.gameover.js`
- Test: `tests/smoke.js`

**Interfaces:**
- Consumes: `UI`, `Assets.get('bg_menu')`, `Assets.get('bg_' + theme)`, `LevelLoader.CATALOG`, `LevelLoader.progress()`, `Settings.data`.
- Preserves exact keyboard item/row indices from Global Constraints!
- Menu adds Level Select 5×2 modal grid (opened by selecting `LEVEL SELECT`, clicking it, or pressing `L`; Esc closes modal). Launching from Level Select sets `location.href = 'levels/level' + n + '.html?from=select'`.
- Settings adds rows `6: CRT OVERLAY` and `7: DAMAGE NUMBERS` after `5: RESET DEFAULTS`, plus draggable/clickable bars and live volume preview chime via `Sound.play('uiMove')`.
- Pause & Game Over render sleek frosted centered cards over the live frozen canvas with compact run stats (Level, HP, Deaths, Progress %) and mouse+keyboard activation.

- [ ] **Step 1: Add failing tests in `tests/smoke.js`**
  - Settings rows `6` (`CRT OVERLAY`) and `7` (`DAMAGE NUMBERS`) toggle & persist to `localStorage` without shifting rows `0–5`.
  - Menu `L` hotkey opens Level Select modal; `Escape` closes it back to menu.
  - `?from=select` progress isolation: reset `store['steel-runner.progress.v1'] = '1'`, set `location.search = '?from=select'`, call `gotoPage(9)`, assert `LevelLoader.progress() === 1`. Then clear `location.search = ''`, call `gotoPage(2)`, assert `LevelLoader.progress() === 2`.
- [ ] **Step 2: Run `node tests/smoke.js` to confirm failure**
- [ ] **Step 3: Implement `screens/screen.menu.js`, `screens/screen.settings.js`, `screens/screen.pause.js`, and `screens/screen.gameover.js`**
- [ ] **Step 4: Run `node tests/smoke.js` to confirm PASS**
- [ ] **Step 5: Commit**
  ```bash
  git add screens/screen.menu.js screens/screen.settings.js screens/screen.pause.js screens/screen.gameover.js tests/smoke.js
  git commit -m "feat: redesign menu with Level Select, settings, pause, and game over screens"
  ```

### Task 4.3: Upgraded Key-Free WebAudio & Future Drop-In Music Guide (`systems/sound.js`, `assets/music/README.md`)
**Files:**
- Modify: `systems/sound.js`
- Create: `assets/music/README.md`
- Test: `tests/smoke.js`

**Interfaces:**
- Produces:
  - `Sound.EXTERNAL_TRACKS = {}` (empty by default → zero failed `<audio>` requests).
  - `Sound.setVolume()` (called live when Settings adjusts music/sfx volume, using `setTargetAtTime` smoothing).
  - Warm master lowpass filter (`~11 kHz`) feeding `DynamicsCompressor`, subtle algorithmic delay/reverb send tuned per theme (`mine`, `ice`, `sky`, `core`), gentle lowpass filter on saw/square voices, subtle sustained chord **pad** layer per theme, `±4%` micro pitch randomization on repeated combat SFX, richer layered `sword`/`boom`/`bossDie`/`weaponSwap`/`land` SFX.
  - `<audio loop>` playback path for any populated `EXTERNAL_TRACKS[kind]` resolved via `window.__ASSET_ROOT`, auto-falling back to WebAudio synth on load error.
  - `assets/music/README.md` listing all 10 theme keys, exact filenames (`assets/music/grass.mp3` … `core.mp3`), BPM/mood, tailored music prompts for future user generation, and the 1-line `EXTERNAL_TRACKS` edit.

- [ ] **Step 1: Add failing tests in `tests/smoke.js`**
  - `assert.deepStrictEqual(Sound.EXTERNAL_TRACKS, {})`
  - `assert.strictEqual(typeof Sound.setVolume, 'function')`
  - `Sound.play('land'); Sound.play('swap'); Sound.play('phaseShift'); Sound.setVolume();` (no throw without WebAudio)
- [ ] **Step 2: Run `node tests/smoke.js` to confirm failure**
- [ ] **Step 3: Implement `systems/sound.js` and `assets/music/README.md`** (and wire subtle `Sound.play('swap')` in `player.switchWeapon` and `Sound.play('land')` on heavy landing + `Sound.play('phaseShift')` on boss phase change if not yet called).
- [ ] **Step 4: Run `node tests/smoke.js` to confirm PASS**
- [ ] **Step 5: Commit**
  ```bash
  git add systems/sound.js assets/music/README.md entities/player.js entities/boss.js tests/smoke.js
  git commit -m "feat: enhance key-free WebAudio synth and add drop-in music manifest guide"
  ```

---

## Phase 5: Verification, Browser Inspection & Documentation
**Dedicated Skill:** `verification-before-completion` — gather real automated AND visual browser evidence before claiming completion.

### Task 5.1: Full Smoke Suite, Local Browser Visual Verification & Docs
**Files:**
- Modify: `README.md`
- Fix any visual/layout/alignment bugs caught during browser inspection.

- [ ] **Step 1: Run full headless smoke suite**
  Run: `node tests/smoke.js`
  Expected: `SMOKE TEST PASSED` with zero errors.
- [ ] **Step 2: Run real browser visual verification via `browser` subagent**
  Serve the repo locally (`python3 -m http.server 8765` in background, kill cleanly afterward!) and inspect:
  - `index.html` (Main Menu HD backdrop, glass panel, typography, v0.9.0 badge)
  - Level Select modal (10-world cards, thumbnails, boss badges, close with Esc)
  - `Settings` screen (bars, toggles, rows 0–7)
  - `levels/level1.html` (grass backdrop seamless scroll, painted ground/platforms, unarmed `player.png` + dynamic scarf + active weapon overlay, enemy sprites, HD HUD, progress rail, `#weaponbar` fit below canvas with zero overlap, zero console errors)
  - `levels/level5.html` (`MECHA GUARDIAN` boss sprite, boss health bar, arena lighting)
  - `levels/level10.html` (`VOLT WRAITH` boss sprite, core backdrop/pylons)
  - Verify `file://` image-load paths & zero console 404 errors (zero missing music requests!).
- [ ] **Step 3: Fix any visual misalignment, halo fringe, clipping, or console warning surfaced by browser inspection** and re-verify both screenshots and `node tests/smoke.js`.
- [ ] **Step 4: Update `README.md`** to document `v0.9.0` HD overhaul, Nano Banana `assets/` structure, mouse/wheel/Level-Select controls, new settings (`CRT OVERLAY`, `DAMAGE NUMBERS`), and link to `assets/music/README.md`.
- [ ] **Step 5: Stop temp HTTP server, inspect `git status` and `git diff --stat`, confirm no stray scratch files in repo, and make final commit**
  ```bash
  git status
  git add README.md
  git commit -m "docs: document v0.9.0 HD overhaul, controls, assets, and music drop-in"
  ```

---

## Self-Review Check (Completed)
- **Spec coverage:** Every spec section (5.1 HD Render, 5.2 Nano Banana Assets + unarmed player + right-facing weapons, 5.3 Seamless Backdrop/Tiles, 5.4 Loop/Interpolation/Hitstop/Camera/Player/Enemies/Bosses/Bullets, 5.5 Particles/Light/FX, 5.6 UI/Menu/Level Select/Settings/Pause/GameOver/HUD/`#weaponbar`, 5.7 Key-Free Sound + `assets/music/README.md`, 5.8 Smoke Tests + Browser Verification) maps cleanly to Tasks 1.1–5.1.
- **Step scan:** Every task has unambiguous signatures, test assertions, exact verification commands, and commit checkpoints; no full code transcripts or TBDs.
- **Type consistency:** `Render.beginFrame`, `Render.roundBox`, `Assets.get/pattern/flash/WEAPON_ANCHORS/preloadLevel`, `Input.pointer/wheel/consumeClick`, `Fx.hitstop/hitstopActive/dmg/toast/fadeIn`, `UI.panel/button/pill/hit/progressBar`, `LevelLoader.CATALOG`, `Sound.EXTERNAL_TRACKS/setVolume` match consistently across all tasks.
- **Review Focus:** All 5 edge cases are pinned with explicit failing tests in Tasks 1.2, 3.1, 3.2, 3.3, 4.2, and 4.3.
- **Proportion:** Concise plan proportional to the spec (~320 lines for a 5-phase full overhaul).
