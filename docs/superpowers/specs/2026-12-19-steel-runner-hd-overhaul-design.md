# STEEL RUNNER — HD Overhaul, Nano Banana Assets, Smoothness & UI Design Spec

**Date:** 2026-12-19  
**Target Version:** `v0.9.0`  
**Selected Approach:** **Approach A** — HD canvas rendering (`1280×720` backing, DPR-aware up to `1920×1080`) over the existing `480×270` logical world coordinates, preserving all 10 levels' physics, balance, `file://` compatibility, and automated smoke tests.

---

## 1. Intent & Why

The user wants a comprehensive (`Full improve`) upgrade to **STEEL RUNNER** covering:
1. **Modern, polished Game UI** (menus, level select, settings, pause, game over, in-game HUD, and weapon dock).
2. **Logic fixes & "butter-smooth" game feel** (frame-rate-independent rendering, physics/camera polish, impact feedback, combat bug fixes).
3. **HD visual assets generated with Nano Banana** (maps/backdrops, surface tiles, player, 6 enemies, 2 bosses, key/pickup props, and 6 weapon icons).
4. **Modestly improved, key-free audio** using the built-in WebAudio synthesizer (no API keys or external downloads required), structured so the user can easily drop in their own generated music tracks later.

The user explicitly selected **Option 2 (HD rendering instead of 16-bit pixel scaling)**, **Approach A (keep logical world coordinates intact)**, and **key-free WebAudio improvement** with future self-generated music drop-in support.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **Crisp HD visuals everywhere:** Backing canvas renders at native HD (`1280×720` base, DPR-scaled up to `1920×1080`) with `imageSmoothingEnabled = true` and `imageSmoothingQuality = 'high'`, scaled responsively at `16:9` while reserving room for the `#weaponbar` dock.
- **Cohesive Nano Banana art across all 10 worlds:** Dedicated HD panoramic backdrop and ground/platform material texture per theme (`grass`, `desert`, `mine`, `factory`, `boss`, `jungle`, `ice`, `sky`, `volcano`, `core`), plus a hero menu backdrop, transparent HD sprites for player + 6 enemies + 2 bosses, key/heart props, and 6 weapon icons.
- **Silky-smooth motion & game feel:** Render interpolation (`alpha` between fixed `1/60` physics ticks) for 60/120/144Hz monitors, brief hitstop, exponential-damped lookahead camera with vertical deadzone & trauma shake, corner correction on head-bonks, subtle jump-apex hang time, dynamic scarf ribbon, grounded shadows, ambient lighting pass, floating damage numbers, and capped/culled particle pools.
- **Upgraded interactive UI:** Full mouse + keyboard support on all screens, sleek frosted/glass dark-steel panels, **Level Select (1–10)** overlay accessible from the menu, dynamic weapon dock with Nano Banana icons + live cooldown fills + click & scroll-wheel switching, delayed HP/boss damage trails, compact level-progress rail, phase/checkpoint/key toast banners, and smooth screen fade transitions.
- **Real bugs fixed:**
  - `tests/smoke.js` line 8 hardcoded path → `path.resolve(__dirname, '..')`.
  - `systems/hud.js` line 88 hardcoded `SWAP 1-4` → dynamic `1-<Weapons.count()>`.
  - `entities/player.js` line 29 missing `'G'` entry in fallback `PAL`.
  - `entities/bullets.js` AoE explosion distance uses entity center instead of closest point on AABB (misses wide bosses/edges), and newly spawned bullets/entities must initialize `prevX/prevY` to avoid interpolation streaks from `(0, 0)`.
  - `systems/fx.js` redraws 135 `fillRect` scanlines every frame → cached offscreen pattern, gated behind an opt-in `crtOverlay` setting (default `false` in HD mode).
- **Slightly richer key-free WebAudio:** Warm lowpass filtering, algorithmic delay/reverb send, subtle chord pad layer, micro pitch variance on SFX, layered combat/impact/swap sounds, smooth `setTargetAtTime` volume updates, and an **empty opt-in `EXTERNAL_TRACKS = {}`** drop-in map with a clear `assets/music/README.md` guide.

### Non-Goals
- Do **not** add new core platforming moves (no dash, wall-jump, grapple, or mouse-aim override) or modify existing level layouts, platform coordinates, enemy placements, or boss HP balance.
- Do **not** install `gemini-api` CLI, require `GEMINI_API_KEY`, or download/generate external audio tracks now.
- Do **not** introduce build tools, bundlers, npm runtime dependencies, or require a local HTTP server.

