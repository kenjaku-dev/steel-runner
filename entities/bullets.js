/* =============================================================
 * entities/bullets.js — ONE bullet system for all weapons, bombs,
 * homing missiles, melee slashes, and muzzle flashes.
 * Fixes:
 *  - closest-point-on-AABB distance check for AoE blasts so wide
 *    bosses and edge targets take reliable splash damage
 *  - prevX/prevY initialized on spawn for clean interpolation
 *  - seek/turn preserved in fire() and spawnRaw()
 * ============================================================= */
const Bullets = (() => {
  const list = [];
  const flashes = [];

  function distSqToRect(px, py, r) {
    const cx = Math.max(r.x, Math.min(px, r.x + r.w));
    const cy = Math.max(r.y, Math.min(py, r.y + r.h));
    const dx = px - cx;
    const dy = py - cy;
    return dx * dx + dy * dy;
  }

  function make(o) {
    return {
      x: o.x, y: o.y,
      prevX: o.x, prevY: o.y,
      vx: o.vx, vy: o.vy ?? 0,
      w: o.w, h: o.h,
      dmg: o.dmg,
      pierce: o.pierce ?? 0,
      color: o.color,
      maxDist: o.maxDist ?? o.range ?? Infinity,
      dist: 0,
      hostile: o.hostile ?? false,
      grav: o.grav ?? 0,
      bomb: o.bomb ?? false,
      seek: o.seek ?? false,
      turn: o.turn ?? 0,
      hit: new Set(),
      kind: o.kind,
      noWall: o.noWall ?? false,
      ttl: o.ttl,
      ttl0: o.ttl0,
      cx: o.cx, cy: o.cy,
      facing: o.facing,
      reach: o.reach,
      lockTarget: null,
      trailT: 0,
    };
  }

  function fire(def, x, y, facing) {
    const n = def.pellets ?? 1;
    const step = def.spread ?? 0;
    for (let i = 0; i < n; i++) {
      const a = n === 1 ? 0 : (i - (n - 1) / 2) * step;
      list.push(make({
        x, y,
        vx: Math.cos(a) * def.speed * facing,
        vy: (def.vy0 ?? 0) + Math.sin(a) * def.speed,
        w: def.w, h: def.h,
        dmg: def.dmg,
        pierce: def.pierce ?? 0,
        color: def.color,
        maxDist: def.range ?? Infinity,
        hostile: false,
        grav: def.grav ?? 0,
        bomb: def.bomb ?? false,
        seek: def.seek ?? false,
        turn: def.turn ?? 0,
      }));
    }
  }

  function flash(x, y, color) {
    flashes.push({ x, y, color, t: 0.08, t0: 0.08 });
  }

  function fireAimed(def, x, y, tx, ty) {
    const dx = tx - x, dy = ty - y;
    const len = Math.hypot(dx, dy) || 1;
    list.push(make({
      x, y,
      vx: (dx / len) * def.speed,
      vy: (dy / len) * def.speed,
      w: def.w, h: def.h,
      dmg: def.dmg,
      pierce: def.pierce ?? 0,
      color: def.color,
      maxDist: def.range ?? Infinity,
      hostile: true,
      grav: def.grav ?? 0,
      bomb: def.bomb ?? false,
    }));
  }

  function spawnRaw(o) {
    list.push(make(o));
  }

  function slash(def, cx, cy, facing) {
    const reach = def.reach;
    list.push(make({
      x: cx + (facing > 0 ? 4 : -4 - reach),
      y: cy - reach * 0.35,
      w: reach, h: reach * 0.7,
      vx: 0, vy: 0,
      dmg: def.dmg,
      pierce: 99,
      color: def.color,
      maxDist: Infinity,
      hostile: false,
      kind: 'slash',
      noWall: true,
      ttl: 0.14, ttl0: 0.14,
      cx, cy, facing, reach,
    }));
  }

  function explode(b, world) {
    const radius = b.hostile ? 40 : 44;
    Particles.burst(b.x, b.y, 18, '#ff9f45', {
      colors: ['#ff9f45', '#ffd23f', '#ff5d6c', '#ffffff'], speed: 138, life: 0.56,
    });
    Particles.ring(b.x, b.y, 4, radius, 0.28, b.hostile ? '#ff5d6c' : '#ffd23f', 2.4);
    for (let i = 0; i < 4; i++) {
      Particles.smoke(b.x + (Math.random() - 0.5) * 14, b.y + (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 28, -16 - Math.random() * 18, 0.55, '#6e768c', 5.5, -18);
    }
    Sound.play('boom');
    Camera.shake(3.4, 0.26);
    Fx.hitstop(0.028);

    if (b.hostile) {
      const p = world.player;
      if (p && !p.dead && distSqToRect(b.x, b.y, p) < radius * radius) {
        p.hurt(b.dmg + 1, p.x + p.w / 2 < b.x ? -1 : 1);
      }
      return;
    }

    const r2 = radius * radius;
    for (const e of [...(world.enemies ?? [])]) {
      if (e.hp <= 0) continue;
      if (distSqToRect(b.x, b.y, e) < r2) {
        Enemies.hurt(e, b.dmg);
        if (typeof Fx !== 'undefined' && Fx.dmg) Fx.dmg(e.x + e.w / 2, e.y, b.dmg, '#ff9f45');
      }
    }
    const boss = world.boss;
    if (boss && boss.hp > 0 && distSqToRect(b.x, b.y, boss) < r2) {
      boss.hurt(b.dmg);
      if (typeof Fx !== 'undefined' && Fx.dmg) Fx.dmg(boss.x + boss.w / 2, boss.y + 8, b.dmg, '#ff9f45');
    }
  }

  function steer(b, world, dt) {
    let target = null, best = 260 * 260;
    const scan = (t) => {
      const dx = (t.x + t.w / 2) - b.x;
      const dy = (t.y + t.h / 2) - b.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < best) { best = d2; target = t; }
    };
    for (const e of world.enemies ?? []) if (e.hp > 0) scan(e);
    const boss = world.boss;
    if (boss && boss.hp > 0) scan(boss);
    b.lockTarget = target;
    if (!target) return;
    const ang = Math.atan2(b.vy, b.vx);
    const want = Math.atan2((target.y + target.h / 2) - b.y, (target.x + target.w / 2) - b.x);
    let diff = want - ang;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const a2 = ang + Math.sign(diff) * Math.min(Math.abs(diff), b.turn * dt);
    const sp = Math.hypot(b.vx, b.vy);
    b.vx = Math.cos(a2) * sp;
    b.vy = Math.sin(a2) * sp;
  }

  function update(dt, world) {
    for (let i = list.length - 1; i >= 0; i--) {
      const b = list[i];
      b.prevX = b.x;
      b.prevY = b.y;
      if (b.grav) b.vy = Math.min(b.vy + b.grav * dt, 420);
      if (b.seek) {
        steer(b, world, dt);
        b.trailT -= dt;
        if (b.trailT <= 0) {
          b.trailT = 0.035;
          Particles.smoke(b.x, b.y + b.h / 2, -b.vx * 0.08, -b.vy * 0.08, 0.25, '#c2b6f0', 2.2, 0);
        }
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.dist += Math.hypot(b.vx, b.vy) * dt;

      let dead = b.dist > b.maxDist ||
        b.x < -24 || b.x > world.w + 24 ||
        b.y < -24 || b.y > world.h + 24;
      if (!dead && b.ttl !== undefined) {
        b.ttl -= dt;
        if (b.ttl <= 0) dead = true;
      }
      if (!dead && !b.noWall) {
        for (const s of world.solids) {
          if (Physics.overlap(b, s)) {
            if (b.bomb) explode(b, world);
            else Particles.spark(b.x, b.y, b.color);
            dead = true;
            break;
          }
        }
      }
      // player bullets -> enemies (iterate snapshot since hurt() removes immediately)
      if (!dead && !b.hostile && world.enemies) {
        for (const e of [...world.enemies]) {
          if (e.hp <= 0 || b.hit.has(e.id)) continue;
          if (Physics.overlap(b, e)) {
            if (b.bomb) { explode(b, world); dead = true; break; }
            b.hit.add(e.id);
            Enemies.hurt(e, b.dmg);
            if (typeof Fx !== 'undefined' && Fx.dmg) {
              Fx.dmg(e.x + e.w / 2, e.y, b.dmg, b.kind === 'slash' ? '#ffffff' : b.color);
            }
            if (b.kind === 'slash' && e.hp <= 0 && typeof Fx !== 'undefined' && Fx.hitstop) {
              Fx.hitstop(0.028);
            }
            Particles.spark(b.x, b.y, b.color);
            if (b.pierce > 0) b.pierce--;
            else { dead = true; break; }
          }
        }
      }
      // player bullets -> boss
      if (!dead && !b.hostile && world.boss && world.boss.hp > 0 && !b.hit.has(world.boss.id)) {
        if (Physics.overlap(b, world.boss)) {
          if (b.bomb) { explode(b, world); dead = true; }
          else {
            b.hit.add(world.boss.id);
            world.boss.hurt(b.dmg);
            if (typeof Fx !== 'undefined' && Fx.dmg) {
              Fx.dmg(world.boss.x + world.boss.w / 2, world.boss.y + 8, b.dmg, b.color);
            }
            Particles.spark(b.x, b.y, b.color);
            if (b.pierce > 0) b.pierce--;
            else dead = true;
          }
        }
      }
      // enemy bullets -> player
      if (!dead && b.hostile && world.player) {
        if (Physics.overlap(b, world.player)) {
          world.player.hurt(b.dmg, Math.sign(b.vx) || 1);
          dead = true;
        }
      }
      if (dead) list.splice(i, 1);
    }

    for (let i = flashes.length - 1; i >= 0; i--) {
      flashes[i].t -= dt;
      if (flashes[i].t <= 0) flashes.splice(i, 1);
    }
  }

  function drawSlash(ctx, b) {
    const prog = 1 - b.ttl / b.ttl0;
    const a0 = -1.4, a1 = 0.92;
    const tip = a0 + (a1 - a0) * (1 - Math.pow(1 - prog, 2));
    ctx.save();
    ctx.translate(b.cx, b.cy);
    ctx.scale(b.facing, 1);
    ctx.globalCompositeOperation = 'lighter';
    // Wide outer energy bloom
    ctx.globalAlpha = 0.28 * (1 - prog * 0.5);
    ctx.strokeStyle = '#4fd6e0';
    ctx.lineWidth = 8.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, b.reach * 0.96, Math.max(a0, tip - 1.1), tip);
    ctx.stroke();
    // Main crescent arc
    ctx.globalAlpha = 0.85 * (1 - prog * 0.35);
    ctx.strokeStyle = b.color;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.arc(0, 0, b.reach * 0.98, Math.max(a0, tip - 0.85), tip);
    ctx.stroke();
    // Hot white razor edge
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, b.reach, Math.max(a0, tip - 0.4), tip);
    ctx.stroke();
    ctx.restore();
  }

  function draw(ctx, alpha = 1) {
    ctx.save();
    for (const b of list) {
      if (b.kind === 'slash') { drawSlash(ctx, b); continue; }
      const x = b.prevX + (b.x - b.prevX) * alpha;
      const y = b.prevY + (b.y - b.prevY) * alpha;

      // Homing lock reticle on locked target
      if (b.seek && b.lockTarget && b.lockTarget.hp > 0) {
        const tx = b.lockTarget.x + b.lockTarget.w / 2;
        const ty = b.lockTarget.y + b.lockTarget.h / 2;
        Render.circle(tx, ty, 9, { border: 'rgba(179,93,240,0.45)', borderW: 0.9 });
      }

      if (b.bomb) {
        const flick = Math.floor(b.dist / 6) % 2 === 0;
        const img = typeof Assets !== 'undefined' && !b.hostile ? Assets.get('weapon_grenade') : null;
        const cx = x + b.w / 2, cy = y + b.h / 2;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = flick ? 'rgba(255,210,63,0.32)' : 'rgba(255,100,60,0.28)';
        ctx.beginPath();
        ctx.arc(cx, cy, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        if (img) {
          Render.sprite(img, cx, cy, 6.2, 9.2, {
            anchorX: 0.5, anchorY: 0.5, rotate: b.dist * 0.12,
          });
        } else {
          Render.circle(cx, cy, 3.2, { fill: '#262b3b', border: flick ? '#ffd23f' : '#ff5d6c', borderW: 0.9 });
          Render.circle(cx, cy - 2.6, 1.2, { fill: flick ? '#fff3a0' : '#ff9f45' });
        }
        continue;
      }

      // Motion tracer ribbon
      const ang = Math.atan2(b.vy, b.vx);
      const sp = Math.hypot(b.vx, b.vy);
      const tail = Math.min(18, sp * 0.045);
      const cx = x + b.w / 2, cy = y + b.h / 2;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = b.color;
      ctx.lineWidth = Math.max(2.2, b.h * 1.4);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(ang) * tail, cy - Math.sin(ang) * tail);
      ctx.lineTo(cx, cy);
      ctx.stroke();

      // Glowing core
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(1.8, b.w * 0.55), Math.max(1.3, b.h * 0.55), ang, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const f of flashes) {
      const t = Math.max(0, f.t / f.t0);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = t * 0.65;
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.arc(f.x, f.y, 4 + (1 - t) * 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = t;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(f.x, f.y, 2.5 * t + 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  return {
    fire, fireAimed, spawnRaw, slash, flash, update, draw,
    count: () => list.length,
    countHostile: () => list.filter((b) => b.hostile).length,
    first: () => list[0] ?? null,
    list: () => list,
    clear: () => { list.length = 0; flashes.length = 0; },
  };
})();
window.Bullets = Bullets;
