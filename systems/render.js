/* =============================================================
 * systems/render.js — HD canvas init, DPR-aware 16:9 scaling, and
 * crisp drawing primitives. Logical viewport remains 480x270 while
 * the backing buffer renders in native HD (1280x720..1920x1080).
 * ============================================================= */
const Render = (() => {
  let canvas, ctx, W, H;
  let scaleX = 1, scaleY = 1;

  function init(c) {
    canvas = c;
    ctx = canvas.getContext('2d');
    W = CONFIG.CANVAS.width;
    H = CONFIG.CANVAS.height;
    resize();
    window.addEventListener('resize', resize);
  }

  // Largest 16:9 viewport fit reserving room for the DOM #weaponbar dock.
  function resize() {
    if (!canvas) return;
    const R = CONFIG.RENDER;
    let reserve = 12;
    const bar = document.getElementById('weaponbar');
    if (bar && bar.classList.contains('on')) {
      reserve = (Number(bar.offsetHeight) || 48) + 24;
    }
    const availW = Math.max(320, window.innerWidth - 16);
    const availH = Math.max(180, window.innerHeight - reserve);
    const cssW = Math.floor(Math.min(availW, availH * (W / H)));
    const cssH = Math.floor(cssW * (H / W));
    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';

    const dpr = Math.min(window.devicePixelRatio || 1, R.maxDpr);
    const targetW = Math.min(R.maxWidth, Math.max(R.minWidth, Math.round(cssW * dpr)));
    const targetH = Math.min(R.maxHeight, Math.round(targetW * (H / W)));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    scaleX = canvas.width / W;
    scaleY = canvas.height / H;
    applySmoothing();
  }

  function applySmoothing() {
    if (!ctx) return;
    ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
  }

  // Reset transform cleanly every frame so logical 480x270 coords map to HD.
  function beginFrame() {
    if (!ctx) return;
    if (typeof ctx.setTransform === 'function') {
      ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    }
    applySmoothing();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function clear(color = CONFIG.COLORS.bg) {
    beginFrame();
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, W, H);
  }

  function text(str, x, y, opts = {}) {
    const size = opts.size ?? CONFIG.UI.sizeItem;
    const weight = opts.weight ?? '700';
    const font = opts.mono ? CONFIG.UI.fontMono : (opts.font ?? CONFIG.UI.font);
    ctx.font = weight + ' ' + size + 'px ' + font;
    ctx.textAlign = opts.align ?? 'left';
    ctx.textBaseline = opts.baseline ?? 'top';
    const tx = opts.snap ? Math.round(x) : x;
    const ty = opts.snap ? Math.round(y) : y;
    if (opts.shadow) {
      ctx.fillStyle = opts.shadowColor ?? 'rgba(0,0,0,0.68)';
      ctx.fillText(str, tx + (opts.shadowX ?? 0.6), ty + (opts.shadowY ?? 0.9));
    }
    ctx.fillStyle = opts.color ?? CONFIG.COLORS.text;
    ctx.fillText(str, tx, ty);
  }

  function glowText(str, x, y, opts = {}) {
    ctx.save();
    if ('shadowBlur' in ctx) {
      ctx.shadowColor = opts.glow ?? opts.color ?? CONFIG.COLORS.primary;
      ctx.shadowBlur = opts.blur ?? 8;
    }
    text(str, x, y, opts);
    ctx.restore();
  }

  function box(x, y, w, h, opts = {}) {
    if (opts.fill) {
      ctx.fillStyle = opts.fill;
      ctx.fillRect(x, y, w, h);
    }
    if (opts.border) {
      ctx.strokeStyle = opts.border;
      ctx.lineWidth = opts.borderW ?? 0.8;
      ctx.strokeRect(x, y, w, h);
    }
  }

  function roundPath(x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, w, h, rr);
      return;
    }
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  function roundBox(x, y, w, h, r = 4, opts = {}) {
    ctx.save();
    if (opts.glow && 'shadowBlur' in ctx) {
      ctx.shadowColor = opts.glow;
      ctx.shadowBlur = opts.blur ?? 8;
    }
    roundPath(x, y, w, h, r);
    if (opts.fill) {
      ctx.fillStyle = opts.fill;
      ctx.fill();
    }
    ctx.restore();
    if (opts.border) {
      ctx.save();
      roundPath(x, y, w, h, r);
      ctx.strokeStyle = opts.border;
      ctx.lineWidth = opts.borderW ?? 0.75;
      ctx.stroke();
      ctx.restore();
    }
  }

  function line(x1, y1, x2, y2, opts = {}) {
    ctx.save();
    ctx.strokeStyle = opts.color ?? CONFIG.COLORS.text;
    ctx.lineWidth = opts.w ?? 1;
    if (opts.cap) ctx.lineCap = opts.cap;
    if (opts.dash && typeof ctx.setLineDash === 'function') ctx.setLineDash(opts.dash);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();
  }

  function circle(x, y, r, opts = {}) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
    if (opts.fill) {
      ctx.fillStyle = opts.fill;
      ctx.fill();
    }
    if (opts.border) {
      ctx.strokeStyle = opts.border;
      ctx.lineWidth = opts.borderW ?? 1;
      ctx.stroke();
    }
    ctx.restore();
  }

  function sprite(img, x, y, w, h, opts = {}) {
    if (!img) return false;
    ctx.save();
    if (opts.alpha !== undefined) ctx.globalAlpha *= opts.alpha;
    const ax = opts.anchorX ?? 0;
    const ay = opts.anchorY ?? 0;
    ctx.translate(x, y);
    if (opts.rotate) ctx.rotate(opts.rotate);
    if (opts.flipX || opts.scaleX || opts.scaleY) {
      ctx.scale((opts.flipX ? -1 : 1) * (opts.scaleX ?? 1), opts.scaleY ?? 1);
    }
    ctx.drawImage(img, -w * ax, -h * ay, w, h);
    ctx.restore();
    return true;
  }

  return {
    init, resize, beginFrame, clear, text, glowText, box, roundBox, line, circle, sprite,
    get ctx() { return ctx; },
    get w() { return W; },
    get h() { return H; },
    get pixelScale() { return scaleX || 1; },
  };
})();
window.Render = Render;
