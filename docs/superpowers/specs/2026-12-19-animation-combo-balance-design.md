# STEEL RUNNER — Animation, Combo & Balanced Difficulty Design

**Date:** 2026-12-19  
**Branch:** `feat/hd-overhaul`  
**Selected Direction:** Option 1 — Balanced progressive difficulty curve + procedural kinesthetic player combo/weapon animations + expressive enemy movement & fair combat logic.

## 1. Weapon Balance (preserving all existing smoke-test guarantees)
| Weapon | Old (dmg / rate / DPS) | New (dmg / rate / DPS) | Role |
|---|---|---|---|
| `pistol` | `1 / 0.22s / 4.5` | `1 / 0.22s / 4.5` | Baseline unlimited-range sidearm |
| `shotgun` | `5×1 / 0.55s / 9.1` | `5×1 / 0.58s / 8.6` (spread `0.20`) | Close burst |
| `laser` | `5 / 0.60s / 8.3` | `3 / 0.68s / 4.4` (pierce `99`) | Piercing line-clearer (stops melting bosses in 5s) |
| `sword` | `2 / 0.34s / 5.9` | **3-Hit Combo:** `2 (0.26s)` → `2 (0.26s)` → `4 (0.42s)` (~`8.5 DPS`) | High-reward melee + lunge + deflects small hostile orbs |
| `grenade` | `2 / 0.90s / 2.2` | `4 / 0.85s / 4.7` (AoE `44px`) | Lobbed AoE & boss chunker |
| `seeker` | `1 / 0.50s / 2.0` | `2 / 0.62s / 3.2` (homing) | Safe anti-air / hovering boss tracker |

## 2. Difficulty Presets & Progressive Level Scaling (`L1 → L10`)
- `CONFIG.DIFFICULTY`:
  - `easy`: `{ damage: 0.5, playerHealth: 8, enemySpeed: 0.88, bossCooldown: 1.25 }`
  - `normal`: `{ damage: 1.0, playerHealth: 6, enemySpeed: 1.00, bossCooldown: 1.00 }`
  - `hard`: `{ damage: 1.25, playerHealth: 5, enemySpeed: 1.12, bossCooldown: 0.86 }` *(no more 2-shot unfair `damage: 1.5, hp: 4` spikes; harder pacing instead)*
- `LevelLoader.scaleFor(levelIndex)`:
  - `L1–L2`: `hpScale: 1.0`, `speedScale: 1.0`, `fireRateScale: 1.10`
  - `L3–L5`: `hpScale: 1.0`, `speedScale: 1.05`, `fireRateScale: 1.00`
  - `L6–L8`: `hpScale: 1.25`, `speedScale: 1.12`, `fireRateScale: 0.94`
  - `L9–L10`: `hpScale: 1.40`, `speedScale: 1.18`, `fireRateScale: 0.88`

## 3. Player Combo & Weapon Choreography
- **3-Hit Sword Combo** (`comboStep` 1/2/3, chain window `0.62s`):
  - Hit 1: downward slash arc (`reach: 34, dmg: 2`), small lunge (`+55 px/s`).
  - Hit 2: upward reverse cross-slash (`reach: 36, dmg: 2`), lunge (`+70 px/s`).
  - Hit 3: heavy gold-cyan double crescent finisher (`reach: 44, dmg: 4, ttl: 0.18s`), burst lunge (`+105 px/s`), afterimage trail, ring, `hitstop(0.036)`, strong knockback.
  - Sword swings **deflect/destroy** small hostile orbs (`!b.bomb && b.h < 10`) inside the arc with a crisp spark & ring!
- **Per-weapon animation & juice:** `pistol` (wrist snap + ejecting brass casing), `shotgun` (heavy shoulder kick + wide smoke blast), `laser` (braced lean-back + cyan recoil ring), `grenade` (overhead throw wind-up), `seeker` (shoulder brace + thruster backblast).
- **Movement feel:** 360° air-jump somersault spin, ghost afterimage trails (air-jump / finisher / fast fall), turn-flip squash, stride-timed footstep dust.

## 4. Enemy Movement, Animation & Fairness
- **Knockback + hitstun (`staggerT`)** on non-fatal hits for ground enemies (`walker`, `hopper`, `charger` outside dash).
- **Charger:** pawing back-step + snort sparks during `tell`, dash afterimages, dizzy wobble during `stun`, **ZERO contact damage while `stun`ned**.
- **Turret:** **line-of-sight solid check** before firing (never shoots through walls), barrel aim tilt + recoil kick + rotating charge ring.
- **Walker:** rhythmic stomp bounce, turn-flip squash, alert micro-hop when player enters close range.
- **Flyer:** figure-8 hover weave, banking tilt, translucent wing-flutter arcs.
- **Hopper:** anticipation coil shake in `crouch`, velocity-aligned tilt in `leap`, landing squash.
- **Bomber:** acceleration banking tilt, pulsing bomb hatch, **projected ground target reticle** under falling hostile bombs.
- **Bosses:** respect `DIFFICULTY[diff].bossCooldown`, brief readable recovery windows after slams/dives.
