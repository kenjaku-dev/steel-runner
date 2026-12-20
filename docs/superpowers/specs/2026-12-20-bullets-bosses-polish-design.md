# Steel Runner — Projectiles, Modular Boss Overhaul & Game Design Polish

**Date:** 2026-12-20  
**Scope:** Option 1 — Bespoke HD projectiles & impacts, modular `bosses/` architecture with fair telegraphed multi-phase AI and animated HD overlays, and overall game presentation polish.

---

## 1. Bespoke HD Projectile System (`entities/bullets.js`)

Every projectile carries a `style` tag (derived automatically from `def.key` in `fire()` / `fireAimed()` or passed explicitly via `spawnRaw()`):

| Style | Owner | Visual Silhouette | Impact FX |
| :--- | :--- | :--- | :--- |
| `pistol` | Player | Tapered gold plasma needle, warm amber motion ribbon, bright spear tip | Golden spark + micro ring |
| `pellet` | Player (Shotgun) | Blazing ember buckshot droplet, fiery streak tail | Hot orange scatter sparks |
| `laser` | Player | Long cyan rail-beam ribbon (`≤38px`), twin electric filaments, white razor core | Cyan pierce ring + sparks |
| `seeker` | Player | Oriented micro-missile (warhead, swept fins, flickering thruster flame), smoke trail, animated rotating lock-on brackets on `lockTarget` | Violet plasma pop ring |
| `grenade` / `bomb` | Player / Bomber | Spinning ordnance with live fuse sparks & glowing ground impact reticle for hostile bombs | Multi-layer blast + smoke |
| `turret` | Enemy Turret | Armored crimson tracer bolt with bright warning ring + cross flare | Red sparks |
| `wave` | Boss Shockwave | Ground-hugging surging crescent wave crest (`y = 246`), energy crown, kicking ground sparks | Ground impact flash |
| `plasma` | Guardian Spread | Pulsing energy orb with spinning outer halo, directional wake, white core (sword-deflectable) | Amber/crimson plasma burst |
| `bolt` | Wraith Radial | Jagged electric spear bolt with dual voltage arcs & star core (sword-deflectable) | Electric cyan spark flash |

---

## 2. Modular Boss Architecture (`bosses/` + `entities/boss.js`)

Mirrors the existing `weapons/` pattern for zero-build `file://` compatibility:

```
bosses/
├── defs.js       # BOSS_DEFS bag + shared BossKit helpers (waves, spacing, telegraphs, FX)
├── guardian.js   # kind 1 — MECHA GUARDIAN (L5, 45 HP, notches [30, 15])
└── wraith.js     # kind 2 — VOLT WRAITH (L10, 80 HP, notches [52, 26])
entities/
└── boss.js       # Thin Boss engine & registry (lifecycle, hurt(), phase shifts, death reset)
```

`boot.js` loads `bosses/defs.js`, `bosses/guardian.js`, `bosses/wraith.js` immediately before `entities/boss.js`.

### Fairness & Difficulty Rules
- **Telegraph before EVERY attack:** No instant untelegraphed spreads, radials, or mid-air shockwaves.
- **Mutually exclusive attack states:** A boss only executes one attack sequence at a time (e.g., Wraith never fires radial bursts mid-dive; Guardian never fires instant shockwaves while hovering).
- **Smart arena spacing:** Bosses maintain readable engagement distance instead of sitting directly on top of the player's hitbox.
- **Clear punish windows (`recover`):** After major attacks (slam, dive crash, overdrive drop), bosses pause briefly with visual vulnerability cues (`VULNERABLE` HUD badge + steam/sparks) and softened contact pressure.
- **Preserved engine & smoke-test contracts:**
  - `MECHA GUARDIAN`: `hp = 45`, `notches = [30, 15]`, synchronous phase transition in `hurt()`, never drops `hurt()` damage.
  - `VOLT WRAITH`: `hp = 80`, `notches = [52, 26]`, synchronous phase transition in `hurt()`, enters `state === 'dive'` in Phase 2.

---

## 3. Boss Visual HD Chassis Upgrades (Procedural Overlays)
- **Mecha Guardian:** Dual animated hover thruster flames when airborne, glowing shoulder cannon charge + translucent aiming fan during `charge`, vertical drop shaft + ground reticle during Phase 3 `slamPrep`/`slamDrop`, overheat steam & damage sparks in Overdrive.
- **Volt Wraith:** 3 orbiting volt pylons linked by crackling energy arcs (tightening during `charge`, shifting crimson in Overdrive), locked diagonal dive lane + ground crash reticle during `tell`, afterimage ghost trail during `dive`, short-circuit sparks during `recover`.

---

## 4. Overall Game Design Quality Polish
- **Boss Arena Mood (`screens/screen.game.js`):** Phase-reactive ambient vignette/tint, non-blocking boss intro letterbox accent, floor light projection beneath bosses, and multi-burst defeat explosion cascade.
- **Platform & Combat Readability (`screens/screen.game.js`, `systems/hud.js`, `boot.js`):** Crisp platform underside bevels, weapon-colored active glow on `#weaponbar`, boss HUD state indicator (`CHARGING` / `VULNERABLE`), and subtle peripheral danger pulse at `1 HP`.
