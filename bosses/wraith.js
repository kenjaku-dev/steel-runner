/* =============================================================
 * bosses/wraith.js — kind 2: VOLT WRAITH (Level 10, 80 HP)
 * Fair, mutually exclusive 3-phase storm phantom:
 *   Phase 1 (80..53 HP): Storm Weaver — hovers with 3 orbiting
 *     volt pylons, tightens pylons during "charge" telegraph,
 *     then fires rotating 8-way electric bolt radial.
 *   Phase 2 (52..27 HP): Volt Striker — cleanly alternates
 *     telegraphed 10-way radials ("charge") and telegraphed
 *     Dive Crashes ("tell" locked trajectory + ground reticle ->
 *     "dive" with afterimages -> twin cyan waves -> "recover"
 *     short-circuit punish window). NEVER fires radials mid-dive.
 *   Phase 3 (26..1 HP, OVERDRIVE): 12-way crimson/cyan radials
 *     & faster overdrive dives with fair grounded punish window.
 * ============================================================= */
BOSS_DEFS.push({
  kind: 2,
  name: 'VOLT WRAITH',
  short: 'WRAITH',
  w: 40,
  h: 44,
  hp: 80,
  dmg: 2,
  notches: [52, 26],
  hoverBase: 76,
  initialState: 'hover',
  victoryLine: 'THE CORE COLLAPSES — STEEL RUNNER CONQUERED',

  phaseFor(hp) {
    return hp <= 26 ? 3 : (hp <= 52 ? 2 : 1);
  },

  init(b) {
    b.shootTimer = 1.05;
    b.diveTimer = 2.0;
    b.chargeDur = 0.44;
    b.diveTx = b.x;
    b.dvx = 0;
    b.dvy = 0;
    b.trail = [];
    b.p2Next = 'dive'; // clean alternating rhythm in P2/P3
  },

  onPhaseShift(b) {
    b.state = 'hover';
    b.stateT = 0;
    b.trail = [];
    if (b.phase === 2) {
      b.diveTimer = 0.85;
      b.shootTimer = 1.45;
      b.p2Next = 'dive';
    } else if (b.phase === 3) {
      b.diveTimer = 0.95;
      b.shootTimer = 0.80;
      b.p2Next = 'charge';
    }
  },

  tacticalLabel(b) {
    if (b.state === 'recover') return 'VULNERABLE';
    if (b.state === 'charge' || b.state === 'tell') return 'CHARGING';
    return '';
  },

  fireRadial(b, n, rage) {
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    const sp = rage ? 112 : 102;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + b.t * 0.72;
      const col = rage && i % 2 === 1 ? CONFIG.COLORS.danger : '#8ff0f6';
      BossKit.spawnBolt(cx, cy, a, sp, col);
    }
    Particles.ring(cx, cy, 4, 34, 0.25, rage ? CONFIG.COLORS.danger : '#8ff0f6', 1.8);
    Sound.play('laser');
  },

  update(dt, world, b) {
    const p = world.player;
    const cd = BossKit.cdMult();
    const rage = b.hp <= 26;
    const charged = b.hp <= 52;
    b.phase = this.phaseFor(b.hp);

    const pcx = p.x + p.w / 2;
    const bcx = b.x + b.w / 2;
    if (b.state !== 'dive' && b.state !== 'tell') {
      b.dir = pcx < bcx ? -1 : 1;
    }

    // Fade dive ghost trail
    if (b.trail) {
      for (let i = b.trail.length - 1; i >= 0; i--) {
        b.trail[i].life -= dt;
        if (b.trail[i].life <= 0) b.trail.splice(i, 1);
      }
    }

    const hoverY = b.hoverBase + Math.sin(b.t * 2.2) * 11;

    if (b.state === 'hover') {
      const speed = rage ? 82 : charged ? 60 : 44;
      b.y += (hoverY - b.y) * (1 - Math.exp(-3.4 * dt));
      BossKit.smartMoveX(b, p, world, speed, 82, 175, dt);

      b.shootTimer -= dt;
      if (charged) b.diveTimer -= dt;

      // Mutually exclusive attack selection — NEVER overlaps dive and radial!
      if (charged && b.diveTimer <= 0 && (b.p2Next === 'dive' || b.shootTimer > 0.25)) {
        b.state = 'tell';
        b.stateT = rage ? 0.42 : 0.48;
        b.chargeDur = b.stateT;
        b.dir = pcx < bcx ? -1 : 1;
        // Lock realistic diagonal crash point near player
        const dx = Math.max(-135, Math.min(135, pcx - bcx));
        b.diveTx = Math.max(24, Math.min(world.w - 24, bcx + dx));
        b.p2Next = 'charge';
        Sound.play('tell');
      } else if (b.shootTimer <= 0) {
        b.state = 'charge';
        b.stateT = rage ? 0.38 : 0.44;
        b.chargeDur = b.stateT;
        b.p2Next = 'dive';
        Sound.play('tell');
      }
    } else if (b.state === 'charge') {
      // Hover smoothly while orbiting pylons pull inward before releasing radial burst
      b.y += (hoverY - b.y) * (1 - Math.exp(-4.0 * dt));
      b.stateT -= dt;
      if (b.stateT <= 0) {
        this.fireRadial(b, rage ? 12 : charged ? 10 : 8, rage);
        b.state = 'recover';
        b.stateT = rage ? 0.28 : 0.34;
        b.shootTimer = (rage ? 1.55 : charged ? 1.95 : 2.35) * cd;
      }
    } else if (b.state === 'tell') {
      // Pause & lock diagonal dive vector (zero radial shots during tell!)
      b.stateT -= dt;
      if (b.stateT <= 0) {
        b.state = 'dive';
        const dx = b.diveTx - bcx;
        const dy = Math.max(40, BossKit.GROUND_Y - b.y);
        const dropTime = Math.max(0.32, Math.min(0.62, dy / (rage ? 295 : 260)));
        b.dvx = Math.max(-210, Math.min(210, dx / dropTime));
        b.dvy = dy / dropTime;
        Sound.play('dive');
      }
    } else if (b.state === 'dive') {
      // Record afterimages
      if (!b.trail) b.trail = [];
      if (Math.floor(b.t * 45) % 2 === 0 && b.trail.length < 6) {
        b.trail.push({ x: b.x, y: b.y, dir: b.dir, life: 0.18, life0: 0.18 });
      }
      b.x = Math.max(12, Math.min(b.x + b.dvx * dt, world.w - b.w - 12));
      b.y += b.dvy * dt;
      if (b.y + b.h >= BossKit.FLOOR_Y) {
        b.y = BossKit.GROUND_Y;
        const wCol = rage ? CONFIG.COLORS.danger : '#8ff0f6';
        const wSp = rage ? 160 : 146;
        BossKit.spawnWave(b, -1, wCol, wSp);
        BossKit.spawnWave(b, 1, wCol, wSp);
        Sound.play('slam');
        Camera.shake(4.2, 0.34);
        Particles.ring(b.x + b.w / 2, BossKit.FLOOR_Y - 1, 6, 60, 0.36, wCol, 2.5);
        Particles.burst(b.x + b.w / 2, BossKit.FLOOR_Y - 2, 12, wCol, { speed: 115, life: 0.4 });
        b.state = 'recover';
        b.stateT = rage ? 0.48 : 0.54; // clear grounded punish window
        b.diveTimer = (rage ? 1.85 : 2.35) * cd;
        b.shootTimer = Math.max(b.shootTimer, 0.75); // breathe before next radial
      }
    } else if (b.state === 'recover') {
      b.stateT -= dt;
      if (b.stateT <= 0) b.state = 'hover';
    } else {
      b.state = 'hover';
    }

    // Overdrive voltage sparks
    if (rage) {
      b.sparkT = (b.sparkT ?? 0) - dt;
      if (b.sparkT <= 0) {
        b.sparkT = 0.11;
        Particles.glow(b.x + Math.random() * b.w, b.y + Math.random() * b.h,
          (Math.random() - 0.5) * 48, (Math.random() - 0.5) * 48, 0.22,
          Math.random() < 0.4 ? CONFIG.COLORS.danger : '#8ff0f6', 2.1, 0);
      }
    }
  },

  draw(ctx, b, x, y) {
    const cx = x + b.w / 2;
    const eye = b.phase === 3 ? CONFIG.COLORS.danger : b.phase === 2 ? '#ffd23f' : '#8ff0f6';
    const bob = b.state === 'dive' || b.state === 'recover' ? 0 : Math.sin(b.t * 3.2) * 2.2;
    const cy = y + b.h / 2 + bob;
    const pulse = Math.sin(b.t * 5.2) * 0.5 + 0.5;

    BossKit.drawGroundShadow(ctx, cx, y + b.h, 24);
    BossKit.drawFloorLight(ctx, cx, eye, 46, 0.20);

    // Dive afterimage ghost trail
    const img = typeof Assets !== 'undefined' ? Assets.get('boss_wraith') : null;
    if (img && b.trail && b.trail.length > 0) {
      for (const tr of b.trail) {
        const a = Math.max(0, tr.life / tr.life0) * 0.36;
        Render.sprite(img, tr.x + b.w / 2, tr.y + b.h / 2, 38, 55.8, {
          flipX: tr.dir < 0, anchorX: 0.5, anchorY: 0.5,
          rotate: tr.dir * 0.18, alpha: a,
        });
      }
    }

    // Electric aura halo
    BossKit.drawPhaseAura(ctx, cx, cy, eye, 36 + pulse * 6, 0.25 + 0.14 * pulse);

    // Charge telegraph ring
    if (b.state === 'charge') {
      BossKit.drawTelegraphRing(ctx, cx, cy, b.stateT / (b.chargeDur || 0.44), eye, 14, 42);
    }

    // Locked diagonal dive trajectory & floor crash reticle during tell
    if (b.state === 'tell') {
      const tx = b.diveTx ?? (cx + b.dir * 60);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = eye;
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(cx, y + b.h - 4);
      ctx.lineTo(tx, BossKit.FLOOR_Y);
      ctx.stroke();
      ctx.setLineDash([]);
      // Floor crash reticle
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(tx, BossKit.FLOOR_Y - 0.5, 16 + pulse * 5, 3.6, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 3 Orbiting Volt Pylons + live connecting lightning arcs
    const chargePull = b.state === 'charge'
      ? 1 - 0.48 * (1 - Math.max(0, b.stateT / (b.chargeDur || 0.44)))
      : 1;
    const orbitR = (b.state === 'recover' ? 18 : 27) * chargePull;
    const orbitSp = b.state === 'charge' ? 5.6 : (b.phase === 3 ? 3.8 : 2.6);
    const pts = [];
    for (let i = 0; i < 3; i++) {
      const a = b.t * orbitSp + (i * Math.PI * 2) / 3;
      pts.push({
        x: cx + Math.cos(a) * orbitR,
        y: cy + Math.sin(a) * (orbitR * 0.62),
      });
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // Connecting voltage filament between pylons
    ctx.strokeStyle = eye;
    ctx.globalAlpha = b.state === 'charge' ? 0.68 : 0.30;
    ctx.lineWidth = b.state === 'charge' ? 1.3 : 0.9;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const p0 = pts[i], p1 = pts[(i + 1) % 3];
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo((p0.x + p1.x) / 2 + Math.sin(b.t * 36 + i) * 2.5, (p0.y + p1.y) / 2);
      ctx.lineTo(p1.x, p1.y);
    }
    ctx.stroke();
    // Pylon crystal shards
    for (const pt of pts) {
      ctx.fillStyle = eye;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y - 3.2);
      ctx.lineTo(pt.x + 2.3, pt.y);
      ctx.lineTo(pt.x, pt.y + 3.2);
      ctx.lineTo(pt.x - 2.3, pt.y);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.95;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Main Nano Banana Wraith sprite
    const imgFlash = (b.hitFlash > 0 && typeof Assets !== 'undefined') ? Assets.flash('boss_wraith') : null;
    if (img) {
      const tellFlash = b.state === 'tell' && Math.floor(b.t * 16) % 2 === 0;
      Render.sprite(tellFlash ? (Assets.flash('boss_wraith') || img) : (imgFlash || img),
        cx, cy, 38, 55.8, {
          flipX: b.dir < 0,
          anchorX: 0.5,
          anchorY: 0.5,
          rotate: b.state === 'dive' ? b.dir * 0.18 : Math.sin(b.t * 2.5) * 0.04,
        });
    } else {
      ctx.fillStyle = b.hitFlash > 0 ? '#ffffff' : '#171024';
      ctx.fillRect(x + 6, y + bob, b.w - 12, b.h);
      ctx.fillStyle = eye;
      ctx.fillRect(x + 14, y + 12 + bob, 3, 3);
      ctx.fillRect(x + 23, y + 12 + bob, 3, 3);
    }

    // Short-circuit vulnerability sparks during recover
    if (b.state === 'recover') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = '#ffd23f';
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx - 11, cy - 8);
      ctx.lineTo(cx - 2, cy + Math.sin(b.t * 42) * 5);
      ctx.lineTo(cx + 11, cy - 4);
      ctx.stroke();
      ctx.restore();
    }
  },
});
