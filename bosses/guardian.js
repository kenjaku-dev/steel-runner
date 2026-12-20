/* =============================================================
 * bosses/guardian.js — kind 1: MECHA GUARDIAN (Level 5, 45 HP)
 * Fair, clearly telegraphed 3-phase siege mech:
 *   Phase 1 (45..31 HP): Grounded walker — Seismic Slam (windup
 *     ring -> twin ground waves -> punish window) & aimed 2-orb
 *     plasma salvo (charge laser preview -> fire).
 *   Phase 2 (30..16 HP): Jet-Hover Striker — lifts smoothly with
 *     animated thrusters, maintains spacing, telegraphs 4-orb
 *     plasma fan ("charge") before firing.
 *   Phase 3 (15..1 HP, OVERDRIVE): Alternates 5-orb crimson
 *     spread ("charge") and telegraphed aerial Drop-Slam
 *     ("slamPrep" warning shaft -> "slamDrop" to ground -> twin
 *     overdrive waves -> grounded overheat punish window).
 * ============================================================= */
BOSS_DEFS.push({
  kind: 1,
  name: 'MECHA GUARDIAN',
  short: 'GUARDIAN',
  w: 48,
  h: 44,
  hp: 45,
  dmg: 2,
  notches: [30, 15],
  hoverBase: 118,
  initialState: 'walk',
  victoryLine: 'THE GATE IS OPEN — THE JUNGLE AWAITS',

  phaseFor(hp) {
    return hp <= 15 ? 3 : (hp <= 30 ? 2 : 1);
  },

  init(b) {
    b.slamTimer = 0.95;
    b.shootTimer = 2.0;
    b.chargeDur = 0.42;
    b.aimAng = Math.PI;
    b.aimCount = 4;
    b.aimStep = 0.20;
    b.p3Cycle = 0; // alternates 0: spread, 1: drop-slam
  },

  onPhaseShift(b) {
    b.state = b.phase === 1 ? 'walk' : 'hover';
    b.stateT = 0;
    if (b.phase === 2) {
      b.shootTimer = 0.72;
      b.slamTimer = 2.4;
    } else if (b.phase === 3) {
      b.shootTimer = 0.65;
      b.slamTimer = 1.15;
      b.p3Cycle = 1; // lead Overdrive quickly with drop-slam or spread cleanly
    }
  },

  tacticalLabel(b) {
    if (b.state === 'recover') return 'VULNERABLE';
    if (b.state === 'charge' || b.state === 'windup' || b.state === 'slamPrep') return 'CHARGING';
    return '';
  },

  update(dt, world, b) {
    const p = world.player;
    const cd = BossKit.cdMult();
    b.phase = this.phaseFor(b.hp);
    const pcx = p.x + p.w / 2;
    const pcy = p.y + p.h / 2;
    const bcx = b.x + b.w / 2;
    const bcy = b.y + b.h / 2;
    if (b.state !== 'slamDrop' && b.state !== 'charge') {
      b.dir = pcx < bcx ? -1 : 1;
    }

    if (b.phase === 1) {
      b.y = BossKit.GROUND_Y;
      b.x = Math.max(12, Math.min(b.x, world.w - b.w - 12));

      if (b.state === 'walk') {
        BossKit.smartMoveX(b, p, world, 34, 72, 138, dt);
        b.slamTimer -= dt;
        b.shootTimer -= dt;
        if (b.slamTimer <= 0) {
          b.state = 'windup';
          b.stateT = 0.50;
          b.chargeDur = 0.50;
          Sound.play('tell');
        } else if (b.shootTimer <= 0) {
          b.state = 'charge';
          b.stateT = 0.44;
          b.chargeDur = 0.44;
          b.aimAng = Math.atan2(pcy - (b.y + 18), pcx - bcx);
          b.aimCount = 2;
          b.aimStep = 0.16;
          Sound.play('tell');
        }
      } else if (b.state === 'windup') {
        b.stateT -= dt;
        if (b.stateT <= 0) {
          BossKit.spawnWave(b, -1, CONFIG.COLORS.danger, 128);
          BossKit.spawnWave(b, 1, CONFIG.COLORS.danger, 128);
          Sound.play('slam');
          Camera.shake(3.4, 0.28);
          Particles.ring(bcx, BossKit.FLOOR_Y - 1, 6, 52, 0.36, CONFIG.COLORS.danger, 2.3);
          Particles.burst(bcx, BossKit.FLOOR_Y - 2, 10, '#ff9f45', { speed: 90, life: 0.38 });
          b.state = 'recover';
          b.stateT = 0.48;
          b.slamTimer = 2.6 * cd;
        }
      } else if (b.state === 'charge') {
        b.stateT -= dt;
        if (b.stateT <= 0) {
          const ox = bcx + b.dir * 14, oy = b.y + 18;
          for (let i = 0; i < b.aimCount; i++) {
            const a = b.aimAng + (i - (b.aimCount - 1) / 2) * b.aimStep;
            BossKit.spawnPlasma(ox, oy, a, 124, '#ff9f45');
          }
          Bullets.flash(ox, oy, '#ff9f45');
          Sound.play('shotgun');
          b.state = 'recover';
          b.stateT = 0.36;
          b.shootTimer = 2.5 * cd;
        }
      } else if (b.state === 'recover') {
        b.stateT -= dt;
        if (b.stateT <= 0) b.state = 'walk';
      } else {
        b.state = 'walk';
      }
    } else {
      // Phase 2 & Phase 3 (Aerial Jet-Hover + Overdrive Drop-Slam)
      const rage = b.phase === 3;
      const hoverY = b.hoverBase + Math.sin(b.t * 2.2) * 9;

      if (b.state === 'walk') b.state = 'hover';

      if (b.state === 'hover') {
        b.y += (hoverY - b.y) * (1 - Math.exp(-3.8 * dt));
        BossKit.smartMoveX(b, p, world, rage ? 62 : 42, 86, 158, dt);

        if (rage) {
          b.slamTimer -= dt;
          b.shootTimer -= dt;
          if (b.p3Cycle === 1 && b.slamTimer <= 0) {
            b.state = 'slamPrep';
            b.stateT = 0.46;
            b.chargeDur = 0.46;
            b.p3Cycle = 0;
            Sound.play('tell');
          } else if (b.shootTimer <= 0) {
            b.state = 'charge';
            b.stateT = 0.36;
            b.chargeDur = 0.36;
            b.aimAng = Math.atan2(pcy - bcy, pcx - bcx);
            b.aimCount = 5;
            b.aimStep = 0.22;
            b.p3Cycle = 1;
            Sound.play('tell');
          }
        } else {
          b.shootTimer -= dt;
          if (b.shootTimer <= 0) {
            b.state = 'charge';
            b.stateT = 0.42;
            b.chargeDur = 0.42;
            b.aimAng = Math.atan2(pcy - bcy, pcx - bcx);
            b.aimCount = 4;
            b.aimStep = 0.20;
            Sound.play('tell');
          }
        }
      } else if (b.state === 'charge') {
        // Hold steady altitude while locking aim fan
        b.y += (hoverY - b.y) * (1 - Math.exp(-4.5 * dt));
        b.stateT -= dt;
        if (b.stateT <= 0) {
          const ox = bcx + b.dir * 12, oy = bcy - 2;
          const col = rage ? CONFIG.COLORS.danger : '#ff9f45';
          const sp = rage ? 124 : 114;
          for (let i = 0; i < b.aimCount; i++) {
            const a = b.aimAng + (i - (b.aimCount - 1) / 2) * b.aimStep;
            BossKit.spawnPlasma(ox, oy, a, sp, col);
          }
          Bullets.flash(ox, oy, col);
          Sound.play('shotgun');
          Camera.shake(2.0, 0.14);
          b.state = 'recover';
          b.stateT = rage ? 0.32 : 0.38;
          b.shootTimer = (rage ? 1.35 : 1.95) * cd;
        }
      } else if (b.state === 'slamPrep') {
        // Climb slightly and lock X directly over warning zone before plummeting
        b.y += ((b.hoverBase - 14) - b.y) * (1 - Math.exp(-5 * dt));
        b.stateT -= dt;
        if (b.stateT <= 0) {
          b.state = 'slamDrop';
          Sound.play('dive');
        }
      } else if (b.state === 'slamDrop') {
        b.y += 330 * dt;
        if (b.y >= BossKit.GROUND_Y) {
          b.y = BossKit.GROUND_Y;
          BossKit.spawnWave(b, -1, CONFIG.COLORS.danger, 145);
          BossKit.spawnWave(b, 1, CONFIG.COLORS.danger, 145);
          Sound.play('slam');
          Camera.shake(4.4, 0.36);
          Particles.ring(bcx, BossKit.FLOOR_Y - 1, 6, 62, 0.38, CONFIG.COLORS.danger, 2.6);
          Particles.burst(bcx, BossKit.FLOOR_Y - 2, 14, '#ff9f45', {
            colors: ['#ff5d6c', '#ff9f45', '#ffd23f'], speed: 120, life: 0.45,
          });
          b.state = 'recover';
          b.stateT = 0.56; // generous grounded overheat punish window
          b.slamTimer = 2.6 * cd;
        }
      } else if (b.state === 'recover') {
        b.stateT -= dt;
        // Vent overheat steam while grounded in recover
        if (b.y >= BossKit.GROUND_Y - 4) {
          b.ventT = (b.ventT ?? 0) - dt;
          if (b.ventT <= 0) {
            b.ventT = 0.09;
            Particles.smoke(bcx + (Math.random() - 0.5) * 20, b.y + 6,
              (Math.random() - 0.5) * 24, -28, 0.42, 'rgba(220,226,245,0.65)', 3.6, -18);
          }
        }
        if (b.stateT <= 0) b.state = 'hover';
      }
    }

    // Hover jet exhaust particles when airborne
    if (b.y < BossKit.GROUND_Y - 6 && b.state !== 'slamDrop') {
      b.jetT = (b.jetT ?? 0) - dt;
      if (b.jetT <= 0) {
        b.jetT = 0.055;
        const jCol = b.phase === 3 ? '#ff5d6c' : '#4fd6e0';
        Particles.glow(b.x + 12, b.y + b.h + 1, (Math.random() - 0.5) * 16, 68, 0.16, jCol, 2.0, 0);
        Particles.glow(b.x + b.w - 12, b.y + b.h + 1, (Math.random() - 0.5) * 16, 68, 0.16, jCol, 2.0, 0);
      }
    }

    // Overdrive damage smoke & sparks
    if (b.hp <= 15) {
      b.smokeT = (b.smokeT ?? 0) - dt;
      if (b.smokeT <= 0) {
        b.smokeT = 0.15;
        Particles.smoke(b.x + 8 + Math.random() * (b.w - 16), b.y + 6,
          (Math.random() - 0.5) * 12, -24, 0.68, '#5f667a', 4.2, -16);
      }
    }
  },

  draw(ctx, b, x, y) {
    const cx = x + b.w / 2;
    const cy = y + b.h / 2;
    const core = b.phase === 1 ? CONFIG.COLORS.secondary
      : b.phase === 2 ? '#ff9f45' : CONFIG.COLORS.danger;
    const pulse = Math.sin(b.t * 5.5) * 0.5 + 0.5;
    const airborne = y < BossKit.GROUND_Y - 4;

    BossKit.drawGroundShadow(ctx, cx, y + b.h, 29);
    BossKit.drawFloorLight(ctx, cx, core, airborne ? 52 : 42, airborne ? 0.16 : 0.24);

    // Phase 3 drop-slam warning shaft + floor reticle
    if (b.state === 'slamPrep' || b.state === 'slamDrop') {
      BossKit.drawWarningShaft(ctx, cx, y + b.h, b.w + 10, CONFIG.COLORS.danger, pulse);
    }

    // Grounded slam windup ring
    if (b.state === 'windup') {
      BossKit.drawTelegraphRing(ctx, cx, y + b.h - 4, b.stateT / (b.chargeDur || 0.5), CONFIG.COLORS.danger, 14, 46);
    }

    // Cannon aiming fan preview during charge
    if (b.state === 'charge') {
      const ratio = 1 - Math.max(0, b.stateT / (b.chargeDur || 0.42));
      const ox = cx + b.dir * 12;
      const oy = b.phase === 1 ? y + 18 : cy - 2;
      BossKit.drawAimFan(ctx, ox, oy, b.aimAng, b.aimCount, b.aimStep, 76 + ratio * 38, core, 0.22 + ratio * 0.42);
    }

    // Pulsing reactor halo behind body
    BossKit.drawPhaseAura(ctx, cx, cy, core, 36 + pulse * 6, 0.24 + 0.1 * pulse);

    // Animated twin hover thruster cones underneath boots when airborne
    if (airborne && b.state !== 'slamDrop') {
      const flameH = 11 + Math.sin(b.t * 48) * 3.5;
      const outer = b.phase === 3 ? '#ff5d6c' : '#4fd6e0';
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const ox of [-12, 12]) {
        ctx.fillStyle = outer;
        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        ctx.moveTo(cx + ox - 4.2, y + b.h - 2);
        ctx.lineTo(cx + ox, y + b.h + flameH);
        ctx.lineTo(cx + ox + 4.2, y + b.h - 2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 0.92;
        ctx.beginPath();
        ctx.moveTo(cx + ox - 2, y + b.h - 2);
        ctx.lineTo(cx + ox, y + b.h + flameH * 0.58);
        ctx.lineTo(cx + ox + 2, y + b.h - 2);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Main Nano Banana chassis sprite
    const img = typeof Assets !== 'undefined' ? Assets.get('boss_guardian') : null;
    const imgFlash = (b.hitFlash > 0 && typeof Assets !== 'undefined') ? Assets.flash('boss_guardian') : null;
    if (img) {
      const hoverBob = airborne ? Math.sin(b.t * 4) * 1.4 : 0;
      const tele = (b.state === 'windup' || b.state === 'slamPrep') && Math.floor(b.t * 16) % 2 === 0;
      const crouchY = b.state === 'recover' && !airborne ? 2.0 : 0;
      Render.sprite(tele ? (Assets.flash('boss_guardian') || img) : (imgFlash || img),
        cx, y + b.h + hoverBob + crouchY, 58, 48.4 - crouchY * 0.6, {
          flipX: b.dir < 0,
          anchorX: 0.5,
          anchorY: 1,
        });
    } else {
      const flash = b.hitFlash > 0;
      ctx.fillStyle = flash ? '#ffffff' : '#232332'; ctx.fillRect(x, y + b.h - 10, b.w, 10);
      ctx.fillStyle = flash ? '#ffffff' : '#3f3f54'; ctx.fillRect(x + 2, y + 4, b.w - 4, b.h - 14);
      ctx.fillStyle = core; ctx.fillRect(x + 10, y + 10, b.w - 20, 8);
      ctx.fillRect(cx - 4, y + 24, 8, 8);
    }

    // Live cannon charge muzzle orb overlay
    if (b.state === 'charge') {
      const ratio = 1 - Math.max(0, b.stateT / (b.chargeDur || 0.42));
      const ox = cx + b.dir * 14;
      const oy = b.phase === 1 ? y + 18 : cy - 2;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = core;
      ctx.globalAlpha = 0.5 + ratio * 0.45;
      ctx.beginPath();
      ctx.arc(ox, oy, 3 + ratio * 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.95;
      ctx.beginPath();
      ctx.arc(ox, oy, 1.6 + ratio * 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Overdrive / Recover visual cues (damage arcs + vulnerable indicator)
    if (b.phase === 3 || b.state === 'recover') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = b.state === 'recover' ? '#ffd23f' : '#ff5d6c';
      ctx.globalAlpha = 0.45 + 0.35 * Math.abs(Math.sin(b.t * 16));
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy - 6);
      ctx.lineTo(cx - 4, cy - 1 + Math.sin(b.t * 32) * 3);
      ctx.lineTo(cx + 6, cy - 5);
      ctx.stroke();
      ctx.restore();
    }
  },
});
