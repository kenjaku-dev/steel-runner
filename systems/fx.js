/* =============================================================
 * systems/fx.js — full-screen post FX, hitstop, fade-in, toast
 * banners, and world-space floating damage numbers.
 * Scanlines are cached in an offscreen pattern and only drawn
 * when Settings.data.crtOverlay is enabled (off by default in HD).
 * ============================================================= */
const Fx = (() => {
  let hitT = 0;      // damage pulse strength 0..1
  let flashT = 0;    // white flash seconds remaining
  let flashDur = 0.25;
  let hitstopT = 0;  // simulation freeze timer (seconds)
  let fadeT = 0;     // entry fade-in remaining
  let fadeDur = 0.4;
  let vg = null;     // cached vignette gradient
  let scanPat = null;
  let scanTried = false;

  const dmgs = [];   // world-space floating damage numbers
  const toasts = []; // screen-space transient banners

  function hit(power = 1) { hitT = Math.min(1, hitT + 0.48 * power); }
  function flash(dur = 0.25) {
    flashT = Math.max(flashT, dur);
    flashDur = Math.max(0.05, Math.max(flashDur, dur));
  }
  function hitstop(dur = 0.03) {
    hitstopT = Math.max(hitstopT, Math.min(0.09, dur));
  }
  function hitstopActive() {
    return hitstopT > 0;
  }
  function fadeIn(dur = 0.45) {
    fadeDur = Math.max(0.05, dur);
    fadeT = fadeDur;
  }

  function dmg(x, y, amount, color = '#ffd23f') {
    if (typeof Settings !== 'undefined' && Settings.data && !Settings.data.showDmgNums) return;
    if (dmgs.length >= 32) dmgs.shift();
    const val = typeof amount === 'string'
      ? amount
      : (Number.isInteger(amount) ? String(amount) : Number(amount).toFixed(1));
    dmgs.push({
      x: x + (Math.random() * 8 - 4),
      y: y - 4,
      vx: (Math.random() - 0.5) * 18,
      vy: -36 - Math.random() * 14,
      text: val,
      color,
      life: 0.62,
      life0: 0.62,
    });
  }

  function toast(title, sub = '', color = CONFIG.COLORS.primary, dur = 1.6) {
    if (toasts.length >= 3) toasts.shift();
    toasts.push({ title, sub, color, life: dur, life0: dur });
  }

  function update(dt) {
    hitT = Math.max(0, hitT - dt * 2.1);
    flashT = Math.max(0, flashT - dt);
    hitstopT = Math.max(0, hitstopT - dt);
    fadeT = Math.max(0, fadeT - dt);

    for (let i = dmgs.length - 1; i >= 0; i--) {
      const d = dmgs[i];
      d.life -= dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vy += 68 * dt;
      if (d.life <= 0) dmgs.splice(i, 1);
    }

    if (toasts.length > 0) {
      toasts[0].life -= dt;
      if (toasts[0].life <= 0) toasts.shift();
    }
  }

  function drawWorld(ctx) {
    if (!ctx || dmgs.length === 0) return;
    ctx.save();
    for (const d of dmgs) {
      const p = Math.max(0, d.life / d.life0);
      const pop = p > 0.8 ? 1 + (p - 0.8) * 1.8 : 1;
      ctx.globalAlpha = Math.min(1, p * 1.6);
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.scale(pop, pop);
      Render.text(d.text, 0, 0, {
        size: 7.5,
        mono: true,
        color: d.color,
        align: 'center',
        baseline: 'middle',
        shadow: true,
        shadowColor: 'rgba(0,0,0,0.85)',
      });
      ctx.restore();
    }
    ctx.restore();
  }

  function getScanPattern(ctx) {
    if (scanTried) return scanPat;
    scanTried = true;
    if (typeof document === 'undefined' || !document.createElement || typeof ctx.createPattern !== 'function') {
      return null;
    }
    try {
      const c = document.createElement('canvas');
      c.width = 4;
      c.height = 3;
      const g = c.getContext('2d');
      if (!g) return null;
      g.fillStyle = 'rgba(0,0,0,0.12)';
      g.fillRect(0, 0, 4, 1);
      scanPat = ctx.createPattern(c, 'repeat');
    } catch (e) {
      scanPat = null;
    }
    return scanPat;
  }

  function drawToast() {
    if (toasts.length === 0) return;
    const t = toasts[0];
    const p = Math.max(0, Math.min(1, t.life / t.life0));
    const fadeInP = Math.min(1, (1 - p) * 7);
    const fadeOutP = Math.min(1, p * 4);
    const alpha = Math.min(fadeInP, fadeOutP);
    const cx = Render.w / 2;
    const slide = (1 - fadeInP) * -8;
    const y = 38 + slide;
    const w = Math.max(118, Math.min(240, (t.title.length * 7.2) + 34));
    const h = t.sub ? 26 : 18;
    const ctx = Render.ctx;
    ctx.save();
    ctx.globalAlpha = alpha;
    Render.roundBox(cx - w / 2, y, w, h, 6, {
      fill: 'rgba(10, 14, 28, 0.82)',
      border: t.color,
      borderW: 0.85,
      glow: t.color,
      blur: 10,
    });
    Render.text(t.title, cx, y + (t.sub ? 6 : 5), {
      size: 8.5,
      color: t.color,
      align: 'center',
      shadow: true,
    });
    if (t.sub) {
      Render.text(t.sub, cx, y + 16, {
        size: 6,
        color: CONFIG.COLORS.text,
        align: 'center',
      });
    }
    ctx.restore();
  }

  function draw() {
    const ctx = Render.ctx;
    const W = Render.w, H = Render.h;

    // Optional cached CRT scanlines (off by default in HD mode)
    if (typeof Settings !== 'undefined' && Settings.data && Settings.data.crtOverlay) {
      const pat = getScanPattern(ctx);
      if (pat) {
        ctx.fillStyle = pat;
        ctx.fillRect(0, 0, W, H);
      } else {
        ctx.fillStyle = 'rgba(0,0,0,0.08)';
        for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1);
      }
    }

    // Soft cinema vignette (cached radial gradient)
    if (!vg) {
      vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.44, W / 2, H / 2, H * 0.96);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(4,6,14,0.44)');
    }
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    // Smooth radial red damage pulse around screen perimeter
    if (hitT > 0.01) {
      const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.85);
      g.addColorStop(0, 'rgba(255,40,60,0)');
      g.addColorStop(1, 'rgba(255,40,60,' + (hitT * 0.42).toFixed(3) + ')');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

    // Transient banner toast
    drawToast();

    // White impact flash
    if (flashT > 0.005) {
      const a = Math.min(0.85, (flashT / flashDur) * 0.72);
      ctx.fillStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
    }

    // Smooth page-entry fade-in
    if (fadeT > 0.005) {
      const a = Math.min(1, fadeT / fadeDur);
      ctx.fillStyle = 'rgba(6,8,16,' + a.toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
    }
  }

  function reset() {
    hitT = 0;
    flashT = 0;
    hitstopT = 0;
    fadeT = 0;
    dmgs.length = 0;
    toasts.length = 0;
  }

  return {
    hit, flash, hitstop, hitstopActive, fadeIn,
    dmg, toast, update, draw, drawWorld, reset,
  };
})();
window.Fx = Fx;
