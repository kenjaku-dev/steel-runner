/* =============================================================
 * entities/boss.js — TWO HD bosses (kind 1/2):
 *   kind 1 — MECHA GUARDIAN (level 5,  hp 45, notches 30/15)
 *   kind 2 — VOLT WRAITH    (level 10, hp 80, notches 52/26)
 * Updates boss.phase synchronously inside hurt() so hitstop and
 * immediate checks always observe accurate phase state.
 * ============================================================= */
const Boss = (() => {
  const GROUND_Y = 246 - 44;

  function phaseFor(b) {
    if (b.kind === 2) return b.hp <= 26 ? 3 : (b.hp <= 52 ? 2 : 1);
    return b.hp <= 15 ? 3 : (b.hp <= 30 ? 2 : 1);
  }

  function announcePhase(b) {
    const label = b.phase === 3 ? 'OVERDRIVE' : 'PHASE 2';
    const col = b.phase === 3 ? CONFIG.COLORS.danger : CONFIG.COLORS.warning;
    if (typeof Fx !== 'undefined') {
      Fx.toast(b.name + ' — ' + label, b.phase === 3 ? 'MAXIMUM THREAT' : 'ATTACK PATTERN SHIFT', col, 1.5);
      Fx.hitstop(0.065);
      Fx.flash(0.22);
    }
    Camera.shake(3.8, 0.35);
    Camera.punchZoom(0.036);
    Particles.ring(b.x + b.w / 2, b.y + b.h / 2, 8, 52, 0.45, col, 2.5);
    Particles.burst(b.x + b.w / 2, b.y + b.h / 2, 16, col, { speed: 120 });
    Sound.play('phaseShift');
  }

  function create(spawn, kind = 1) {
    const two = kind === 2;
    return {
      type: 'boss', id: -1, kind,
      x: spawn.x, y: spawn.y,
      prevX: spawn.x, prevY: spawn.y,
      w: two ? 40 : 48, h: 44,
      vx: 0, vy: 0,
      hp: two ? 80 : 45, maxHp: two ? 80 : 45, hpTrail: two ? 80 : 45, dmg: 2,
      phase: 1, lastPhase: 1, state: two ? 'hover' : 'walk', stateT: 0,
      dir: -1, t: 0, hitFlash: 0,
      slamTimer: 1.2, shootTimer: two ? 1.6 : 1.0, diveTimer: 2.0,
      hoverBase: two ? 72 : 125,
      name: two ? 'VOLT WRAITH' : 'MECHA GUARDIAN',
      short: two ? 'WRAITH' : 'GUARDIAN',
      notches: two ? [52, 26] : [30, 15],
      victoryLine: two
        ? 'THE CORE COLLAPSES — STEEL RUNNER CONQUERED'
        : 'THE GATE IS OPEN — THE JUNGLE AWAITS',
      spawnX: spawn.x, spawnY: spawn.y,
      lastDeaths: 0,

      hurt(dmg) {
        if (this.hp <= 0) return;
        this.hp = Math.max(0, this.hp - dmg);
        this.hitFlash = 0.12;
        Sound.play('bossHit');

        if (this.hp <= 0) {
          Particles.burst(this.x + this.w / 2, this.y + this.h / 2, 28,
            CONFIG.COLORS.primary,
            { colors: [CONFIG.COLORS.primary, CONFIG.COLORS.danger, '#ffffff'], speed: 155, life: 0.85 });
          Particles.ring(this.x + this.w / 2, this.y + this.h / 2, 6, 72, 0.5, '#ffd23f', 3);
          Sound.play('bossDie');
          Camera.shake(5, 0.55);
          Camera.punchZoom(0.048);
          Fx.flash(0.45);
          Fx.hitstop(0.075);
          Fx.toast(this.short + ' DEFEATED', 'EXIT PORTAL UNLOCKED', CONFIG.COLORS.success, 2.0);
          return;
        }

        const nextPhase = phaseFor(this);
        if (nextPhase !== this.phase) {
          this.phase = nextPhase;
          this.lastPhase = nextPhase;
          this.state = this.kind === 2 ? 'hover' : 'walk';
          this.shootTimer = this.kind === 2 ? 1.0 : 0.8;
          this.diveTimer = 1.2;
          announcePhase(this);
        }
      },
    };
  }

  function wave(b, dir, color, speed = 125) {
    Bullets.spawnRaw({
      x: b.x + b.w / 2 - 7, y: 234,
      vx: dir * speed, w: 14, h: 12, dmg: 2,
      hostile: true, range: 430, color: color ?? CONFIG.COLORS.danger,
    });
  }

  function spread(b, p) {
    const rage = b.phase === 3;
    const n = rage ? 5 : 4;
    const step = rage ? 0.24 : 0.20;
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    const base = Math.atan2(p.y + p.h / 2 - cy, p.x + p.w / 2 - cx);
    for (let i = 0; i < n; i++) {
      const a = base + (i - (n - 1) / 2) * step;
      Bullets.spawnRaw({
        x: cx, y: cy,
        vx: Math.cos(a) * 115, vy: Math.sin(a) * 115,
        w: 4, h: 4, dmg: 1, hostile: true, range: 400,
        color: rage ? CONFIG.COLORS.danger : '#ff9f45',
      });
    }
  }

  function radial(b, n) {
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + b.t * 0.7;
      Bullets.spawnRaw({
        x: cx, y: cy,
        vx: Math.cos(a) * 105, vy: Math.sin(a) * 105,
        w: 4, h: 4, dmg: 1, hostile: true, range: 420,
        color: '#8ff0f6',
      });
    }
    Sound.play('laser');
  }

  function update(dt, world) {
    const b = world.boss;
    if (!b || b.hp <= 0) return;
    const p = world.player;
    b.prevX = b.x;
    b.prevY = b.y;
    b.t += dt;
    b.hitFlash = Math.max(0, b.hitFlash - dt);

    if (b.hpTrail > b.hp) b.hpTrail = Math.max(b.hp, b.hpTrail - dt * 18);
    else b.hpTrail = b.hp;

    // Player died -> full fair reset
    if (p.deaths !== b.lastDeaths) {
      b.lastDeaths = p.deaths;
      b.hp = b.maxHp;
      b.hpTrail = b.maxHp;
      b.phase = 1;
      b.lastPhase = 1;
      b.state = b.kind === 2 ? 'hover' : 'walk';
      b.stateT = 0;
      b.x = b.spawnX;
      b.y = b.spawnY;
      b.prevX = b.spawnX;
      b.prevY = b.spawnY;
      b.slamTimer = 1.2;
      b.shootTimer = b.kind === 2 ? 1.6 : 1.0;
      b.diveTimer = 2.0;
    }

    if (b.kind === 2) updateWraith(dt, world, b);
    else updateGuardian(dt, world, b);

    if (Physics.overlap(b, p)) p.hurt(b.dmg, b.dir);
  }

  function updateGuardian(dt, world, b) {
    const p = world.player;
    const cdMult = CONFIG.DIFFICULTY[Settings.data.difficulty]?.bossCooldown ?? 1.0;
    b.phase = phaseFor(b);
    b.dir = (p.x + p.w / 2) < (b.x + b.w / 2) ? -1 : 1;

    if (b.phase === 1) {
      b.y = GROUND_Y;
      b.x = Math.max(10, Math.min(b.x, world.w - b.w - 10));
      if (b.state === 'walk') {
        b.x += b.dir * 26 * dt;
        b.slamTimer -= dt;
        if (b.slamTimer <= 0) { b.state = 'windup'; b.stateT = 0.55; }
      } else if (b.state === 'recover') {
        b.stateT -= dt;
        if (b.stateT <= 0) b.state = 'walk';
      } else {
        b.stateT -= dt;
        if (b.stateT <= 0) {
          wave(b, -1);
          wave(b, 1);
          Sound.play('slam');
          Camera.shake(3.4, 0.28);
          Particles.ring(b.x + b.w / 2, 245, 6, 48, 0.35, CONFIG.COLORS.danger, 2.2);
          b.state = 'recover';
          b.stateT = 0.36; // brief readable punish window
          b.slamTimer = 2.8 * cdMult;
        }
      }
    } else {
      const rage = b.phase === 3;
      b.y += (b.hoverBase + Math.sin(b.t * 2) * 10 - b.y) * (1 - Math.exp(-3 * dt));
      b.x = Math.max(10, Math.min(b.x + b.dir * (rage ? 55 : 30) * dt, world.w - b.w - 10));

      b.shootTimer -= dt;
      if (b.shootTimer <= 0) {
        b.shootTimer = (rage ? 1.5 : 2.2) * cdMult;
        spread(b, p);
      }
      if (rage) {
        b.slamTimer -= dt;
        if (b.slamTimer <= 0) {
          b.slamTimer = 3.0 * cdMult;
          wave(b, -1);
          wave(b, 1);
          Sound.play('slam');
          Camera.shake(3.4, 0.28);
        }
      }
    }

    if (b.hp <= 15) {
      b.smokeT = (b.smokeT ?? 0) - dt;
      if (b.smokeT <= 0) {
        b.smokeT = 0.16;
        Particles.smoke(b.x + 8 + Math.random() * (b.w - 16), b.y + 6,
          (Math.random() - 0.5) * 10, -22, 0.72, '#62687c', 4, -14);
      }
    }
  }

  function updateWraith(dt, world, b) {
    const p = world.player;
    const cdMult = CONFIG.DIFFICULTY[Settings.data.difficulty]?.bossCooldown ?? 1.0;
    const rage = b.hp <= 26, charged = b.hp <= 52;
    b.phase = phaseFor(b);
    b.dir = (p.x + p.w / 2) < (b.x + b.w / 2) ? -1 : 1;

    if (b.state === 'recover') {
      b.stateT -= dt;
      if (b.stateT <= 0) b.state = 'hover';
    } else if (b.state !== 'dive') {
      const speed = rage ? 85 : charged ? 60 : 42;
      b.y += (b.hoverBase + Math.sin(b.t * 2.2) * 12 - b.y) * (1 - Math.exp(-3 * dt));
      b.x = Math.max(10, Math.min(b.x + b.dir * speed * dt, world.w - b.w - 10));
    }

    b.shootTimer -= dt;
    if (b.shootTimer <= 0 && b.state !== 'recover') {
      b.shootTimer = (rage ? 1.5 : charged ? 2.0 : 2.6) * cdMult;
      radial(b, rage ? 12 : charged ? 10 : 8);
    }

    if (charged) {
      b.diveTimer -= dt;
      if (b.state === 'hover' && b.diveTimer <= 0) {
        b.state = 'tell';
        b.stateT = 0.45;
        Sound.play('tell');
      } else if (b.state === 'tell') {
        b.stateT -= dt;
        if (b.stateT <= 0) {
          b.state = 'dive';
          const dx = (p.x + p.w / 2) - (b.x + b.w / 2);
          b.dvx = (Math.sign(dx) || 1) * 150;
          b.dvy = 260;
          Sound.play('dive');
        }
      } else if (b.state === 'dive') {
        b.x = Math.max(10, Math.min(b.x + b.dvx * dt, world.w - b.w - 10));
        b.y += b.dvy * dt;
        if (b.y + b.h >= 246) {
          b.y = GROUND_Y;
          wave(b, -1, '#8ff0f6', 150);
          wave(b, 1, '#8ff0f6', 150);
          Sound.play('slam');
          Camera.shake(4.2, 0.34);
          Particles.ring(b.x + b.w / 2, 245, 6, 56, 0.36, '#8ff0f6', 2.4);
          b.state = 'recover';
          b.stateT = 0.45; // clear punish pause after dive crash
          b.diveTimer = (rage ? 1.6 : 2.4) * cdMult;
        }
      }
    }

    if (rage) {
      b.sparkT = (b.sparkT ?? 0) - dt;
      if (b.sparkT <= 0) {
        b.sparkT = 0.12;
        Particles.glow(b.x + Math.random() * b.w, b.y + Math.random() * b.h,
          (Math.random() - 0.5) * 44, (Math.random() - 0.5) * 44, 0.24, '#8ff0f6', 2.2, 0);
      }
    }
  }

  function draw(ctx, b, alpha = 1) {
    if (!b || b.hp <= 0) return;
    const x = b.prevX + (b.x - b.prevX) * alpha;
    const y = b.prevY + (b.y - b.prevY) * alpha;
    if (b.kind === 2) drawWraith(ctx, b, x, y);
    else drawGuardian(ctx, b, x, y);
  }

  function drawGuardian(ctx, b, x, y) {
    const core = b.phase === 1 ? CONFIG.COLORS.secondary
      : b.phase === 2 ? '#ff9f45' : CONFIG.COLORS.danger;
    const pulse = Math.sin(b.t * 5) * 0.5 + 0.5;

    // Ground shadow
    if (246 - (y + b.h) < 160) {
      const s = Math.max(0.45, 1 - (246 - (y + b.h)) / 180);
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,' + (0.38 * s).toFixed(3) + ')';
      ctx.beginPath();
      ctx.ellipse(x + b.w / 2, 246.5, 28 * s, 4 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Windup slam anticipation ring
    if (b.state === 'windup') {
      const r = 18 + (b.stateT / 0.55) * 26;
      Render.circle(x + b.w / 2, y + b.h - 4, r, {
        border: 'rgba(255,93,108,0.65)', borderW: 1.6,
      });
    }

    // Pulsing reactor halo behind body
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x + b.w / 2, y + b.h / 2, 4, x + b.w / 2, y + b.h / 2, 34 + pulse * 6);
    g.addColorStop(0, core);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.24 + 0.1 * pulse;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x + b.w / 2, y + b.h / 2, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const img = typeof Assets !== 'undefined' ? Assets.get('boss_guardian') : null;
    const imgFlash = (b.hitFlash > 0 && typeof Assets !== 'undefined') ? Assets.flash('boss_guardian') : null;
    if (img) {
      const hoverBob = b.phase >= 2 ? Math.sin(b.t * 4) * 1.4 : 0;
      const tele = b.state === 'windup' && Math.floor(b.t * 16) % 2 === 0;
      Render.sprite(tele ? (Assets.flash('boss_guardian') || img) : (imgFlash || img),
        x + b.w / 2, y + b.h + hoverBob, 58, 48.4, {
          flipX: b.dir < 0,
          anchorX: 0.5,
          anchorY: 1,
        });
      return;
    }

    // Procedural fallback
    const flash = b.hitFlash > 0;
    const steel = flash ? '#ffffff' : '#3f3f54';
    const dark = flash ? '#ffffff' : '#232332';
    ctx.fillStyle = dark; ctx.fillRect(x, y + b.h - 10, b.w, 10);
    ctx.fillStyle = steel; ctx.fillRect(x + 2, y + 4, b.w - 4, b.h - 14);
    ctx.fillStyle = core; ctx.fillRect(x + 10, y + 10, b.w - 20, 8);
    ctx.fillRect(x + b.w / 2 - 4, y + 24, 8, 8);
  }

  function drawWraith(ctx, b, x, y) {
    const eye = b.phase === 3 ? CONFIG.COLORS.danger : b.phase === 2 ? '#ffd23f' : '#8ff0f6';
    const bob = b.state === 'dive' ? 0 : Math.sin(b.t * 3.2) * 2.2;
    const pulse = Math.sin(b.t * 5) * 0.5 + 0.5;

    // Electric aura halo
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x + b.w / 2, y + b.h / 2 + bob, 4, x + b.w / 2, y + b.h / 2 + bob, 34 + pulse * 6);
    g.addColorStop(0, eye);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.25 + 0.14 * pulse;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x + b.w / 2, y + b.h / 2 + bob, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Dive telegraph line
    if (b.state === 'tell') {
      Render.line(x + b.w / 2, y + b.h, x + b.w / 2 + b.dir * 60, 246, {
        color: 'rgba(143,240,246,0.6)', w: 1.5, dash: [4, 4],
      });
    }

    const img = typeof Assets !== 'undefined' ? Assets.get('boss_wraith') : null;
    const imgFlash = (b.hitFlash > 0 && typeof Assets !== 'undefined') ? Assets.flash('boss_wraith') : null;
    if (img) {
      const tellFlash = b.state === 'tell' && Math.floor(b.t * 16) % 2 === 0;
      Render.sprite(tellFlash ? (Assets.flash('boss_wraith') || img) : (imgFlash || img),
        x + b.w / 2, y + b.h / 2 + bob, 38, 55.8, {
          flipX: b.dir < 0,
          anchorX: 0.5,
          anchorY: 0.5,
          rotate: b.state === 'dive' ? b.dir * 0.16 : Math.sin(b.t * 2.5) * 0.04,
        });
      return;
    }

    const dark = b.hitFlash > 0 ? '#ffffff' : '#171024';
    ctx.fillStyle = dark; ctx.fillRect(x + 6, y + bob, b.w - 12, b.h);
    ctx.fillStyle = eye; ctx.fillRect(x + 14, y + 12 + bob, 3, 3); ctx.fillRect(x + 23, y + 12 + bob, 3, 3);
  }

  return { create, update, draw };
})();
window.Boss = Boss;