### Anti-Goals (failure even if technically working)
- Blurry upscaled typography or visible white/magenta/checkerboard borders around Nano Banana sprites.
- Broken `file://` execution (no `fetch()` asset reads, no `getImageData()` on tainted canvases, zero console 404/file-not-found errors for empty music slots).
- Sluggish performance from uncached full-screen gradients, oversized multi-MB raw images, or unbounded particle arrays.
- Visual sprite misalignment with collision AABBs (floating feet or misleading hitboxes).
- Breaking `node tests/smoke.js` or shifting existing keyboard menu-index positions checked by tests.

---

## 3. Constraints & Compatibility Contract

- **Zero-build `file://` execution:** `boot.js` remains the single source of HTML structure, CSS, and script load order (synchronous `document.write`), working from both `index.html` and `levels/levelN.html`.
- **Asset root resolution:** `boot.js` detects whether the page lives inside `levels/` (via `location.pathname.includes('/levels/') || here.startsWith('level')`) and exposes `window.__ASSET_ROOT = ROOT`. All relative asset loads use `window.__ASSET_ROOT + 'assets/...'`.
- **Logical coordinate preservation:** `CONFIG.CANVAS` remains `{ width: 480, height: 270 }`. `Render.w` and `Render.h` continue returning `480` and `270`. All level data (`levels/level1.html`…`level10.html`), physics constants, AABBs, camera world bounds, and `localStorage` keys (`steel-runner.settings.v1`, `steel-runner.progress.v1`) remain compatible.
- **Tainted-canvas safety under `file://`:** Never call `getImageData()` / `toDataURL()` at runtime on images drawn from `file://`. Hit-flash silhouette tinting uses offscreen canvases drawn with `drawImage` + `globalCompositeOperation = 'source-atop'` + `fillRect` (no pixel readback). If creating a tinted canvas fails in an environment (e.g., Node smoke test mock), gracefully fall back to a bright translucent overlay or skip tint.
- **Headless Node smoke-test safety:** `systems/assets.js` safely detects missing `Image` / canvas features and returns `null` sprites so procedural HD fallbacks draw without throwing in `node tests/smoke.js`.
- **Offline font stack:** No external CDN fonts. Use crisp system fonts:
  - Display/UI: `'Segoe UI', 'Inter', system-ui, -apple-system, 'Trebuchet MS', sans-serif`
  - Numeric/Key badges: `'JetBrains Mono', 'Cascadia Mono', 'SFMono-Regular', ui-monospace, monospace`
- **Keyboard menu index contract (preserves `tests/smoke.js`):**
  - **Menu items order:** `[CONTINUE L{n} (if progress > 1), START, SETTINGS, LEVEL SELECT]` — pressing Down once from START still selects `SETTINGS`. Pressing `L` or clicking `LEVEL SELECT` opens the level grid modal (Esc closes it).
  - **Settings rows order:** `[0: MUSIC VOL, 1: SFX VOL, 2: SCREEN SHAKE, 3: SHOW FPS, 4: DIFFICULTY, 5: RESET DEFAULTS, 6: CRT OVERLAY, 7: DAMAGE NUMBERS]` — indices `0–5` stay identical to existing smoke tests.
  - **Pause items order:** `[RESUME, RESTART LEVEL, QUIT TO MENU]` — unchanged.
  - **Game Over items order:** `[RETRY FROM CHECKPOINT, QUIT TO MENU]` — unchanged.

---

## 4. Approaches Considered

| Approach | Summary | Trade-offs | Status |
|---|---|---|---|
| **A — HD Renderer over Logical `480×270`** | Keep logical world/physics coordinates intact while rendering at crisp DPR-aware HD (`1280×720` base, up to `1920×1080`) with bespoke Nano Banana art for all 10 worlds, full UI/UX + smoothness polish, and upgraded key-free WebAudio. | Best visual quality, smoothness, and zero regression risk to level geometry or tests. | **Chosen** |
| **B — True `1280×720` Coordinate Rewrite + New Moves** | Rescale all level coords, physics, hitboxes, and add dash/wall-jump/mouse aiming. | High risk of breaking jump reach, boss balance, and smoke tests; requires manual retuning of all 10 levels. | Rejected |
| **C — Shared 5-Biome Asset Pack** | Generate only 5 backdrops/textures and tint them for worlds 6–10. | Smaller/faster, but worlds 6–10 lose distinct visual identity. | Rejected |

---

## 5. Architecture & Detailed Design

