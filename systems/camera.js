/* =============================================================
 * systems/camera.js — smooth-follow HD camera with directional
 * horizontal lookahead, calm vertical deadzone, exponential
 * frame-rate-independent damping, trauma² shake, zoom punch,
 * and render interpolation (prevX/prevY).
 * ============================================================= */
const Camera = (() => {
  let x = 0, y = 0, prevX = 0, prevY = 0;
  let lookX = 0;
  let baseY = 0;
  let baseYInit = false;
  let trauma = 0;
  let shakeTime = 0;
  let shakeMax = 0;
  let shakeDecay = 2.4;
  let zoom = 1;
  let arena = false;

  function reset() {
    x = 0; y = 0; prevX = 0; prevY = 0;
    lookX = 0; baseY = 0; baseYInit = false;
    trauma = 0; shakeMax = 0; shakeTime = 0; shakeDecay = 2.4;
    zoom = 1;
    arena = false;
  }

  function setArena(isBoss) {
    arena = Boolean(isBoss);
  }

  function shake(power, dur = 0.25) {
    if (!Settings.data.screenShake) return;
    const t = Math.min(1, Math.max(0.25, power / 5));
    trauma = Math.min(1, Math.max(trauma, t));
    shakeMax = Math.max(shakeMax, power * 1.15);
    const rate = t / Math.max(0.08, dur || 0.25);
    shakeDecay = trauma > t ? Math.min(shakeDecay, rate) : rate;
  }

  function punchZoom(amount = 0.032) {
    if (!Settings.data.screenShake) return;
    zoom = Math.max(zoom, 1 + Math.min(0.06, amount));
  }

  function update(dt) {
    shakeTime += dt;
    if (trauma > 0) {
      trauma = Math.max(0, trauma - dt * shakeDecay);
      if (trauma === 0) { shakeMax = 0; shakeDecay = 2.4; }
    }
    if (zoom > 1) {
      zoom = 1 + (zoom - 1) * Math.exp(-8 * dt);
      if (zoom - 1 < 0.0005) zoom = 1;
    }
  }

  function follow(target, world, dt) {
    prevX = x;
    prevY = y;

    const F = CONFIG.FEEL || { lookaheadPx: 38, deadzoneY: 18 };
    const wantLook = arena
      ? (target.facing || 1) * F.lookaheadPx * 0.45
      : (target.facing || 1) * F.lookaheadPx * (Math.abs(target.vx || 0) > 12 ? 1 : 0.65);
    lookX += (wantLook - lookX) * (1 - Math.exp(-3.6 * dt));

    const tx = target.x + target.w / 2 + lookX - Render.w / 2;
    const centerY = target.y + target.h / 2;
    if (!baseYInit) {
      baseY = centerY;
      baseYInit = true;
      if (world.h > Render.h) {
        y = Math.max(0, Math.min(centerY - Render.h / 2, world.h - Render.h));
        prevY = y;
      }
    }
    if (Math.abs(centerY - baseY) > F.deadzoneY) {
      baseY = centerY - Math.sign(centerY - baseY) * F.deadzoneY;
    }
    const ty = baseY - Render.h / 2;

    const kx = 1 - Math.exp(-9.0 * dt);
    const ky = 1 - Math.exp(-6.5 * dt);
    x += (tx - x) * kx;
    y += (ty - y) * ky;

    x = world.w > Render.w ? Math.max(0, Math.min(x, world.w - Render.w)) : 0;
    y = world.h > Render.h ? Math.max(0, Math.min(y, world.h - Render.h)) : 0;
  }

  function apply(ctx, alpha = 1) {
    const ix = prevX + (x - prevX) * alpha;
    const iy = prevY + (y - prevY) * alpha;

    if (zoom !== 1) {
      ctx.translate(Render.w / 2, Render.h / 2);
      ctx.scale(zoom, zoom);
      ctx.translate(-Render.w / 2, -Render.h / 2);
    }

    let ox = 0, oy = 0;
    if (trauma > 0 && Settings.data.screenShake) {
      const mag = shakeMax * trauma * trauma;
      ox = (Math.sin(shakeTime * 53.7) * 0.7 + Math.sin(shakeTime * 97.3) * 0.3) * mag;
      oy = (Math.cos(shakeTime * 61.3) * 0.7 + Math.sin(shakeTime * 89.1) * 0.3) * mag;
    }
    ctx.translate(-ix + ox, -iy + oy);
  }

  return {
    reset, setArena, follow, apply, shake, punchZoom, update,
    get x() { return x; },
    get y() { return y; },
    get prevX() { return prevX; },
    get prevY() { return prevY; },
    get zoom() { return zoom; },
    get shaking() { return trauma > 0; },
  };
})();
window.Camera = Camera;
