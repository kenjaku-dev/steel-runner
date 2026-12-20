/* =============================================================
 * entities/bullets.js — ONE bullet system for all weapons, bombs,
 * homing missiles, melee slashes, enemy bolts, boss shockwaves,
 * and muzzle flashes — with bespoke HD visuals & matched impacts
 * per projectile style.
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

  function styleForDef(def) {
    if (def.style) return def.style;
    if (def.bomb) return 'bomb';
    if (def.seek) return 'seeker';
    if (def.key === 'shotgun') return 'pellet';
    if (def.key === 'laser') return 'laser';
    if (def.key === 'pistol') return 'pistol';
    return 'pistol';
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
      style: o.style ?? (o.bomb ? 'bomb' : (o.seek ? 'seeker' : (o.hostile ? 'plasma' : 'pistol'))),
      maxDist: o.maxDist ?? o.range ?? Infinity,
      dist: 0,
      age: 0,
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
      comboStep: o.comboStep ?? 0,
      aimUp: o.aimUp ?? false,
      lockTarget: null,
      trailT: 0,
    };
  }

  function fire(def, x, y, facing, aimUp = false) {
    const n = def.pellets ?? 1;
    const step = def.spread ?? 0;
    const style = styleForDef(def);
    for (let i = 0; i < n; i++) {
      const a = n === 1 ? 0 : (i - (n - 1) / 2) * step;
      let vx, vy, bw = def.w, bh = def.h;
      if (aimUp) {
        if (def.bomb) {
          vx = facing * 28;
          vy = -255;
        } else {
          vx = Math.sin(a) * def.speed;
          vy = -Math.cos(a) * def.speed;
          bw = def.h;
          bh = def.w;
        }
      } else {
        vx = Math.cos(a) * def.speed * facing;
        vy = (def.vy0 ?? 0) + Math.sin(a) * def.speed;
      }
      list.push(make({
        x, y,
        vx, vy,
        w: bw, h: bh,
        dmg: def.dmg,
        pierce: def.pierce ?? 0,
        color: def.color,
        style,
        maxDist: def.range ?? Infinity,
        hostile: false,
        grav: def.grav ?? 0,
        bomb: def.bomb ?? false,
        seek: def.seek ?? false,
        turn: def.turn ?? 0,
        aimUp,
      }));
    }
  }

  function flash(x, y, color) {
    flashes.push({ x, y, color, t: 0.085, t0: 0.085 });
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
      style: def.style ?? 'turret',
      maxDist: def.range ?? Infinity,
      hostile: true,
      grav: def.grav ?? 0,
      bomb: def.bomb ?? false,
    }));
  }

  function spawnRaw(o) {
    list.push(make(o));
  }

  function slash(def, cx, cy, facing, comboStep = 1, stepDef = null, aimUp = false) {
    const reach = stepDef ? stepDef.reach : def.reach;
    const dmg = stepDef ? stepDef.dmg : def.dmg;
    const ttl = stepDef ? stepDef.ttl : 0.14;
    const color = stepDef ? stepDef.color : def.color;
    const sx = aimUp ? cx - reach * (comboStep === 3 ? 0.52 : 0.42) : cx + (facing > 0 ? 4 : -4 - reach);
    const sy = aimUp ? cy - 4 - reach : cy - reach * (comboStep === 3 ? 0.52 : 0.38);
    const sw = aimUp ? reach * (comboStep === 3 ? 1.04 : 0.84) : reach;
    const sh = aimUp ? reach : reach * (comboStep === 3 ? 1.04 : 0.76);
    list.push(make({
      x: sx, y: sy, w: sw, h: sh,
      vx: 0, vy: 0,
      dmg,
      pierce: 99,
      color,
      style: 'slash',
      maxDist: Infinity,
      hostile: false,
      kind: 'slash',
      noWall: true,
      ttl, ttl0: ttl,
      cx, cy, facing, reach,
      comboStep,
      aimUp,
    }));
  }

  function impactFx(b) {
    const ix = b.x + b.w / 2;
    const iy = b.y + b.h / 2;
    if (b.style === 'laser') {
      Particles.spark(ix, iy, '#8ff0f6');
      Particles.ring(ix, iy, 2, 13, 0.2, '#8ff0f6', 1.5);
    } else if (b.style === 'seeker') {
      Particles.burst(ix, iy, 10, '#b35df0', {
        colors: ['#b35df0', '#e5b8ff', '#ffffff'], speed: 95, life: 0.34,
      });
      Particles.ring(ix, iy, 3, 17, 0.22, '#d59bff', 1.7);
    } else if (b.style === 'pellet') {
      Particles.spark(ix, iy, '#ff9f45');
      Particles.glow(ix, iy, (Math.random() - 0.5) * 40, -20, 0.16, '#ffd23f', 2.0, 0);
    } else if (b.style === 'wave') {
      Particles.burst(ix, iy, 7, b.color, { speed: 75, life: 0.28 });
      Particles.ring(ix, iy, 3, 16, 0.22, b.color, 1.6);
    } else if (b.style === 'plasma' || b.style === 'bolt') {
      Particles.spark(ix, iy, b.color);
      Particles.ring(ix, iy, 2, 11, 0.18, b.color, 1.3);
    } else {
      Particles.spark(ix, iy, b.color);
      Particles.ring(ix, iy, 1.5, 8.5, 0.15, b.color, 1.1);
    }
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
      if (i >= list.length) { i = list.length; continue; }
      const b = list[i];
      if (!b) continue;
      b.prevX = b.x;
      b.prevY = b.y;
      b.age += dt;
      if (b.grav) b.vy = Math.min(b.vy + b.grav * dt, 420);
      if (b.seek) {
        steer(b, world, dt);
        b.trailT -= dt;
        if (b.trailT <= 0) {
          b.trailT = 0.03;
          Particles.smoke(b.x + b.w / 2, b.y + b.h / 2, -b.vx * 0.07, -b.vy * 0.07, 0.24, '#c2b6f0', 2.3, 0);
          Particles.glow(b.x + b.w / 2, b.y + b.h / 2, -b.vx * 0.12, -b.vy * 0.12, 0.12, '#e2a8ff', 1.6, 0);
        }
      } else if (b.bomb) {
        b.trailT -= dt;
        if (b.trailT <= 0) {
          b.trailT = 0.045;
          Particles.glow(b.x + b.w / 2, b.y, (Math.random() - 0.5) * 24, -18 - Math.random() * 14, 0.18,
            b.hostile ? '#ff5d6c' : '#ffd23f', 1.6, 40);
        }
      } else if (b.style === 'wave') {
        b.trailT -= dt;
        if (b.trailT <= 0) {
          b.trailT = 0.04;
          const dir = Math.sign(b.vx) || 1;
          Particles.glow(b.x + b.w / 2 - dir * 4, b.y + b.h - 1, -dir * 32, -24 - Math.random() * 26,
            0.22, b.color, 1.9, 120);
        }
      } else if (b.style === 'laser') {
        b.trailT -= dt;
        if (b.trailT <= 0) {
          b.trailT = 0.028;
          Particles.glow(b.x + b.w / 2, b.y + b.h / 2, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18,
            0.12, '#8ff0f6', 1.4, 0);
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
            else impactFx(b);
            dead = true;
            break;
          }
        }
      }
      // Sword slash deflects/cuts small hostile projectiles (not wide boss shockwaves)
      if (!dead && b.kind === 'slash') {
        for (let j = list.length - 1; j >= 0; j--) {
          const hb = list[j];
          if (!hb || !hb.hostile || hb.bomb || hb.style === 'wave' || hb.h >= 10) continue;
          if (Physics.overlap(b, hb)) {
            Particles.spark(hb.x + hb.w / 2, hb.y + hb.h / 2, '#8ff0f6');
            Particles.ring(hb.x + hb.w / 2, hb.y + hb.h / 2, 2, 11, 0.18, '#ffd23f', 1.3);
            Sound.play('swap');
            list.splice(j, 1);
            if (j < i) i--;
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
            const kbDir = b.kind === 'slash' ? b.facing : (Math.sign(b.vx) || 1);
            const kbForce = b.kind === 'slash' ? (b.comboStep === 3 ? 135 : 65) : 32;
            Enemies.hurt(e, b.dmg, kbDir, kbForce);
            if (typeof Fx !== 'undefined' && Fx.dmg) {
              Fx.dmg(e.x + e.w / 2, e.y, b.dmg, b.comboStep === 3 ? '#ffd23f' : (b.kind === 'slash' ? '#ffffff' : b.color));
            }
            if (b.kind === 'slash' && (e.hp <= 0 || b.comboStep === 3) && typeof Fx !== 'undefined' && Fx.hitstop) {
              Fx.hitstop(b.comboStep === 3 ? 0.036 : 0.026);
            }
            impactFx(b);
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
            impactFx(b);
            if (b.pierce > 0) b.pierce--;
            else dead = true;
          }
        }
      }
      // enemy bullets -> player
      if (!dead && b.hostile && world.player) {
        if (Physics.overlap(b, world.player)) {
          world.player.hurt(b.dmg, Math.sign(b.vx) || 1);
          if (list.length === 0) break; // player.die() cleared bullets mid-loop
          impactFx(b);
          dead = true;
        }
      }
      if (dead && i < list.length && list[i] === b) list.splice(i, 1);
    }

    for (let i = flashes.length - 1; i >= 0; i--) {
      flashes[i].t -= dt;
      if (flashes[i].t <= 0) flashes.splice(i, 1);
    }
  }

  function drawSlash(ctx, b) {
    const prog = 1 - b.ttl / b.ttl0;
    const eased = 1 - Math.pow(1 - prog, 2.2);
    const step = b.comboStep || 1;
    const a0 = step === 2 ? 0.95 : (step === 3 ? (b.aimUp ? -1.42 : -1.85) : -1.4);
    const a1 = step === 2 ? -1.35 : (step === 3 ? (b.aimUp ? 1.42 : 1.35) : 0.92);
    const tip = a0 + (a1 - a0) * eased;
    const anticlockwise = step === 2;
    const tailAngle = anticlockwise ? Math.min(a0, tip + 1.1) : Math.max(a0, tip - (step === 3 ? 1.6 : 1.05));

    ctx.save();
    ctx.translate(b.cx, b.cy);
    if (b.aimUp) ctx.rotate(-Math.PI / 2);
    else ctx.scale(b.facing, 1);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    ctx.globalAlpha = (step === 3 ? 0.42 : 0.28) * (1 - prog * 0.45);
    ctx.strokeStyle = step === 3 ? '#ffd23f' : '#4fd6e0';
    ctx.lineWidth = step === 3 ? 11.5 : 8.2;
    ctx.beginPath();
    ctx.arc(0, 0, b.reach * 0.94, tailAngle, tip, anticlockwise);
    ctx.stroke();

    if (step === 3) {
      ctx.globalAlpha = 0.72 * (1 - prog * 0.35);
      ctx.strokeStyle = '#8ff0f6';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(0, 0, b.reach * 0.72, tailAngle + 0.25, tip, false);
      ctx.stroke();
    }

    ctx.globalAlpha = 0.88 * (1 - prog * 0.32);
    ctx.strokeStyle = b.color;
    ctx.lineWidth = step === 3 ? 4.8 : 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, b.reach * 0.98, tailAngle, tip, anticlockwise);
    ctx.stroke();

    const edgeTail = anticlockwise ? Math.min(a0, tip + 0.45) : Math.max(a0, tip - 0.48);
    ctx.globalAlpha = 0.96;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = step === 3 ? 2.2 : 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, b.reach, edgeTail, tip, anticlockwise);
    ctx.stroke();
    ctx.restore();
  }

  function findGroundBelow(x, y, solids) {
    let best = null;
    for (const s of solids ?? []) {
      if (s.wall) continue;
      if (x >= s.x - 2 && x <= s.x + s.w + 2 && s.y >= y) {
        if (best === null || s.y < best) best = s.y;
      }
    }
    return best;
  }

  function drawLockReticle(ctx, target, tNow) {
    const tx = target.x + target.w / 2;
    const ty = target.y + target.h / 2;
    const rad = Math.max(9, Math.min(18, Math.max(target.w, target.h) * 0.48)) + Math.sin(tNow * 14) * 1.1;
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(tNow * 2.6);
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(205,130,255,0.78)';
    ctx.lineWidth = 1.1;
    for (let k = 0; k < 4; k++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(rad - 3.5, -rad);
      ctx.lineTo(rad, -rad);
      ctx.lineTo(rad, -rad + 3.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBomb(ctx, b, x, y, solids, tNow) {
    const cx = x + b.w / 2, cy = y + b.h / 2;
    const flick = Math.floor(b.age * 16) % 2 === 0;

    if (b.hostile && solids) {
      const gy = findGroundBelow(cx, y + b.h, solids);
      if (gy !== null && gy - y < 195) {
        const near = Math.max(0.25, 1 - (gy - y) / 195);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.35 + near * 0.5;
        ctx.strokeStyle = near > 0.72 ? '#ff5d6c' : '#ffd23f';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(cx, gy + 0.5, 12 + (1 - near) * 11, 2.8, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = near > 0.72 ? 'rgba(255,93,108,0.22)' : 'rgba(255,210,63,0.16)';
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = flick ? 'rgba(255,210,63,0.34)' : 'rgba(255,93,108,0.28)';
    ctx.beginPath();
    ctx.arc(cx, cy, 5.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const img = typeof Assets !== 'undefined' && !b.hostile ? Assets.get('weapon_grenade') : null;
    if (img) {
      Render.sprite(img, cx, cy, 6.4, 9.4, {
        anchorX: 0.5, anchorY: 0.5, rotate: b.dist * 0.12,
      });
      // Glowing live fuse spark on top
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = flick ? '#ffffff' : '#ffd23f';
      ctx.beginPath();
      ctx.arc(cx, cy - 4.2, flick ? 1.8 : 1.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    // Hostile ordnance shell with fins & blinking beacon
    const ang = Math.atan2(b.vy, b.vx) - Math.PI / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang * 0.35);
    ctx.fillStyle = '#24293a';
    ctx.strokeStyle = flick ? '#ff5d6c' : '#ff9f45';
    ctx.lineWidth = 0.95;
    // Tail fins
    ctx.beginPath();
    ctx.moveTo(-3.2, -4.2);
    ctx.lineTo(3.2, -4.2);
    ctx.lineTo(1.8, -1.5);
    ctx.lineTo(-1.8, -1.5);
    ctx.closePath();
    ctx.fill();
    // Warhead body
    ctx.beginPath();
    ctx.ellipse(0, 0.5, 3.1, 4.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Blinking core band
    ctx.fillStyle = flick ? '#fff2a0' : '#ff5d6c';
    ctx.fillRect(-2.4, -0.4, 4.8, 1.5);
    ctx.restore();
  }

  function drawWave(ctx, b, x, y, tNow) {
    const dir = Math.sign(b.vx) || 1;
    const baseY = y + b.h;
    const cx = x + b.w / 2;
    const pulse = 0.85 + Math.sin(tNow * 24 + b.age * 18) * 0.15;

    ctx.save();
    ctx.translate(cx, baseY);
    ctx.scale(dir, 1);
    ctx.globalCompositeOperation = 'lighter';

    // Ground contact energy pool
    ctx.globalAlpha = 0.45 * pulse;
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.ellipse(-2, -1, 13, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Outer surging crescent crest
    ctx.globalAlpha = 0.36;
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.quadraticCurveTo(2, -2, 10, -13);
    ctx.quadraticCurveTo(13, -6, 8, 0);
    ctx.closePath();
    ctx.fill();

    // Main sharp shockwave arc
    ctx.globalAlpha = 0.92;
    ctx.strokeStyle = b.color;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-8, -0.8);
    ctx.quadraticCurveTo(3, -3.5, 8.5, -13.5);
    ctx.stroke();

    // Inner crackling secondary crest
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-13, -0.6);
    ctx.quadraticCurveTo(-4, -2.5, 1.5, -8.5);
    ctx.stroke();

    // White-hot leading razor ridge
    ctx.globalAlpha = 0.98;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -1.5);
    ctx.quadraticCurveTo(6.2, -5.2, 8.8, -13);
    ctx.stroke();
    ctx.restore();
  }

  function drawLaser(ctx, b, x, y, tNow) {
    const cx = x + b.w / 2, cy = y + b.h / 2;
    const ang = Math.atan2(b.vy, b.vx);
    const tail = Math.min(38, Math.max(20, b.dist * 0.55));

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    // Wide outer rail bloom
    ctx.globalAlpha = 0.28;
    ctx.strokeStyle = b.color;
    ctx.lineWidth = 7.4;
    ctx.beginPath();
    ctx.moveTo(-tail, 0);
    ctx.lineTo(5, 0);
    ctx.stroke();

    // Mid cyan beam shaft
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = b.color;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-tail * 0.85, 0);
    ctx.lineTo(6.5, 0);
    ctx.stroke();

    // Twin crackling electric filaments along the rail shaft
    ctx.globalAlpha = 0.72;
    ctx.strokeStyle = '#c8fdff';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    const segs = 5;
    for (let s = 0; s <= segs; s++) {
      const px = -tail * 0.75 + (tail * 0.75 + 4) * (s / segs);
      const py = s === 0 || s === segs ? 0 : Math.sin(tNow * 55 + s * 2.3 + b.age * 30) * 2.4;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // White-hot lance core
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(2, -1.6);
    ctx.lineTo(-tail * 0.65, 0);
    ctx.lineTo(2, 1.6);
    ctx.closePath();
    ctx.fill();

    // Tip lens flare star
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(6.5, -3.4); ctx.lineTo(6.5, 3.4);
    ctx.moveTo(3.2, 0); ctx.lineTo(9.8, 0);
    ctx.stroke();
    ctx.restore();
  }

  function drawSeeker(ctx, b, x, y, tNow) {
    const cx = x + b.w / 2, cy = y + b.h / 2;
    const ang = Math.atan2(b.vy, b.vx);
    const flicker = 3.2 + Math.sin(tNow * 65 + b.age * 40) * 1.4;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);

    // Thruster exhaust flame cone
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(179,93,240,0.55)';
    ctx.beginPath();
    ctx.moveTo(-4, -2.2);
    ctx.lineTo(-4 - flicker * 2.1, 0);
    ctx.lineTo(-4, 2.2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(-4, -1.1);
    ctx.lineTo(-4 - flicker, 0);
    ctx.lineTo(-4, 1.1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Swept fins
    ctx.fillStyle = '#7e3cc2';
    ctx.beginPath();
    ctx.moveTo(-4.2, -1.4); ctx.lineTo(-6.2, -3.8); ctx.lineTo(-1.5, -1.4);
    ctx.moveTo(-4.2, 1.4); ctx.lineTo(-6.2, 3.8); ctx.lineTo(-1.5, 1.4);
    ctx.fill();

    // Armored cylindrical rocket fuselage
    ctx.fillStyle = '#e8dcff';
    ctx.beginPath();
    ctx.moveTo(5.6, 0);
    ctx.lineTo(2.4, -2.0);
    ctx.lineTo(-4.2, -1.7);
    ctx.lineTo(-4.2, 1.7);
    ctx.lineTo(2.4, 2.0);
    ctx.closePath();
    ctx.fill();

    // Glowing warhead energy band
    ctx.fillStyle = '#b35df0';
    ctx.fillRect(-1.2, -1.8, 2.2, 3.6);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(3.8, 0, 1.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPlasma(ctx, b, x, y, tNow) {
    const cx = x + b.w / 2, cy = y + b.h / 2;
    const ang = Math.atan2(b.vy, b.vx);
    const r = Math.max(3.1, b.w * 0.72);
    const spin = tNow * 10 + b.age * 8;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // Directional wake tail
    ctx.globalAlpha = 0.34;
    ctx.strokeStyle = b.color;
    ctx.lineWidth = r * 1.45;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(ang) * 10, cy - Math.sin(ang) * 10);
    ctx.lineTo(cx, cy);
    ctx.stroke();

    // Outer plasma glow sphere
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.6, 0, Math.PI * 2);
    ctx.fill();

    // Rotating orbital arc
    ctx.globalAlpha = 0.88;
    ctx.strokeStyle = '#fff0c2';
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.15, spin, spin + Math.PI * 1.15);
    ctx.stroke();

    // White-hot core
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.65, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBolt(ctx, b, x, y, tNow) {
    const cx = x + b.w / 2, cy = y + b.h / 2;
    const ang = Math.atan2(b.vy, b.vx);
    const jig = Math.sin(tNow * 60 + b.age * 42) * 1.8;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Outer voltage bloom
    ctx.globalAlpha = 0.36;
    ctx.strokeStyle = b.color;
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    ctx.moveTo(-11, 0);
    ctx.lineTo(-4, jig);
    ctx.lineTo(0, -jig * 0.8);
    ctx.lineTo(5.5, 0);
    ctx.stroke();

    // Crisp jagged bolt core
    ctx.globalAlpha = 0.96;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.lineTo(-4, jig);
    ctx.lineTo(0, -jig * 0.8);
    ctx.lineTo(5.8, 0);
    ctx.stroke();

    // Star tip glint
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(4.8, 0, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawTurretBolt(ctx, b, x, y, tNow) {
    const cx = x + b.w / 2, cy = y + b.h / 2;
    const ang = Math.atan2(b.vy, b.vx);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.36;
    ctx.strokeStyle = b.color;
    ctx.lineWidth = 3.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(ang) * 9, cy - Math.sin(ang) * 9);
    ctx.lineTo(cx, cy);
    ctx.stroke();

    // High-contrast dark rim + bright warning halo for instant readability
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#240b12';
    ctx.beginPath();
    ctx.arc(cx, cy, 3.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = b.color;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = '#fff2d8';
    ctx.beginPath();
    ctx.arc(cx, cy, 1.5 + Math.sin(tNow * 24) * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPellet(ctx, b, x, y) {
    const cx = x + b.w / 2, cy = y + b.h / 2;
    const ang = Math.atan2(b.vy, b.vx);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.globalCompositeOperation = 'lighter';

    // Fiery ember tail
    ctx.globalAlpha = 0.42;
    ctx.strokeStyle = '#ff6a2a';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.lineTo(1.5, 0);
    ctx.stroke();

    // Hot orange teardrop slug
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.moveTo(4.2, 0);
    ctx.lineTo(0.2, -1.9);
    ctx.lineTo(-3.8, 0);
    ctx.lineTo(0.2, 1.9);
    ctx.closePath();
    ctx.fill();

    // White ember center
    ctx.fillStyle = '#fff9d6';
    ctx.beginPath();
    ctx.arc(1.2, 0, 1.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPistol(ctx, b, x, y) {
    const cx = x + b.w / 2, cy = y + b.h / 2;
    const ang = Math.atan2(b.vy, b.vx);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    // Amber plasma trail ribbon
    ctx.globalAlpha = 0.34;
    ctx.strokeStyle = b.color;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(-15, 0);
    ctx.lineTo(2, 0);
    ctx.stroke();

    // Sleek tapered plasma needle
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.moveTo(5.6, 0);
    ctx.lineTo(0.8, -1.7);
    ctx.lineTo(-6.8, 0);
    ctx.lineTo(0.8, 1.7);
    ctx.closePath();
    ctx.fill();

    // Brilliant white tip core
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(5.2, 0);
    ctx.lineTo(0.8, -0.85);
    ctx.lineTo(-3.0, 0);
    ctx.lineTo(0.8, 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function draw(ctx, alpha = 1, solids = null) {
    const tNow = performance.now() / 1000;
    ctx.save();
    for (const b of list) {
      if (b.kind === 'slash') { drawSlash(ctx, b); continue; }
      const x = b.prevX + (b.x - b.prevX) * alpha;
      const y = b.prevY + (b.y - b.prevY) * alpha;

      if (b.seek && b.lockTarget && b.lockTarget.hp > 0) {
        drawLockReticle(ctx, b.lockTarget, tNow);
      }

      if (b.bomb || b.style === 'bomb') {
        drawBomb(ctx, b, x, y, solids, tNow);
      } else if (b.style === 'wave') {
        drawWave(ctx, b, x, y, tNow);
      } else if (b.style === 'laser') {
        drawLaser(ctx, b, x, y, tNow);
      } else if (b.style === 'seeker') {
        drawSeeker(ctx, b, x, y, tNow);
      } else if (b.style === 'plasma') {
        drawPlasma(ctx, b, x, y, tNow);
      } else if (b.style === 'bolt') {
        drawBolt(ctx, b, x, y, tNow);
      } else if (b.style === 'turret') {
        drawTurretBolt(ctx, b, x, y, tNow);
      } else if (b.style === 'pellet') {
        drawPellet(ctx, b, x, y);
      } else {
        drawPistol(ctx, b, x, y);
      }
    }

    // Crisp 4-point starburst muzzle flashes
    for (const f of flashes) {
      const t = Math.max(0, f.t / f.t0);
      const r = 4.5 + (1 - t) * 7.5;
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = t * 0.55;
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = t * 0.95;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-r * 1.15, 0); ctx.lineTo(r * 1.15, 0);
      ctx.moveTo(0, -r * 0.85); ctx.lineTo(0, r * 0.85);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 2.4 * t + 0.9, 0, Math.PI * 2);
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