### 5.1 HD Rendering & Responsive Layout (`config/game.config.js`, `systems/render.js`, `boot.js`)
- `CONFIG.CANVAS = { width: 480, height: 270 }` (logical viewport).
- `CONFIG.RENDER = { width: 1280, height: 720, maxDpr: 2, maxWidth: 1920, maxHeight: 1080 }`.
- `Render.resize()`:
  - Reserves visible `#weaponbar` height (`offsetHeight + 12`) plus a small vertical margin so the bar never overlaps the canvas.
  - Computes the largest `16:9` CSS display size fitting inside `(window.innerWidth, window.innerHeight - reserve)`.
  - Sets backing buffer `canvas.width = min(maxWidth, round(cssW * min(dpr, maxDpr)))` and `canvas.height = round(canvas.width * 9 / 16)` (minimum `960×540` when browser APIs exist; in headless stubs without CSS dims, defaults cleanly to `1280×720`).
  - Applies `ctx.setTransform(canvas.width / 480, 0, 0, canvas.height / 270, 0, 0)` every frame after resize/clear so drawing code uses logical `480×270` coordinates while **every stroke, text glyph, gradient, and `drawImage` renders at crisp native HD resolution**.
  - Enables `ctx.imageSmoothingEnabled = true` and `ctx.imageSmoothingQuality = 'high'`.
  - Adds clean helper primitives: `Render.roundBox(x, y, w, h, r, opts)` (glass panels, pills, buttons), `Render.glowText(...)`, `Render.line(...)`, `Render.circle(...)`, and `Render.sprite(img, x, y, w, h, opts)`.
- `boot.js` CSS removes `image-rendering: pixelated` from `<canvas>`, adds subtle framed shadow + crisp dark ambient background gradient, and styles `#weaponbar` as a sleek modern dark-steel translucent dock with rounded slots, hover elevation, key-cap badges, weapon icon `<img>` slots, active amber glow, and a live `.wcd` cooldown bar overlay.

### 5.2 Nano Banana Asset Pipeline & `systems/assets.js`
**Generation tool:** Built-in `image-generator` subagent (powered by Nano Banana).  
**Unified style anchor:** *"Stylized 2D HD sci-fi action-platformer game art, crisp dark ink outlines, clean cel-shaded metallic painted finish, vibrant rim lighting, strong figure-ground contrast, no text, no UI, no watermarks, no frame borders."*

**Asset manifest & target processed sizes** (total budget ~4–6 MB):
- **Backdrops (`assets/maps/`, JPEG Q85, `1280×720`):**
  - `bg_menu.jpg` — dramatic night steel citadel vista, luminous moon, drifting clouds, steel sky-bridges.
  - 10 unique world backdrops: `bg_grass.jpg`, `bg_desert.jpg`, `bg_mine.jpg`, `bg_factory.jpg`, `bg_boss.jpg`, `bg_jungle.jpg`, `bg_ice.jpg`, `bg_sky.jpg`, `bg_volcano.jpg`, `bg_core.jpg`. Composed with open lower-mid contrast so foreground platforms and characters pop unmistakably.
- **Ground & Platform Surface Textures (`assets/maps/`, JPEG/PNG, `256×256` seamless tileable):**
  - 10 matching textures: `tile_grass.jpg`, `tile_desert.jpg`, `tile_mine.jpg`, `tile_factory.jpg`, `tile_boss.jpg`, `tile_jungle.jpg`, `tile_ice.jpg`, `tile_sky.jpg`, `tile_volcano.jpg`, `tile_core.jpg`. Rendered using cached `ctx.createPattern` (clipped to each platform rect) plus painted HD bevel top grass/sand/snow/metal rim, edge caps, rivets, overhang lip, and underside drop shadow.
