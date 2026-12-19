/* =============================================================
 * entities/enemies.js — walker / flyer / turret / hopper /
 * bomber / charger with HD Nano Banana sprites, procedural life,
 * readable telegraphs, micro HP bars, white-silhouette hit flash,
 * prevX/prevY interpolation, and immediate defeat removal.
 * ============================================================= */
const Enemies = (() => {
  const list = [];
  let nextId = 1;
  const GRAVITY = CONFIG.PLAYER.gravity;

  const TYPES = {
    walker: {
      w: 12, h: 10, hp: 2, speed: 26, dmg: 1, patrol: 70,
      color: CONFIG.COLORS.danger, dark: '#7a1f28',
      drawW: 16.5, drawH: 14.7, footAnchored: true,
    },
    flyer: {
      w: 12, h: 10, hp: 2, speed: 40, dmg: 1, patrol: 80,
      amp: 12, freq: 2.2,
      color: '#b35df0', dark: '#4a2166',
      drawW: 18.0, drawH: 14.6, footAnchored: false,
    },
    turret: {
      w: 12, h: 12, hp: 4, dmg: 1,
      range: 130, fireRate: 2.0, initialCooldown: 0.8,
      bullet: { dmg: 1, speed: 85, w: 3, h: 3, color: CONFIG.COLORS.danger, pierce: 0, range: 320 },
      color: '#9aa0b5', dark: '#4a4e60', core: '#ff5d6c',
      drawW: 17.5, drawH: 15.2, footAnchored: true,
    },
    hopper: {
      w: 12, h: 10, hp: 2, dmg: 1,
      crouch: 0.35, leapVx: 100, leapVy: 240,
      initialCooldown: 1.0, recover: 1.5, aggro: 190,
      color: '#5ce085', dark: '#1f6b38',
      drawW: 17.0, drawH: 13.3, footAnchored: true,
    },
    bomber: {
      w: 14, h: 10, hp: 2, dmg: 1, speed: 34, patrol: 80,
      amp: 6, freq: 2.0, dropRange: 120, dropRate: 2.4, initialCooldown: 0.8,
      bomb: { dmg: 1, speed: 40, grav: 260, w: 5, h: 5, color: '#ffd23f', range: 400 },
      color: '#ff9f45', dark: '#8a4a12',
      drawW: 24.0, drawH: 11.0, footAnchored: false,
    },
    charger: {
      w: 16, h: 12, hp: 3, dmg: 1, speed: 16, patrol: 60,
      sight: 130, tell: 0.45, dash: 175, stun: 0.8,
      color: '#e05a5a', dark: '#6b1f28',
      drawW: 25.0, drawH: 14.8, footAnchored: true,
    },
  };

  function make(typeName, x, y) {
    const T = TYPES[typeName];
    return {
      id: nextId++,
      type: typeName,
      x, y,
      prevX: x, prevY: y,
      w: T.w, h: T.h,
      vx: 0, vy: 0,
      hp: T.hp, maxHp: T.hp, dmg: T.dmg,
      dir: -1, t: 0,
      hitFlash: 0, grounded: false,
      x0: x, baseY: y,
      amp: T.amp ?? 0, freq: T.freq ?? 0,
      cooldown: T.initialCooldown ?? 0,
      state: 'idle', stateT: 0,
      bombs: 0,
      targetX: x, targetY: y,
    };
  }

  function spawnAll(defs) {
    list.length = 0;
    for (const d of defs) list.push(make(d.type, d.x, d.y));
    return list;
  }

  function solidAt(x, y, solids) {
    for (const s of solids) {
      if (x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h) return true;
    }
    return false;
  }

  function hurt(e, dmg) {
    if (!e || e.hp <= 0) return;
    e.hp -= dmg;
    e.hitFlash = 0.12;
    if (e.hp <= 0) {
      const T = TYPES[e.type];
      Particles.burst(e.x + e.w / 2, e.y + e.h / 2, 10, T.color, {
        colors: [T.color, CONFIG.COLORS.primary, '#ffffff'],
        speed: 105,
      });
      Particles.ring(e.x + e.w / 2, e.y + e.h / 2, 3, 18, 0.24, T.color, 1.5);
      Sound.play('enemyDie');
      const idx = list.indexOf(e);
      if (idx >= 0) list.splice(idx, 1);
    }
  }

  function update(dt, world) {
    const p = world.player;
    for (const e of [...list]) {
      if (e.hp <= 0) continue;
      e.prevX = e.x;
      e.prevY = e.y;
      const T = TYPES[e.type];
      e.t += dt;
      e.hitFlash = Math.max(0, e.hitFlash - dt);

      if (e.type === 'walker') {
        e.vx = e.dir * T.speed;
        e.vy = Math.min(e.vy + GRAVITY * dt, CONFIG.PLAYER.maxFall);
        Physics.moveAndCollide(e, world.solids, dt);
        if (e.vx === 0) e.dir *= -1;
        else if (e.grounded) {
          const probeX = e.dir > 0 ? e.x + e.w + 1 : e.x - 2;
          if (!solidAt(probeX, e.y + e.h + 2, world.solids)) e.dir *= -1;
        }
        if (e.x < e.x0 - T.patrol) e.dir = 1;
        if (e.x > e.x0 + T.patrol) e.dir = -1;
      } else if (e.type === 'flyer') {
        e.x += e.dir * T.speed * dt;
        e.y = e.baseY + Math.sin(e.t * e.freq) * e.amp;
        if (e.x < e.x0 - T.patrol) e.dir = 1;
        if (e.x > e.x0 + T.patrol) e.dir = -1;
      } else if (e.type === 'turret') {
        e.cooldown -= dt;
        const dx = (p.x + p.w / 2) - (e.x + e.w / 2);
        const dy = (p.y + p.h / 2) - (e.y + e.h / 2);
        e.dir = dx < 0 ? -1 : 1;
        e.targetX = p.x + p.w / 2;
        e.targetY = p.y + p.h / 2;
        if (Math.hypot(dx, dy) < T.range && e.cooldown <= 0) {
          e.cooldown = T.fireRate;
          Bullets.fireAimed(T.bullet, e.x + e.w / 2, e.y + 3, e.targetX, e.targetY);
        }
      } else if (e.type === 'hopper') {
        e.vy = Math.min(e.vy + GRAVITY * dt, CONFIG.PLAYER.maxFall);
        const wasG = e.grounded;
        if (e.state === 'leap') {
          Physics.moveAndCollide(e, world.solids, dt);
          if (e.grounded && e.vy >= 0) {
            e.state = 'idle'; e.cooldown = T.recover; e.vx = 0;
            if (!wasG) Particles.puff(e.x + e.w / 2, e.y + e.h);
          }
        } else if (e.state === 'crouch') {
          e.stateT -= dt;
          e.vx = 0;
          Physics.moveAndCollide(e, world.solids, dt);
          if (e.stateT <= 0) {
            const dx = (p.x + p.w / 2) - (e.x + e.w / 2);
            e.dir = dx < 0 ? -1 : 1;
            e.vx = e.dir * T.leapVx * (0.8 + Math.min(0.5, Math.abs(dx) / 240));
            e.vy = -T.leapVy;
            e.state = 'leap';
            Particles.puff(e.x + e.w / 2, e.y + e.h);
            Sound.play('jump2');
          }
        } else {
          e.cooldown -= dt;
          e.vx = 0;
          Physics.moveAndCollide(e, world.solids, dt);
          if (e.cooldown <= 0) {
            const dx = Math.abs((p.x + p.w / 2) - (e.x + e.w / 2));
            if (dx < T.aggro) { e.state = 'crouch'; e.stateT = T.crouch; }
          }
        }
      } else if (e.type === 'bomber') {
        e.x += e.dir * T.speed * dt;
        e.y = e.baseY + Math.sin(e.t * e.freq) * e.amp;
        if (e.x < e.x0 - T.patrol) e.dir = 1;
        if (e.x > e.x0 + T.patrol) e.dir = -1;
        e.cooldown -= dt;
        const dx = Math.abs((p.x + p.w / 2) - (e.x + e.w / 2));
        const below = (p.y + p.h) > (e.y + e.h);
        if (dx < T.dropRange && below && e.cooldown <= 0) {
          e.cooldown = T.dropRate;
          e.bombs++;
          Sound.play('tell');
          Bullets.spawnRaw({
            x: e.x + e.w / 2 - 2, y: e.y + e.h,
            vx: ((p.x + p.w / 2) - (e.x + e.w / 2)) * 0.35, vy: T.bomb.speed,
            w: T.bomb.w, h: T.bomb.h, dmg: T.bomb.dmg,
            grav: T.bomb.grav, hostile: true, bomb: true,
            range: T.bomb.range, color: T.bomb.color,
          });
        }
      } else if (e.type === 'charger') {
        e.vy = Math.min(e.vy + GRAVITY * dt, CONFIG.PLAYER.maxFall);
        if (e.state === 'tell') {
          e.stateT -= dt;
          e.vx = 0;
          Physics.moveAndCollide(e, world.solids, dt);
          if (e.stateT <= 0) {
            e.state = 'dash';
            Sound.play('dive');
            Particles.puff(e.x + e.w / 2, e.y + e.h);
          }
        } else if (e.state === 'dash') {
          e.vx = e.dir * T.dash;
          Physics.moveAndCollide(e, world.solids, dt);
          if (e.vx === 0) {
            e.state = 'stun'; e.stateT = T.stun;
            Camera.shake(2.4, 0.18);
            Fx.hitstop(0.025);
            Particles.burst(e.x + (e.dir > 0 ? e.w : 0), e.y + e.h / 2, 6, '#ffd23f', { speed: 70 });
          }
        } else if (e.state === 'stun') {
          e.stateT -= dt;
          e.vx = 0;
          Physics.moveAndCollide(e, world.solids, dt);
          if (e.stateT <= 0) e.state = 'idle';
        } else {
          e.vx = e.dir * T.speed;
          Physics.moveAndCollide(e, world.solids, dt);
          if (e.vx === 0) e.dir *= -1;
          else if (e.grounded) {
            const probeX = e.dir > 0 ? e.x + e.w + 1 : e.x - 2;
            if (!solidAt(probeX, e.y + e.h + 2, world.solids)) e.dir *= -1;
          }
          if (e.x < e.x0 - T.patrol) e.dir = 1;
          if (e.x > e.x0 + T.patrol) e.dir = -1;
          const dx = (p.x + p.w / 2) - (e.x + e.w / 2);
          const dy = Math.abs((p.y + p.h / 2) - (e.y + e.h / 2));
          if (Math.abs(dx) < T.sight && dy < 40) {
            e.dir = dx < 0 ? -1 : 1;
            e.state = 'tell';
            e.stateT = T.tell;
            Sound.play('tell');
          }
        }
      }

      if (p && Physics.overlap(e, p)) {
        p.hurt(e.dmg, e.x + e.w / 2 < p.x + p.w / 2 ? 1 : -1);
      }
    }

    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].hp <= 0) list.splice(i, 1);
    }
  }

  function drawTelegraphs(ctx, e, T, x, y) {
    if (e.type === 'turret' && e.cooldown < 0.65 && Math.hypot(e.targetX - (x + e.w / 2), e.targetY - (y + 3)) < T.range) {
      const a = 0.25 + 0.35 * (1 - e.cooldown / 0.65);
      Render.line(x + e.w / 2, y + 3, e.targetX, e.targetY, {
        color: 'rgba(255,93,108,' + a.toFixed(3) + ')',
        w: 0.7,
        dash: [3, 3],
      });
    } else if (e.type === 'charger' && e.state === 'tell') {
      const flash = Math.floor(e.t * 18) % 2 === 0;
      Render.line(x + e.w / 2, y + e.h / 2, x + e.w / 2 + e.dir * 52, y + e.h / 2, {
        color: flash ? 'rgba(255,255,255,0.65)' : 'rgba(255,93,108,0.55)',
        w: 1.3,
        dash: [4, 3],
      });
    } else if (e.type === 'charger' && e.state === 'stun') {
      for (let i = 0; i < 3; i++) {
        const a = e.t * 7 + (i / 3) * Math.PI * 2;
        Render.circle(x + e.w / 2 + Math.cos(a) * 6, y - 3 + Math.sin(a) * 2, 1.1, { fill: '#ffd23f' });
      }
    } else if (e.type === 'bomber' && e.cooldown < 0.55) {
      Render.circle(x + e.w / 2, y + e.h + 1, 2.2, { fill: 'rgba(255,93,108,0.75)' });
    }
  }

  function drawFallback(ctx, e, T, x, y) {
    const body = e.hitFlash > 0 ? '#ffffff' : T.color;
    const dark = e.hitFlash > 0 ? '#ffffff' : T.dark;
    if (e.type === 'walker') {
      const step = Math.floor(e.t * 8) % 2 === 0 ? 0 : -1;
      ctx.fillStyle = dark; ctx.fillRect(x, y + 2, e.w, e.h - 2);
      ctx.fillStyle = body; ctx.fillRect(x + 1, y + 2, e.w - 2, e.h - 5);
      ctx.fillStyle = dark; ctx.fillRect(x + 2, y + e.h - 3, 2, 3); ctx.fillRect(x + e.w - 4, y + e.h - 3 + step, 2, 3);
      ctx.fillStyle = '#ffd23f'; ctx.fillRect(e.dir > 0 ? x + e.w - 3 : x + 1, y + 4, 2, 2);
    } else if (e.type === 'flyer') {
      const flap = Math.floor(e.t * 10) % 2 === 0 ? 0 : -2;
      ctx.fillStyle = dark; ctx.fillRect(x - 3, y + 2 + flap, 4, 2); ctx.fillRect(x + e.w - 1, y + 2 - flap, 4, 2);
      ctx.fillRect(x, y + 1, e.w, e.h - 1);
      ctx.fillStyle = body; ctx.fillRect(x + 1, y + 2, e.w - 2, e.h - 4);
      ctx.fillStyle = '#8ff0f6'; ctx.fillRect(e.dir > 0 ? x + e.w - 4 : x + 2, y + 3, 2, 2);
    } else if (e.type === 'hopper') {
      const yy = y + (e.state === 'crouch' ? 2 : 0);
      ctx.fillStyle = dark; ctx.fillRect(x - 1, yy + e.h - 5, 4, 5); ctx.fillRect(x + e.w - 3, yy + e.h - 5, 4, 5);
      ctx.fillStyle = body; ctx.fillRect(x + 1, yy + 1, e.w - 2, e.h - 4);
      ctx.fillStyle = e.state === 'crouch' ? '#ffffff' : CONFIG.COLORS.danger;
      ctx.fillRect(e.dir > 0 ? x + e.w - 4 : x + 2, yy + 3, 2, 2);
    } else if (e.type === 'bomber') {
      ctx.fillStyle = dark; ctx.fillRect(x, y + 1, e.w, e.h - 1);
      ctx.fillStyle = body; ctx.fillRect(x + 1, y + 2, e.w - 2, e.h - 4);
      ctx.fillStyle = '#5a5a72'; ctx.fillRect(x + e.w / 2 - 6, y, 12, 1);
      ctx.fillStyle = '#ffd23f'; ctx.fillRect(e.dir > 0 ? x + e.w - 4 : x + 2, y + 3, 2, 2);
    } else if (e.type === 'charger') {
      ctx.fillStyle = dark; ctx.fillRect(x + 1, y + 2, e.w - 2, e.h - 2);
      ctx.fillStyle = body; ctx.fillRect(x + 2, y + 3, e.w - 4, e.h - 5);
      ctx.fillStyle = e.state === 'tell' ? '#ffffff' : CONFIG.COLORS.primary;
      ctx.fillRect(e.dir > 0 ? x + e.w - 5 : x + 3, y + 5, 2, 2);
    } else {
      ctx.fillStyle = dark; ctx.fillRect(x - 1, y + e.h - 2, e.w + 2, 2); ctx.fillRect(x + 3, y + 6, e.w - 6, e.h - 8);
      ctx.fillStyle = body; ctx.fillRect(x + 1, y + 4, e.w - 2, 3);
      ctx.fillStyle = T.core; ctx.fillRect(x + e.w / 2 - 2, y + e.h - 5, 4, 3);
    }
  }

  function draw(ctx, alpha = 1) {
    const camX = (typeof Camera !== 'undefined' ? Camera.x : 0) - 40;
    const camMax = camX + Render.w + 80;

    for (const e of list) {
      if (e.hp <= 0) continue;
      const x = e.prevX + (e.x - e.prevX) * alpha;
      const y = e.prevY + (e.y - e.prevY) * alpha;
      if (x + e.w < camX || x > camMax) continue;

      const T = TYPES[e.type];
      drawTelegraphs(ctx, e, T, x, y);

      // Soft contact shadow for grounded enemies
      if (T.footAnchored) {
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.32)';
        ctx.beginPath();
        ctx.ellipse(x + e.w / 2, y + e.h + 0.5, e.w * 0.6, 1.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      const key = 'enemy_' + e.type;
      const img = typeof Assets !== 'undefined' ? Assets.get(key) : null;
      const imgFlash = (e.hitFlash > 0 && typeof Assets !== 'undefined') ? Assets.flash(key) : null;

      if (img) {
        let sx = 1, sy = 1, rot = 0, bob = 0;
        if (e.type === 'walker') {
          bob = Math.abs(Math.sin(e.t * 10)) * -0.9;
          rot = Math.sin(e.t * 10) * 0.05;
        } else if (e.type === 'flyer') {
          bob = Math.sin(e.t * 12) * 1.1;
          rot = Math.sin(e.t * 12) * 0.06;
        } else if (e.type === 'hopper' && e.state === 'crouch') {
          sx = 1.16; sy = 0.78;
        } else if (e.type === 'hopper' && e.state === 'leap') {
          sx = 0.90; sy = 1.12;
        } else if (e.type === 'charger' && e.state === 'dash') {
          sx = 1.10; sy = 0.93;
        } else if (e.type === 'bomber') {
          rot = Math.sin(e.t * 4) * 0.04;
        }

        const anchorY = T.footAnchored ? y + e.h + bob : y + e.h / 2 + bob;
        Render.sprite(imgFlash || img, x + e.w / 2, anchorY, T.drawW, T.drawH, {
          flipX: e.dir < 0,
          anchorX: 0.5,
          anchorY: T.footAnchored ? 1 : 0.5,
          scaleX: sx,
          scaleY: sy,
          rotate: rot * (e.dir < 0 ? -1 : 1),
        });

        // Subtle animated rotor shimmer for bomber
        if (e.type === 'bomber') {
          const rw = Math.floor(e.t * 22) % 2 === 0 ? 11 : 6;
          ctx.fillStyle = 'rgba(220,235,255,0.45)';
          ctx.fillRect(x + e.w / 2 - 5 - rw / 2, y - 0.5, rw, 1);
          ctx.fillRect(x + e.w / 2 + 5 - rw / 2, y - 0.5, rw, 1);
        }
        // Subtle charger tell flash rim
        if ((e.type === 'charger' && e.state === 'tell') || (e.type === 'hopper' && e.state === 'crouch')) {
          if (Math.floor(e.t * 16) % 2 === 0) {
            Render.circle(x + e.w / 2 + e.dir * 5, y + 3, 2.2, { fill: '#ffffff' });
          }
        }
      } else {
        drawFallback(ctx, e, T, x, y);
      }

      // Micro HP bar appears cleanly above damaged multi-HP enemies
      if (e.hp < e.maxHp && e.maxHp > 1) {
        const bw = Math.max(12, e.w + 2);
        const bx = x + e.w / 2 - bw / 2;
        const by = y - 5;
        Render.roundBox(bx, by, bw, 2.5, 1, { fill: 'rgba(10,12,22,0.85)' });
        Render.roundBox(bx + 0.4, by + 0.4, (bw - 0.8) * Math.max(0, e.hp / e.maxHp), 1.7, 0.8, {
          fill: CONFIG.COLORS.danger,
        });
      }
    }
  }

  return {
    spawnAll, update, draw, hurt,
    count: () => list.length,
    list: () => list,
    clear: () => { list.length = 0; },
  };
})();
window.Enemies = Enemies;
