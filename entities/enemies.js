/* =============================================================
 * entities/enemies.js — walker / flyer / turret / hopper /
 * bomber / charger with progressive level scaling, knockback +
 * hitstun, turret line-of-sight, safe punished charger stun,
 * HD Nano Banana sprites, and expressive procedural animation.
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
      sight: 130, tell: 0.45, dash: 175, stun: 0.9,
      color: '#e05a5a', dark: '#6b1f28',
      drawW: 25.0, drawH: 14.8, footAnchored: true,
    },
  };

  function getScale(levelIndex) {
    if (typeof LevelLoader !== 'undefined' && typeof LevelLoader.scaleFor === 'function') {
      return LevelLoader.scaleFor(levelIndex);
    }
    return { hpScale: 1, speedScale: 1, fireRateScale: 1 };
  }

  function make(typeName, x, y, levelIndex = 0) {
    const T = TYPES[typeName];
    const sc = getScale(levelIndex);
    const diff = CONFIG.DIFFICULTY[Settings.data.difficulty] ?? CONFIG.DIFFICULTY.normal;
    const maxHp = Math.max(T.hp, Math.round(T.hp * sc.hpScale));
    return {
      id: nextId++,
      type: typeName,
      x, y,
      prevX: x, prevY: y,
      w: T.w, h: T.h,
      vx: 0, vy: 0,
      kbVx: 0,
      staggerT: 0,
      recoilT: 0,
      turnT: 0,
      landT: 0,
      alerted: false,
      hasLos: false,
      hp: maxHp, maxHp, dmg: T.dmg,
      speedScale: sc.speedScale * (diff.enemySpeed ?? 1),
      fireRateScale: sc.fireRateScale,
      dir: -1, t: 0,
      hitFlash: 0, grounded: false,
      x0: x, baseY: y,
      amp: T.amp ?? 0, freq: T.freq ?? 0,
      cooldown: (T.initialCooldown ?? 0) * sc.fireRateScale,
      state: 'idle', stateT: 0,
      bombs: 0,
      targetX: x, targetY: y,
      dashTrail: [],
      snortT: 0,
    };
  }

  function spawnAll(defs, levelIndex = 0) {
    list.length = 0;
    for (const d of defs) list.push(make(d.type, d.x, d.y, levelIndex));
    return list;
  }

  function solidAt(x, y, solids) {
    for (const s of solids) {
      if (x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h) return true;
    }
    return false;
  }

  function hasLineOfSight(x1, y1, x2, y2, solids) {
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.max(2, Math.ceil(dist / 6));
    for (let i = 1; i < steps; i++) {
      const f = i / steps;
      const px = x1 + (x2 - x1) * f;
      const py = y1 + (y2 - y1) * f;
      for (const s of solids) {
        if (s.wall) continue;
        if (px >= s.x && px <= s.x + s.w && py >= s.y && py <= s.y + s.h) return false;
      }
    }
    return true;
  }

  function hurt(e, dmg, kbDir = 0, kbForce = 48) {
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
      if (typeof window !== 'undefined' && window.ScreenGame && ScreenGame.onEnemyKill) {
        ScreenGame.onEnemyKill(e);
      }
      return;
    }
    // Non-fatal hit: apply micro-hitstun and directional knockback
    e.staggerT = 0.11;
    if (e.type !== 'turret' && !(e.type === 'charger' && e.state === 'dash')) {
      e.kbVx = (kbDir || -e.dir) * kbForce;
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
      e.staggerT = Math.max(0, e.staggerT - dt);
      e.recoilT = Math.max(0, e.recoilT - dt);
      e.turnT = Math.max(0, e.turnT - dt);
      e.landT = Math.max(0, e.landT - dt);
      e.snortT = Math.max(0, e.snortT - dt);

      // Decay dash ghost trail
      for (let i = e.dashTrail.length - 1; i >= 0; i--) {
        e.dashTrail[i].life -= dt;
        if (e.dashTrail[i].life <= 0) e.dashTrail.splice(i, 1);
      }

      // Apply knockback decay during micro-hitstun
      if (Math.abs(e.kbVx) > 2) {
        if (e.type === 'flyer' || e.type === 'bomber') {
          e.x += e.kbVx * dt * 0.45;
        } else {
          e.vx = e.kbVx;
          e.vy = Math.min(e.vy + GRAVITY * dt, CONFIG.PLAYER.maxFall);
          Physics.moveAndCollide(e, world.solids, dt);
        }
        e.kbVx *= Math.pow(0.015, dt);
        if (Math.abs(e.kbVx) <= 2) e.kbVx = 0;
        if (e.staggerT > 0) continue;
      }

      const spMult = e.speedScale ?? 1;
      const frMult = e.fireRateScale ?? 1;

      if (e.type === 'walker') {
        const oldDir = e.dir;
        e.vx = e.dir * T.speed * spMult;
        e.vy = Math.min(e.vy + GRAVITY * dt, CONFIG.PLAYER.maxFall);
        Physics.moveAndCollide(e, world.solids, dt);
        if (e.vx === 0) e.dir *= -1;
        else if (e.grounded) {
          const probeX = e.dir > 0 ? e.x + e.w + 1 : e.x - 2;
          if (!solidAt(probeX, e.y + e.h + 2, world.solids)) e.dir *= -1;
        }
        if (e.x < e.x0 - T.patrol) e.dir = 1;
        if (e.x > e.x0 + T.patrol) e.dir = -1;
        if (e.dir !== oldDir) e.turnT = 0.09;

        // Alert micro-hop when player enters close range
        const dPlayer = p ? Math.hypot((p.x + p.w / 2) - (e.x + e.w / 2), (p.y + p.h / 2) - (e.y + e.h / 2)) : 999;
        if (dPlayer < 92 && !e.alerted && e.grounded) {
          e.alerted = true;
          e.vy = -85;
        } else if (dPlayer > 130) {
          e.alerted = false;
        }
      } else if (e.type === 'flyer') {
        e.x += e.dir * T.speed * spMult * dt;
        // Lively figure-8 hover weave
        e.y = e.baseY + Math.sin(e.t * e.freq) * e.amp + Math.cos(e.t * e.freq * 2) * 2.2;
        if (e.x < e.x0 - T.patrol) e.dir = 1;
        if (e.x > e.x0 + T.patrol) e.dir = -1;
      } else if (e.type === 'turret') {
        e.cooldown -= dt;
        const ox = e.x + e.w / 2, oy = e.y + 3;
        const tx = p ? p.x + p.w / 2 : ox;
        const ty = p ? p.y + p.h / 2 : oy;
        const dx = tx - ox, dy = ty - oy;
        e.dir = dx < 0 ? -1 : 1;
        e.targetX = tx;
        e.targetY = ty;
        const dist = Math.hypot(dx, dy);
        e.hasLos = dist < T.range && hasLineOfSight(ox, oy, tx, ty, world.solids);
        if (e.hasLos && e.cooldown > 0 && e.cooldown <= 0.28 && !e.lockPinged) {
          e.lockPinged = true;
          Sound.play('tell');
        }
        if (e.hasLos && e.cooldown <= 0) {
          e.cooldown = T.fireRate * frMult;
          e.lockPinged = false;
          e.recoilT = 0.14;
          Bullets.fireAimed(T.bullet, ox, oy, tx, ty);
          Particles.smoke(ox + e.dir * 6, oy, e.dir * 16, -8, 0.22, 'rgba(220,225,240,0.65)', 2.4, -6);
        }
      } else if (e.type === 'hopper') {
        e.vy = Math.min(e.vy + GRAVITY * dt, CONFIG.PLAYER.maxFall);
        const wasG = e.grounded;
        if (e.state === 'leap') {
          Physics.moveAndCollide(e, world.solids, dt);
          if (e.grounded && e.vy >= 0) {
            e.state = 'idle'; e.cooldown = T.recover * frMult; e.vx = 0;
            if (!wasG) { e.landT = 0.14; Particles.puff(e.x + e.w / 2, e.y + e.h); }
          }
        } else if (e.state === 'crouch') {
          e.stateT -= dt;
          e.vx = 0;
          Physics.moveAndCollide(e, world.solids, dt);
          if (e.stateT <= 0) {
            const dx = (p.x + p.w / 2) - (e.x + e.w / 2);
            e.dir = dx < 0 ? -1 : 1;
            e.vx = e.dir * T.leapVx * Math.min(1.18, spMult) * (0.8 + Math.min(0.5, Math.abs(dx) / 240));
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
        e.x += e.dir * T.speed * spMult * dt;
        e.y = e.baseY + Math.sin(e.t * e.freq) * e.amp;
        if (e.x < e.x0 - T.patrol) e.dir = 1;
        if (e.x > e.x0 + T.patrol) e.dir = -1;
        e.cooldown -= dt;
        const dx = Math.abs((p.x + p.w / 2) - (e.x + e.w / 2));
        const below = (p.y + p.h) > (e.y + e.h);
        if (dx < T.dropRange && below && e.cooldown <= 0) {
          e.cooldown = T.dropRate * frMult;
          e.bombs++;
          e.recoilT = 0.12;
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
          // Pawing recoil step back + steam snorts
          e.vx = -e.dir * 12;
          Physics.moveAndCollide(e, world.solids, dt);
          if (e.snortT <= 0) {
            e.snortT = 0.11;
            Particles.smoke(e.x + (e.dir > 0 ? e.w : 0), e.y + 4, e.dir * 22, -16, 0.25, 'rgba(255,210,160,0.75)', 2.4, -10);
          }
          if (e.stateT <= 0) {
            e.state = 'dash';
            Sound.play('dive');
            Particles.puff(e.x + e.w / 2, e.y + e.h);
          }
        } else if (e.state === 'dash') {
          e.vx = e.dir * T.dash * Math.min(1.15, spMult);
          if (Math.floor(e.t * 30) % 2 === 0 && e.dashTrail.length < 4) {
            e.dashTrail.push({ x: e.x, y: e.y, dir: e.dir, life: 0.14, life0: 0.14 });
          }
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
          const oldDir = e.dir;
          e.vx = e.dir * T.speed * spMult;
          Physics.moveAndCollide(e, world.solids, dt);
          if (e.vx === 0) e.dir *= -1;
          else if (e.grounded) {
            const probeX = e.dir > 0 ? e.x + e.w + 1 : e.x - 2;
            if (!solidAt(probeX, e.y + e.h + 2, world.solids)) e.dir *= -1;
          }
          if (e.x < e.x0 - T.patrol) e.dir = 1;
          if (e.x > e.x0 + T.patrol) e.dir = -1;
          if (e.dir !== oldDir) e.turnT = 0.1;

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

      // Fairness rule: a STUNNED charger is safe to punish (no contact damage)
      const isPunishableStun = e.type === 'charger' && e.state === 'stun';
      if (p && !isPunishableStun && Physics.overlap(e, p)) {
        p.hurt(e.dmg, e.x + e.w / 2 < p.x + p.w / 2 ? 1 : -1);
      }
    }

    // Gentle anti-stack separation between overlapping ground walkers/hoppers
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.type !== 'walker' && a.type !== 'hopper') continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.type !== 'walker' && b.type !== 'hopper') continue;
        if (Math.abs(a.y - b.y) > 8) continue;
        const dx = (b.x + b.w / 2) - (a.x + a.w / 2);
        const minSep = (a.w + b.w) * 0.55;
        if (Math.abs(dx) < minSep) {
          const push = (minSep - Math.abs(dx)) * 0.25;
          const dir = dx >= 0 ? 1 : -1;
          a.x -= dir * push;
          b.x += dir * push;
        }
      }
    }

    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].hp <= 0) list.splice(i, 1);
    }
  }

  function drawTelegraphs(ctx, e, T, x, y) {
    if (e.type === 'turret' && e.hasLos && e.cooldown < 0.7) {
      const a = 0.25 + 0.42 * (1 - e.cooldown / 0.7);
      Render.line(x + e.w / 2, y + 3, e.targetX, e.targetY, {
        color: 'rgba(255,93,108,' + a.toFixed(3) + ')',
        w: 0.75,
        dash: [3, 3],
      });
      // Charge ring + final lock glint around turret core
      Render.circle(x + e.w / 2, y + 5, 2 + (e.cooldown / 0.7) * 5, {
        border: 'rgba(255,93,108,' + a.toFixed(3) + ')', borderW: 0.8,
      });
      if (e.cooldown < 0.28) {
        Render.circle(x + e.w / 2, y + 3, 2.2, { fill: '#ffffff', border: '#ff5d6c', borderW: 0.8 });
      }
    } else if (e.type === 'charger' && e.state === 'tell') {
      const flash = Math.floor(e.t * 18) % 2 === 0;
      Render.line(x + e.w / 2, y + e.h / 2, x + e.w / 2 + e.dir * 58, y + e.h / 2, {
        color: flash ? 'rgba(255,255,255,0.7)' : 'rgba(255,93,108,0.58)',
        w: 1.4,
        dash: [4, 3],
      });
    } else if (e.type === 'charger' && e.state === 'stun') {
      for (let i = 0; i < 3; i++) {
        const a = e.t * 7 + (i / 3) * Math.PI * 2;
        Render.circle(x + e.w / 2 + Math.cos(a) * 6.5, y - 3.5 + Math.sin(a) * 2.2, 1.3, { fill: '#ffd23f' });
      }
    } else if (e.type === 'bomber' && e.cooldown < 0.55) {
      Render.circle(x + e.w / 2, y + e.h + 1, 2.4, { fill: 'rgba(255,93,108,0.8)' });
    }
  }

  function drawFallback(ctx, e, T, x, y) {
    const body = e.hitFlash > 0 ? '#ffffff' : T.color;
    const dark = e.hitFlash > 0 ? '#ffffff' : T.dark;
    ctx.fillStyle = dark; ctx.fillRect(x, y + 1, e.w, e.h - 1);
    ctx.fillStyle = body; ctx.fillRect(x + 1, y + 2, e.w - 2, e.h - 4);
    ctx.fillStyle = '#ffd23f'; ctx.fillRect(e.dir > 0 ? x + e.w - 3 : x + 1, y + 4, 2, 2);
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

      if (T.footAnchored) {
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.32)';
        ctx.beginPath();
        ctx.ellipse(x + e.w / 2, y + e.h + 0.5, e.w * 0.62, 1.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      const key = 'enemy_' + e.type;
      const img = typeof Assets !== 'undefined' ? Assets.get(key) : null;
      const imgFlash = (e.hitFlash > 0 && typeof Assets !== 'undefined') ? Assets.flash(key) : null;

      // Charger dash afterimages
      if (img && e.dashTrail.length > 0) {
        for (const dtRec of e.dashTrail) {
          ctx.save();
          ctx.globalAlpha = Math.max(0, dtRec.life / dtRec.life0) * 0.28;
          ctx.globalCompositeOperation = 'lighter';
          Render.sprite(img, dtRec.x + e.w / 2, dtRec.y + e.h, T.drawW, T.drawH, {
            flipX: dtRec.dir < 0, anchorX: 0.5, anchorY: 1,
          });
          ctx.restore();
        }
      }

      if (img) {
        let sx = 1, sy = 1, rot = 0, bob = 0, ox = 0;
        if (e.type === 'walker') {
          const step = Math.sin(e.t * 11);
          bob = Math.abs(step) * -1.4;
          rot = step * 0.08;
          sx = 1 + Math.abs(step) * 0.05;
          sy = 1 - Math.abs(step) * 0.05;
        } else if (e.type === 'flyer') {
          bob = Math.sin(e.t * 14) * 1.2;
          rot = e.dir * 0.14 + Math.sin(e.t * 8) * 0.06;
          // Translucent wing flutter shimmer behind body
          ctx.save();
          ctx.globalAlpha = 0.25 + 0.15 * Math.sin(e.t * 36);
          ctx.fillStyle = '#8ff0f6';
          const wy = Math.sin(e.t * 36) * 2.5;
          ctx.beginPath();
          ctx.ellipse(x + e.w / 2 - e.dir * 3, y + 2 + wy, 6, 2.2, -e.dir * 0.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (e.type === 'turret') {
          ox = e.recoilT > 0 ? -e.dir * (e.recoilT / 0.14) * 2.4 : 0;
          rot = e.hasLos ? Math.max(-0.22, Math.min(0.22, (e.targetY - y) * 0.004)) * e.dir : 0;
        } else if (e.type === 'hopper') {
          if (e.state === 'crouch') {
            sx = 1.20; sy = 0.74;
            ox = Math.sin(e.t * 48) * 0.9; // coiled anticipation tremor
          } else if (e.state === 'leap') {
            sx = 0.88; sy = 1.14;
            rot = Math.max(-0.32, Math.min(0.32, e.vy * 0.0014)) * e.dir;
          } else if (e.landT > 0) {
            const lp = e.landT / 0.14;
            sx = 1 + lp * 0.24; sy = 1 - lp * 0.22;
          }
        } else if (e.type === 'charger') {
          if (e.state === 'dash') { sx = 1.14; sy = 0.89; rot = 0.06; }
          else if (e.state === 'stun') { rot = Math.sin(e.t * 14) * 0.12; bob = 0.6; }
          else if (e.state === 'tell') { ox = Math.sin(e.t * 42) * 0.8; sx = 0.94; sy = 1.05; }
        } else if (e.type === 'bomber') {
          rot = e.dir * 0.08 + Math.sin(e.t * 4.5) * 0.04;
          bob = e.recoilT > 0 ? -(e.recoilT / 0.12) * 2.0 : 0;
        }

        if (e.turnT > 0) sx *= 0.65 + (1 - e.turnT / 0.09) * 0.35;
        if (e.staggerT > 0) rot -= e.dir * 0.18;

        const anchorY = T.footAnchored ? y + e.h + bob : y + e.h / 2 + bob;
        Render.sprite(imgFlash || img, x + e.w / 2 + ox, anchorY, T.drawW, T.drawH, {
          flipX: e.dir < 0,
          anchorX: 0.5,
          anchorY: T.footAnchored ? 1 : 0.5,
          scaleX: sx,
          scaleY: sy,
          rotate: rot * (e.dir < 0 ? -1 : 1),
        });

        if (e.type === 'bomber') {
          const rw = Math.floor(e.t * 26) % 2 === 0 ? 12 : 6;
          ctx.fillStyle = 'rgba(220,235,255,0.48)';
          ctx.fillRect(x + e.w / 2 - 5 - rw / 2, y - 0.5, rw, 1);
          ctx.fillRect(x + e.w / 2 + 5 - rw / 2, y - 0.5, rw, 1);
        }
      } else {
        drawFallback(ctx, e, T, x, y);
      }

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