- **Entity Sprites (`assets/sprites/`, transparent PNG, tight-cropped, side view facing RIGHT):**
  - Generated on solid pure-magenta `#FF00FF` (or `#00FF00` for magenta/purple flyers & wraith!) chroma background for clean automated background-removal & edge defringing during asset generation (one-off processing script kept outside runtime or in scratch; only final transparent PNGs live in `assets/sprites/`):
    - `player.png` (max `160px` tall) — armored cyan-helmet runner, golden suit, visor glint, **unarmed open/ready forward hand** (no baked-in weapon, no baked-in scarf). At runtime, `Player.draw()` renders the dynamic physics scarf behind the collar AND overlays the currently equipped `assets/weapons/<key>.png` side-profile weapon right in the hand with recoil kick/swap pop/melee swing rotation.
    - `enemy_walker.png` (`128px`) — red-armored spider/bug patrol mech.
    - `enemy_flyer.png` (`128px`) — violet hovering winged wasp drone (generated on `#00FF00` chroma).
    - `enemy_turret.png` (`128px`) — steel tripod sentry with glowing crimson core & barrel.
    - `enemy_hopper.png` (`128px`) — emerald pneumatic frog-mech (generated on `#FF00FF` chroma — check green tones carefully; pure magenta `#FF00FF` keeps emerald intact!).
    - `enemy_bomber.png` (`160px`) — amber heavy twin-rotor drone with bottom hatch.
    - `enemy_charger.png` (`160px`) — crimson armored bull/ram mech with forward horns.
    - `boss_guardian.png` (`320px`) — heavy tracked war-mech, visor slit, chest reactor, shoulder cannons.
    - `boss_wraith.png` (`320px`) — floating hooded cyber-phantom cloaked in dark violet energy (generated on `#00FF00` chroma).
- **Props (`assets/props/`, transparent PNG, `96px`):**
  - `key.png` — glowing golden sci-fi access key.
  - `heart.png` — glowing ruby crystal med-heart pickup (also reused cleanly as crisp HUD icon alongside vector fallback!).
- **Weapon Sprites / Icons (`assets/weapons/`, transparent PNG, `96px`):**
  - `pistol.png`, `shotgun.png`, `laser.png`, `sword.png`, `grenade.png`, `seeker.png` — generated in **consistent right-facing side-profile orientation** with clean grip/center metadata (`WEAPON_ANCHORS` in `systems/assets.js`) so each file doubles as both the `#weaponbar` icon AND the active held weapon overlaid onto the unarmed `player.png` hand (with procedural fallback bar/blade if unloaded). *(Design call — prevents baked-in blaster conflicting with sword/grenade/seeker swaps.)*

**Runtime Loader (`systems/assets.js`):**
- Preloads only what the current page needs:
  - Hub (`index.html`): `bg_menu.jpg` + `player.png` (plus lazy warm-load of `bg_*` thumbnails when opening Level Select).
  - Level page (`levelN.html`): `bg_<theme>.jpg`, `tile_<theme>.jpg`, `player.png`, `key.png`, `heart.png`, weapon icons, only enemy types present in that level, and the boss sprite if `isBoss`.
- Exposes `Assets.get(key)`, `Assets.pattern(key, ctx)`, `Assets.flash(key)` (cached white-silhouette offscreen canvas using `source-atop`), and `Assets.ready`.
- Zero blocking: the game starts immediately using procedural HD fallbacks and seamlessly cross-fades / swaps in images the moment each `onload` fires.

### 5.3 Seamless Backdrop Parallax & Tile Rendering (`systems/backdrop.js`, `screens/screen.game.js`)
- Each theme draws:
  1. **Nano Banana HD panoramic backdrop** scrolling at `0.08–0.14×` camera X using **mirrored seamless tiling** (`drawImage` alternating normal/horizontally-flipped) so wide levels (`1600–2200px`) never show a hard seam.
  2. **Atmospheric gradient glaze** tying the sky horizon into the theme's palette so platforms & foreground threats stand out cleanly.
  3. **Layered procedural mid-ground depth** (theme-specific clouds, silhouettes, sun shafts, aurora curtains, smoking stacks, crystal clusters, pulsing core pylons, swaying vines, lightning flashes, wind streaks, magma glow).
  4. **Theme ambient motes** rendered smoothly in HD with soft glow circles and varying depth speeds.
- **Playable platforms & ground:** Filled with cached `Assets.pattern('tile_' + theme)`, framed with a rounded/beveled lit top surface cap matching the theme (`grass` lush moss tuft lip, `ice` frosted specular edge, `factory` riveted steel beam, `desert` sandstone ledge, `volcano` warm ember underside glow, etc.), subtle vertical face shading, and soft drop shadows underneath floating platforms.
- **Interactive world landmarks:** Animated checkpoint banner pole with light beam & ring pulse on activation; bobbing golden key with rotating star-sparkles; glowing med-heart with gentle bob + aura; exit portal featuring layered rotating energy rings, glowing floor spill, and crisp crimson seal lock-bars when locked.

