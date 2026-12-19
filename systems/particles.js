/* =============================================================
 * systems/particles.js — capped HD particle pool (chips, glow
 * orbs, soft smoke puffs, velocity sparks, expanding shockwave
 * rings) with render interpolation and camera frustum culling.
 * ============================================================= */
const Particles = (() => {
  const list = [];
  const cap = () => (CONFIG.FEEL && CONFIG.FEEL.maxParticles) ? CONFIG.FEEL.maxParticles : 280;

  function push(p) {
    const maxN = cap();
    if (list.length >= maxN) {
      // Evict oldest non-ring particle first so big shockwaves finish cleanly
      let idx = 0;
      for (let i = 0; i < list.length; i++) {
        if (list[i].kind !== 'ring') { idx = i; break; }
      }
      list.splice(idx, 1);
    }
    p.prevX = p.x;
    p.prevY = p.y;
    list.push(p);
  }

  function spawn(x, y, vx, vy, life, color, size, grav) {
    push({
      kind: 'rect',
      x, y, vx, vy,
      life, life0: Math.max(0.01, life),
      color, size: size ?? 2, grav: grav ?? 0,
    });
  }

  function glow(x, y, vx, vy, life, color, size = 3, grav = 0) {
    push({
      kind: 'glow',
      x, y, vx, vy,
      life, life0: Math.max(0.01, life),
      color, size, grav,
    });
  }

  function smoke(x, y, vx, vy, life, color = '#9aa4bd', size = 4, grav = -18) {
    push({
      kind: 'smoke',
      x, y, vx, vy,
      life, life0: Math.max(0.01, life),
      color, size, grav,
    });
  }

  function ring(x, y, r0, r1, life, color = '#4fd6e0', lineW = 1.6) {
    push({
      kind: 'ring',
      x, y, vx: 0, vy: 0, grav: 0,
      r0, r1, lineW,
      life, life0: Math.max(0.01, life),
      color, size: r1,
    });
  }

  function burst(x, y, n, color, opts = {}) {
    const speed = opts.speed ?? 90;
    const cols = opts.colors;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.35 + Math.random() * 0.85);
      const col = cols ? cols[i % cols.length] : color;
      if (i % 3 === 0) {
        glow(
          x, y,
          Math.cos(a) * s, Math.sin(a) * s - 16,
          (opts.life ?? 0.48) * (0.65 + Math.random() * 0.6),
          col,
          1.8 + Math.random() * 1.8,
          (opts.grav ?? 190) * 0.5
        );
      } else {
        spawn(
          x, y,
          Math.cos(a) * s, Math.sin(a) * s - 20,
          (opts.life ?? 0.48) * (0.65 + Math.random() * 0.55),
          col,
          Math.random() < 0.35 ? 2.4 : 1.6,
          opts.grav ?? 220
        );
      }
    }
  }

  function puff(x, y, color = 'rgba(205,216,238,0.85)') {
    for (let i = 0; i < 4; i++) {
      smoke(
        x + (Math.random() * 8 - 4), y - 1,
        (Math.random() * 2 - 1) * 28, -(10 + Math.random() * 22),
        0.28 + Math.random() * 0.16,
        color,
        2.2 + Math.random() * 1.6,
        20
      );
    }
  }

  function spark(x, y, color) {
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 55 + Math.random() * 55;
      push({
        kind: 'spark',
        x, y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 0.18 + Math.random() * 0.08,
        life0: 0.24,
        color, size: 1.2, grav: 0,
      });
    }
  }

  // Spinning ejecting brass casing (pistol / shotgun feel)
  function casing(x, y, facing = 1, color = '#ffd23f') {
    push({
      kind: 'rect',
      x, y,
      vx: -facing * (28 + Math.random() * 24),
      vy: -(68 + Math.random() * 28),
      life: 0.42,
      life0: 0.42,
      color,
      size: 1.8,
      grav: 280,
    });
  }

  function update(dt) {
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.prevX = p.x;
      p.prevY = p.y;
      p.life -= dt;
      if (p.life <= 0) {
        list.splice(i, 1);
        continue;
      }
      if (p.kind !== 'ring') {
        p.vy += p.grav * dt;
        if (p.kind === 'smoke') {
          p.vx *= Math.pow(0.25, dt);
          p.vy *= Math.pow(0.45, dt);
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
    }
  }

  function drawOne(ctx, p, alpha) {
    const t = Math.max(0, Math.min(1, p.life / p.life0));
    const px = p.prevX + (p.x - p.prevX) * alpha;
    const py = p.prevY + (p.y - p.prevY) * alpha;

    if (p.kind === 'ring') {
      const prog = 1 - t;
      const ease = 1 - (1 - prog) * (1 - prog);
      const r = p.r0 + (p.r1 - p.r0) * ease;
      ctx.globalAlpha = t * 0.85;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = Math.max(0.5, p.lineW * t);
      ctx.beginPath();
      ctx.arc(px, py, Math.max(0.5, r), 0, Math.PI * 2);
      ctx.stroke();
      return;
    }

    if (p.kind === 'smoke') {
      const r = p.size * (0.9 + (1 - t) * 1.15);
      ctx.globalAlpha = t * 0.34;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (p.kind === 'spark') {
      const len = Math.max(2, Math.hypot(p.vx, p.vy) * 0.045);
      const a = Math.atan2(p.vy, p.vx);
      ctx.globalAlpha = t;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = p.size;
      ctx.beginPath();
      ctx.moveTo(px - Math.cos(a) * len, py - Math.sin(a) * len);
      ctx.lineTo(px + Math.cos(a) * 1.2, py + Math.sin(a) * 1.2);
      ctx.stroke();
      return;
    }

    if (p.kind === 'glow') {
      const prevComp = ctx.globalCompositeOperation;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = t * 0.42;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(px, py, p.size * 1.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = t * 0.95;
      ctx.beginPath();
      ctx.arc(px, py, p.size * 0.65, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = prevComp;
      return;
    }

    // Crisp tumbling debris chip
    ctx.globalAlpha = t;
    ctx.fillStyle = p.color;
    ctx.fillRect(px - p.size * 0.5, py - p.size * 0.5, p.size, p.size);
  }

  function cullAndDraw(ctx, camX, camY, viewW, viewH, alpha = 1) {
    const pad = 32;
    const minX = camX - pad, maxX = camX + viewW + pad;
    const minY = camY - pad, maxY = camY + viewH + pad;
    ctx.save();
    for (const p of list) {
      if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;
      drawOne(ctx, p, alpha);
    }
    ctx.restore();
  }

  function draw(ctx, alpha = 1) {
    cullAndDraw(ctx, Camera.x ?? 0, Camera.y ?? 0, Render.w, Render.h, alpha);
  }

  return {
    spawn, glow, smoke, ring, burst, puff, spark, casing,
    update, draw, cullAndDraw,
    count: () => list.length,
    clear: () => { list.length = 0; },
  };
})();
window.Particles = Particles;
