/* =============================================================
 * systems/backdrop.js — HD parallax backdrops combining mirrored
 * seamless Nano Banana 1280x720 scenes with atmospheric horizon
 * glazes, subtle procedural mid-ground motion (aurora, sunbeams,
 * lightning, pylons, magma), and soft glowing drifting motes.
 * Falls back gracefully to procedural HD gradients in Node or
 * before an image finishes loading.
 * ============================================================= */
const Backdrop = (() => {
  const W = () => Render.w;
  const H = () => Render.h;
  const h1 = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

  const grads = {};
  function sky(top, bottom) {
    const key = top + bottom;
    if (!grads[key]) {
      const g = Render.ctx.createLinearGradient(0, 0, 0, H());
      g.addColorStop(0, top);
      g.addColorStop(1, bottom);
      grads[key] = g;
    }
    return grads[key];
  }

  // Palette & parallax metadata per world
  const META = {
    grass:   { top: '#0c1d16', bot: '#153424', haze: 'rgba(12,28,20,0.34)', rate: 0.12, motes: ['#74f09a', '#d7ffd7'], rise: -5, drift: 7, n: 18 },
    desert:  { top: '#231407', bot: '#4a2c0b', haze: 'rgba(32,18,6,0.28)',  rate: 0.12, motes: ['#ffd27a', '#d8a448'], rise: -2, drift: 22, n: 18 },
    mine:    { top: '#0b0c1c', bot: '#1e193d', haze: 'rgba(10,12,28,0.30)', rate: 0.10, motes: ['#4fd6e0', '#b87cff'], rise: -4, drift: -4, n: 16 },
    factory: { top: '#11121a', bot: '#24202b', haze: 'rgba(16,14,20,0.32)', rate: 0.13, motes: ['#ff9f45', '#ffd23f'], rise: -15, drift: 3, n: 18 },
    boss:    { top: '#160910', bot: '#340f1a', haze: 'rgba(18,8,14,0.30)',  rate: 0.08, motes: ['#ff5d6c', '#ff9f45'], rise: -18, drift: 5, n: 20 },
    jungle:  { top: '#08170d', bot: '#123820', haze: 'rgba(8,22,12,0.32)',  rate: 0.12, motes: ['#6cf08e', '#fff08a', '#7ff0f6'], rise: -5, drift: 8, n: 20 },
    ice:     { top: '#0a1628', bot: '#1d3454', haze: 'rgba(10,20,36,0.26)', rate: 0.11, motes: ['#e5f6ff', '#9be2f8'], rise: 14, drift: -7, n: 28 },
    sky:     { top: '#102148', bot: '#2e4e8e', haze: 'rgba(14,24,52,0.22)', rate: 0.10, motes: ['#ffffff', '#cce8ff'], rise: 2, drift: 28, n: 14 },
    volcano: { top: '#1c0806', bot: '#46150c', haze: 'rgba(24,8,6,0.28)',   rate: 0.11, motes: ['#ff8a3d', '#ff5d6c', '#ffd23f'], rise: -30, drift: 6, n: 24 },
    core:    { top: '#110716', bot: '#2c1128', haze: 'rgba(16,8,20,0.30)',  rate: 0.09, motes: ['#ff5d8c', '#b86dff', '#6ef0ff'], rise: -10, drift: 5, n: 20 },
  };

  function drawMirroredImage(ctx, img, scrollX, viewW, viewH) {
    const iw = img.naturalWidth || img.width || 1280;
    const ih = img.naturalHeight || img.height || 720;
    const tileW = (iw / ih) * viewH;
    const firstTile = Math.floor(scrollX / tileW);
    const off = scrollX - firstTile * tileW;
    for (let k = 0; k * tileW - off < viewW; k++) {
      const x = k * tileW - off;
      const flip = ((firstTile + k) & 1) === 1;
      ctx.save();
      if (flip) {
        ctx.translate(x + tileW, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(img, 0, 0, tileW + 0.6, viewH);
      } else {
        ctx.drawImage(img, x, 0, tileW + 0.6, viewH);
      }
      ctx.restore();
    }
  }

  function atmosphericOverlays(ctx, theme, t) {
    if (theme === 'boss') {
      const ph = t % 4.1;
      if (ph < 0.14) {
        ctx.fillStyle = 'rgba(235,242,255,' + (ph < 0.05 ? 0.12 : 0.05) + ')';
        ctx.fillRect(0, 0, W(), H());
      }
    } else if (theme === 'ice') {
      for (let b = 0; b < 2; b++) {
        const yb = 24 + b * 22 + Math.sin(t * 0.7 + b * 2) * 8;
        ctx.fillStyle = b === 0 ? 'rgba(110,245,210,0.06)' : 'rgba(165,135,255,0.05)';
        ctx.fillRect(0, yb, W(), 16);
      }
    } else if (theme === 'jungle') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(195,255,155,0.04)';
      for (let i = 0; i < 4; i++) {
        const sx = 55 + i * 115 + Math.sin(t * 0.55 + i) * 10;
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx + 26, 0);
        ctx.lineTo(sx + 58, H());
        ctx.lineTo(sx + 20, H());
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    } else if (theme === 'core') {
      const pulse = 0.04 + 0.04 * Math.sin(t * 2.4);
      ctx.fillStyle = 'rgba(255,80,140,' + pulse.toFixed(3) + ')';
      ctx.fillRect(0, 0, W(), H());
    } else if (theme === 'volcano') {
      const g = ctx.createLinearGradient(0, H() - 60, 0, H());
      g.addColorStop(0, 'rgba(255,110,30,0)');
      g.addColorStop(1, 'rgba(255,100,25,' + (0.12 + 0.06 * Math.sin(t * 2.6)).toFixed(3) + ')');
      ctx.fillStyle = g;
      ctx.fillRect(0, H() - 60, W(), 60);
    } else if (theme === 'sky') {
      ctx.fillStyle = 'rgba(225,240,255,0.09)';
      for (let i = 0; i < 6; i++) {
        const wx = ((h1(i * 3.3) * W() * 2 - t * 62) % (W() + 80) + W() + 80) % (W() + 80) - 40;
        ctx.fillRect(wx, 34 + i * 32, 34 + (i % 3) * 14, 0.9);
      }
    }
  }

  function drawFallbackHumps(ctx, yBase, spacing, minH, maxH, color, off, seed) {
    ctx.fillStyle = color;
    const start = Math.floor(off / spacing) - 1;
    for (let i = start; i < start + Math.ceil(W() / spacing) + 2; i++) {
      const hx = i * spacing - off;
      const hw = spacing * (0.65 + h1(seed + i) * 0.45);
      const hh = minH + h1(seed * 7 + i) * (maxH - minH);
      ctx.beginPath();
      ctx.moveTo(hx, yBase);
      ctx.quadraticCurveTo(hx + hw * 0.5, yBase - hh * 1.4, hx + hw, yBase);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawMotes(ctx, M, camX, t) {
    const span = W() + 40;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < M.n; i++) {
      const mx = ((h1(i * 3.7) * span - camX * 0.24 - t * M.drift) % span + span) % span - 20;
      const my = ((h1(i * 9.1) * H() + t * M.rise) % H() + H()) % H();
      const r = h1(i * 5.3) < 0.35 ? 1.7 : 0.95;
      ctx.globalAlpha = 0.28 + 0.38 * (0.5 + 0.5 * Math.sin(t * 2.8 + i * 1.9));
      ctx.fillStyle = M.motes[i % M.motes.length];
      ctx.beginPath();
      ctx.arc(mx, my, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function draw(theme, camX = 0, camY = 0, t = 0) {
    const ctx = Render.ctx;
    const M = META[theme] ?? META.grass;
    const bgImg = typeof Assets !== 'undefined' ? Assets.get('bg_' + theme) : null;

    if (bgImg) {
      drawMirroredImage(ctx, bgImg, camX * M.rate, W(), H());
      // Soft lower glaze keeps foreground platforms & actors crisp in high contrast
      const haze = ctx.createLinearGradient(0, 0, 0, H());
      haze.addColorStop(0, 'rgba(6,8,16,0.10)');
      haze.addColorStop(0.55, M.haze);
      haze.addColorStop(1, 'rgba(6,8,16,0.42)');
      ctx.fillStyle = haze;
      ctx.fillRect(0, 0, W(), H());
    } else {
      ctx.fillStyle = sky(M.top, M.bot);
      ctx.fillRect(0, 0, W(), H());
      drawFallbackHumps(ctx, 224, 140, 28, 60, 'rgba(0,0,0,0.28)', camX * 0.14, 3);
      drawFallbackHumps(ctx, 246, 95, 16, 36, 'rgba(0,0,0,0.38)', camX * 0.32, 9);
    }

    atmosphericOverlays(ctx, theme, t);
    drawMotes(ctx, M, camX, t);
  }

  return { draw, META };
})();
window.Backdrop = Backdrop;