### 5.4 Loop, Smoothness ("Butter") & Physics (`main.js`, `systems/camera.js`, `entities/player.js`, `entities/enemies.js`, `entities/boss.js`, `entities/bullets.js`)
- **Fixed-timestep + render interpolation (`main.js`):**
  - Physics still steps at exact `STEP = 1/60`. `MAX_DT` tightened to `0.1` for smoother stall recovery without spiral-of-death.
  - Every movable object (`player`, `enemies`, `boss`, `bullets`, `camera`) tracks `prevX, prevY` updated at the start of each tick (and snapped on spawn, teleport, checkpoint respawn, or boss reset so nothing ever streaks across the screen).
  - `current.draw(alpha)` passes `alpha = acc / STEP` (clamped `0..1`, defaulting to `1` when called directly in tests). Entities render at `lerp(prev, curr, alpha)`.
  - Brief **hitstop** (`Fx.hitstop(dur)`) *(Design call — exact split so feel is punchy and every `tests/smoke.js` assertion stays truthful without headless hacks)*:
    - **Triggers:** `0.028s` on sword kill / grenade blast hit / charger wall-slam; `0.045s` on player hurt; `0.065s` on boss phase shift or boss death.
    - **Simulation freeze vs. state bookkeeping:** While `hitstopT > 0` inside `ScreenGame.update()`, freeze entity motion, velocity integration, AI timers, and projectile travel — while **still** keeping `Fx.update(dt)`, `Camera.update(dt)` (shake/flash), dead-enemy corpse sweep, `player.dead → gameover` transition, and open-door `victory` check running immediately! Also update `boss.phase` synchronously inside `boss.hurt()` (in addition to `Boss.update()`) and remove `hp <= 0` enemies in `Enemies.hurt()` (or keep corpse sweep outside the hitstop gate) so `pump(1..2)` state transitions always reflect damage immediately.
    - **Input preservation:** In `main.js`, only clear gameplay edge keys inside `Input.endFrame()` on non-hitstop ticks (or keep `ScreenGame` from consuming weapon/jump triggers while frozen), while menus/pause/gameover always clear edges every tick.
- **Camera (`systems/camera.js`):**
  - **Directional horizontal lookahead:** smoothly eases target offset `±38px` in facing/run direction (`1 - Math.exp(-3.5 * dt)`) so players always see incoming hazards well ahead.
  - **Vertical deadzone:** ignores small ground hops (`±18px` around baseline) so the view stays calm and steady, smoothly tracking big climbs/falls.
  - **Frame-rate-independent smoothing:** `k = 1 - Math.exp(-9 * dt)` horizontally, `1 - Math.exp(-6.5 * dt)` vertically, clamped to world bounds (boss levels keep subtle margin framing).
  - **Trauma shake:** accumulates `trauma` (`0..1`), decays smoothly, offsets by `maxShake * trauma² * smoothNoise(t)` horizontally, vertically, and tiny optional roll feel — respects `Settings.data.screenShake`.
  - **Subtle zoom punch:** temporary `1.0 → 1.035 → 1.0` ease on boss phase shift/kill.
- **Player feel & physics (`entities/player.js`):**
  - Keep `CONFIG.PLAYER` core values (`speed: 110`, `jumpVel: 245`, `gravity: 620`, `maxJumps: 2`, `coyoteTime: 0.08`, `jumpBuffer: 0.10`) so all level jumps remain verified.
  - **Corner correction:** when rising (`vy < 0`) and hitting the bottom edge of a ceiling/platform with horizontal overlap `<= 4px`, gently nudge the player sideways around the lip instead of killing upward momentum.
  - **Apex hang-time:** while airborne near jump apex (`|vy| < 32`) and holding jump, scale gravity to `0.68×` for slightly floatier mid-air control.
  - **Turn-around juice:** crisp acceleration boost when reversing direction on the ground + small dust kick puff.
  - **Double jump ring:** expanding cyan shockwave ring + feather-light dust puff.
  - **Procedural animation on HD sprite:** smooth walk bob/tilt proportional to `|vx|`, jump stretch, fall tuck, landing squash-stretch around feet, recoil kick on firing, weapon-swap pop, soft sinusoidal invulnerability shimmer (no jarring disappearance!), grounded contact shadow directly beneath feet cast onto the nearest solid surface below.
  - **Physics scarf:** 6-node Verlet/follow ribbon trailing behind the player's collar, reacting smoothly to velocity, jumps, and breeze.
  - **Fallback sprite fix:** add `G: '#345870'` (visor mid-tone) to `PAL` so `'..OVGVEVVO..'` has no undefined color.
- **Enemies (`entities/enemies.js`):**
  - HD sprites with bespoke procedural life: walker scuttling tilt + shadow, flyer wing-bob + thruster glow trail, turret rotating aim glow + laser sight telegraph line before firing, hopper crouch squash + jump stretch + landing dust, bomber gentle sway + rotor blur blades + ground target reticle directly below falling bomb, charger snort sparks + white charge line telegraph + stunned dizzy stars when hitting a wall.
  - Hit-flash uses cached white silhouette (`Assets.flash(...)`).
  - Smooth health micro-bar appears briefly above damaged multi-HP enemies (`hp < maxHp`).
- **Bosses (`entities/boss.js`):**
  - HD sprites for `MECHA GUARDIAN` (rolling tread/glow, pulsing chest reactor, phase-change steam/sparks, cannon charge glow, ground shockwave windup ring) and `VOLT WRAITH` (floating cloak sway, crackling electric arcs, telegraphed dive lock-line, radial burst charge halo).
  - Phase transitions trigger brief hitstop, shockwave ring, subtle camera zoom punch, and a cinematic center-top toast (`PHASE 2`, `OVERDRIVE`).
  - Boss death triggers rapid staggered mini-explosions, white flash, screen shake, and unlocks the portal cleanly.
- **Bullets, Blasts & Hit Feedback (`entities/bullets.js`):**
  - **Bug fix:** `explode(b, world)` computes distance from `(b.x, b.y)` to the **closest point on each target's AABB** (`clamp(b.x, t.x, t.x + t.w)`, `clamp(b.y, t.y, t.y + t.h)`) so wide bosses and edges take reliable AoE damage.
  - Initialize `prevX = x, prevY = y` on every spawned projectile/slash/bomb.
  - Preserve `seek` and `turn` flags in `fire()` and `spawnRaw()`.
  - Add motion tracer ribbons (pistol/laser/seeker), glowing energy sword crescent with multi-layer bloom & trailing sparks, rotating fuse-spark grenades with blast radius flash ring, and homing missile smoke trail + target lock ring.
  - Trigger floating damage numbers (`Fx.dmg(...)`) on enemy and boss hits (respecting `Settings.data.showDmgNums`).

### 5.5 Particles, Lighting & Post FX (`systems/particles.js`, `systems/fx.js`)
- **Particle pool cap:** Hard cap at `280` active particles (recycles oldest non-ring particles when full).
- **Particle kinds:** squares/chips, soft glowing circles (`additive` `'lighter'` blend), expanding shockwave rings, elongated sparks aligned to velocity, and drifting soft smoke puffs. Frustum-culled to camera viewport before drawing.
- **Ambient light pass (world space, light & fast):** Soft radial glow pools around the player visor/weapon flash, active bullets, open portal, key, activated checkpoints, lava glints, crystal blooms, and boss reactor core — additive subtle alpha so HD artwork gets rich atmospheric depth with zero heavy per-pixel shader overhead.
- **Post FX (`systems/fx.js`):**
  - Floating damage numbers (screen/world-anchored, pop scale + fade rise, tinted by damage source).
  - Toast banner queue (level name card, checkpoint saved, key acquired, boss phase shift).
  - Smooth screen fade-in on level entry and quick fade-out transition on door exit (keeping `location.href` navigation snappy — wait: on `location.href` changes triggered immediately inside `screen.game.js` for smoke test assertions like `assert.strictEqual(location.href, 'level2.html')`, keep `location.href` assignment synchronous as before and rely on the crisp fade-in on the arriving page!).
  - Cached offscreen vignette + optional cached scanlines pattern (only drawn when `Settings.data.crtOverlay` is `true`, default `false`).
  - Smooth edge damage pulse (radial red gradient corners, stronger when low HP) + brief white flash.

### 5.6 UI, Menus, Mouse Interaction & HUD (`systems/ui.js`, `systems/input.js`, `screens/*.js`, `systems/hud.js`)
- **Input (`systems/input.js`):**
  - Keep every existing keyboard method/alias untouched.
  - Add pointer tracking normalized to logical `480×270` canvas space (`Input.pointer = { x, y, moved, down, clicked }`), mouse wheel edge (`Input.wheel`), cleared each `endFrame()`.
  - Add `Input.consumeClick()` or hit-region helper in `systems/ui.js` (`UI.button(rect, label, opts)`) so Menu, Level Select, Settings, Pause, and Game Over all support crisp hover highlights + direct click activation alongside keyboard arrows/Enter/Esc.
- **Main Menu (`screens/screen.menu.js`):**
  - Full HD `bg_menu.jpg` with gentle breathing drift & rising glowing embers + distant silhouette character perched on a steel ledge.
  - Bold metallic/amber `STEEL RUNNER` lockup with subtle luminous accent line and compact `v0.9.0` pill.
  - Sleek translucent dark-steel card containing `[CONTINUE L{n}?, START, SETTINGS, LEVEL SELECT]` (keyboard index contract preserved!).
  - **Level Select modal/view** (triggered via clicking `LEVEL SELECT` or pressing `L` / selecting it with Enter): clean 5×2 card grid of all 10 worlds driven by a single `LevelLoader.CATALOG` array added to `levels/level.loader.js` *(Design call — single source of truth on `index.html`, since `levels/levelN.html` aren't executed on the hub page)*. Each card shows level number, name, theme color accent, mini backdrop thumbnail (when loaded), boss crown/skull badge on L5 & L10, and a `REACHED` badge for levels `<= LevelLoader.progress()`. All 10 levels remain freely playable from the grid; launching from Level Select appends `?from=select` so `ScreenGame.enter()` does **not** jump `CONTINUE` (`steel-runner.progress.v1`) ahead just from previewing a later stage *(Design call — normal door progression and boss victory still advance `CONTINUE` as usual)*. Clicking or pressing Enter launches `levels/levelN.html?from=select`; Esc closes back to menu.
- **Settings (`screens/screen.settings.js`):**
  - Dimmed live animated menu backdrop + frosted sleek card.
  - Rows `0–5` preserved in exact order (`MUSIC VOL`, `SFX VOL`, `SCREEN SHAKE`, `SHOW FPS`, `DIFFICULTY`, `RESET DEFAULTS`), plus rows `6–7` (`CRT OVERLAY`, `DAMAGE NUMBERS`).
  - Interactive visual segmented bars / draggable click sliders for volumes, crisp pill toggles for ON/OFF, segmented choice tabs for difficulty, and instant soft audio feedback chime when changing Music/SFX vol.
- **Pause & Game Over (`screens/screen.pause.js`, `screens/screen.gameover.js`):**
  - Live frozen game frame behind a rich radial dark vignette + sleek centered frosted card, preserving item order for keyboard compatibility, adding subtle stat strip (Level, HP, Deaths, Progress %) and clickable buttons.
- **In-Game HUD (`systems/hud.js`):**
  - **Top-left:** Glass pill holding crisp ruby **heart icons** + smooth **HP bar with delayed white/gold damage-trail**, subtle level label (`L1 · FIRST STEPS`), animated **KEY pill** (when level has a key: muted outline until grabbed, glowing gold checkmark once held), and **air-jump wing pips** showing remaining double jump!
  - **Top-center (boss levels):** Cinematic framed boss bar with boss title, color-coded phase gradient, delayed damage trail, vertical phase notch markers, and subtle danger pulse during Phase 3.
  - **Top-right:** Compact **Level Progress Rail** (track bar showing `player.x / exit.x`, checkpoint flag ticks, key diamond pip, portal icon pip) + sleek FPS pill when `Settings.data.showFps` is on.
  - **Bottom canvas edge:** Compact translucent controls hint pill dynamically reading `Weapons.count()` (`1-6` instead of `1-4`, plus scroll-wheel mention & subtle icon spacing).
  - **DOM `#weaponbar` dock (below canvas):** Upgraded glass-steel dock featuring real Nano Banana weapon icons (`assets/weapons/<key>.png` with color-bar fallback), active amber glow & lift, live **cooldown sweep bar** per active slot, clickable slots (`click` calls `player.switchWeapon(i)` directly!), and safe `Render.resize()` sync.

### 5.7 Key-Free Upgraded Audio (`systems/sound.js`) & Drop-In Music Hook
- Zero API keys, zero external fetches, zero console warnings.
- **Audio graph upgrade:**
  - `sfx` and `music` route into a gentle **master warmth lowpass filter** (`~11 kHz` to tame harsh aliasing) + **DynamicsCompressor** glue stage.
  - **Atmospheric feedback delay / slapback reverb send** (subtle wet level configured per theme — cavernous `mine` & `ice`, shimmering `sky`, crisp dry punch for `factory`/`volcano`/`boss`).
- **Richer synthesis:**
  - Optional soft **chord pad layer** per song (sustained triangle/sine fifths with slow attack/release) giving tracks warmth underneath bass, lead, and arp.
  - Gentle lowpass filter on `sawtooth`/`square` leads & arps so music sounds smoother and less fatiguing on headphones.
  - **Micro pitch randomization (`±4%`)** on repeated gunfire/impact/enemy-hit SFX, layered crisp weapon-swap click, soft landing thud, low-HP heartbeat subtle cue, and richer boss phase roar & explosion sweeps.
  - Smooth **live volume ramping** (`gain.setTargetAtTime(target, now, 0.03)`) so adjusting Settings updates volume smoothly while playing.
- **Future user music drop-in (`EXTERNAL_TRACKS`):**
  - Export `EXTERNAL_TRACKS = {}` (empty by default so no `<audio>` request ever fires for missing files).
  - When a user later populates e.g. `grass: 'assets/music/grass.mp3'`, `Sound.startMusic('grass')` smoothly plays `<audio loop>` (resolved via `window.__ASSET_ROOT`) with live volume sync and automatic fallback to WebAudio if playback fails/errors!
  - Create `assets/music/README.md` documenting exact suggested filenames for all 10 themes, BPM/mood cues, ready-to-paste prompts for their music model, and the 1-line edit to enable each track.

### 5.8 Testing & Verification Updates (`tests/smoke.js`)
- Fix line 8: `const DIR = path.resolve(__dirname, '..');`.
- Enhance canvas mock slightly only for new harmless canvas methods (`setTransform`, `roundRect`, `createPattern`, `quadraticCurveTo`, `ellipse`, `createRadialGradient`, `createLinearGradient`, `globalCompositeOperation`, `imageSmoothingQuality`, `shadowBlur`, `shadowColor`, `lineCap`, `lineJoin`, `beginPath`, `moveTo`, `lineTo`, `closePath`, `fill`, `stroke`, `clip`, `rect`, `arc`, `setLineDash`) so every HD draw call exercises cleanly under Node.
- Add targeted assertions verifying:
  - `Render.w === 480 && Render.h === 270` logical contract.
  - `Assets.get(...)` gracefully returns `null` in Node without crashing.
  - Wide-boss AABB blast test (grenade exploding just outside center radius but right beside `MECHA GUARDIAN`'s edge still damages it!).
  - Interpolation (`prevX/prevY` initialized on spawn/respawn so no jumps from `0`).
  - Dynamic weapon HUD hint contains `1-6`.
  - New settings rows (`CRT OVERLAY`, `DAMAGE NUMBERS`) toggle & persist cleanly without shifting rows `0–5`.
  - `Sound.EXTERNAL_TRACKS` exists and is empty (no missing-file requests).
- Visual verification in a real browser (using the browser subagent or local server preview after implementation) to verify HD rendering, sprite transparency/alignment, parallax tiling, UI click interactions, `#weaponbar` fit, and smooth gameplay across multiple worlds including a boss arena.

---

## 6. What's Left to the Builder
- Exact chroma-key color selection and edge-defringing thresholds during Nano Banana sprite post-processing (inspect visually to guarantee zero halo fringe).
- Exact per-theme lighting tint RGBs, fog opacity, bevel highlight colors, and parallax speed multipliers.
- Exact synth filter cutoffs, delay times, wet levels, and pad volume mixes in `systems/sound.js`.
- Exact CSS spacing, shadow blur radii, and responsive breakpoints for `#weaponbar`.
- Exact particle counts/velocities/lifetimes per effect inside the `280` cap.
- Exact wording of `assets/music/README.md` prompts.

---

## 7. File Map
- **New assets:** `assets/maps/bg_*.jpg` (11), `assets/maps/tile_*.jpg` (10), `assets/sprites/*.png` (9), `assets/props/*.png` (2), `assets/weapons/*.png` (6), `assets/music/README.md`.
- **New modules:** `systems/assets.js`, `systems/ui.js`.
- **Updated modules:** `boot.js`, `main.js`, `config/game.config.js`, `config/settings.js`, `levels/level.loader.js` (adds `CATALOG` metadata only; `THEMES`, progression logic, and `solo()` untouched), `systems/render.js`, `systems/input.js`, `systems/camera.js`, `systems/backdrop.js`, `systems/particles.js`, `systems/fx.js`, `systems/hud.js`, `systems/sound.js`, `entities/player.js`, `entities/enemies.js`, `entities/boss.js`, `entities/bullets.js`, `screens/screen.menu.js`, `screens/screen.settings.js`, `screens/screen.pause.js`, `screens/screen.gameover.js`, `screens/screen.game.js`, `tests/smoke.js`, `README.md`.
- **Unchanged level data:** `levels/level1.html`…`levels/level10.html` (zero layout/balance regressions!).
