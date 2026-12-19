/* =============================================================
 * systems/ui.js — shared HD dark-steel glass UI primitives and
 * pointer hit-testing mapped to logical 480x270 canvas coords.
 * Consistent hierarchy, tokens, and default/hover/active states.
 * ============================================================= */
const UI = (() => {
  function hit(rect) {
    if (!rect || typeof Input === 'undefined' || !Input.pointer) return false;
    const px = Input.pointer.x;
    const py = Input.pointer.y;
    return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
  }

  // Frosted dark-steel card with subtle top glass specular rim
  function panel(x, y, w, h, opts = {}) {
    const r = opts.r ?? 8;
    const C = CONFIG.COLORS;
    Render.roundBox(x, y, w, h, r, {
      fill: opts.fill ?? 'rgba(12, 16, 30, 0.80)',
      border: opts.border ?? C.panelLine,
      borderW: opts.borderW ?? 0.85,
      glow: opts.glow,
      blur: opts.blur ?? 12,
    });
    const ctx = Render.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(x + r, y + 0.6, Math.max(0, w - r * 2), 0.9);
    ctx.restore();
  }

  function pill(x, y, w, h, label, opts = {}) {
    const C = CONFIG.COLORS;
    Render.roundBox(x, y, w, h, h / 2, {
      fill: opts.fill ?? 'rgba(14, 19, 34, 0.82)',
      border: opts.border ?? C.panelLine,
      borderW: opts.borderW ?? 0.65,
      glow: opts.glow,
      blur: opts.blur ?? 6,
    });
    Render.text(label, x + w / 2, y + h / 2 + 0.2, {
      size: opts.size ?? 6.2,
      mono: opts.mono ?? true,
      color: opts.color ?? C.text,
      align: 'center',
      baseline: 'middle',
      weight: opts.weight ?? '700',
    });
  }

  // Interactive button supporting both keyboard selection and pointer hover
  function button(rect, label, opts = {}) {
    const C = CONFIG.COLORS;
    const active = Boolean(opts.active);
    const hovered = Boolean(opts.hovered);
    const lit = active || hovered;
    const accent = opts.accent ?? C.primary;

    Render.roundBox(rect.x, rect.y, rect.w, rect.h, opts.r ?? 5, {
      fill: active
        ? (opts.activeFill ?? 'rgba(54, 44, 18, 0.92)')
        : hovered
          ? 'rgba(30, 38, 62, 0.88)'
          : (opts.fill ?? 'rgba(20, 26, 44, 0.62)'),
      border: active ? accent : hovered ? 'rgba(255,210,63,0.48)' : 'rgba(130,152,200,0.18)',
      borderW: active ? 1.0 : 0.7,
      glow: active ? accent : undefined,
      blur: 8,
    });

    // Left accent indicator bar on focused CTA
    if (active) {
      Render.roundBox(rect.x + 2.5, rect.y + 4, 2.2, rect.h - 8, 1, { fill: accent });
    }

    Render.text(label, rect.x + rect.w / 2 + (active ? 1 : 0), rect.y + rect.h / 2 + 0.3, {
      size: opts.size ?? 8.2,
      color: lit ? (active ? accent : C.text) : C.text,
      align: 'center',
      baseline: 'middle',
      shadow: true,
      weight: active ? '800' : '700',
    });
  }

  // Horizontal progress/health bar with delayed damage trail + top glint
  function progressBar(x, y, w, h, val, max, trail = val, opts = {}) {
    const ratio = max > 0 ? Math.max(0, Math.min(1, val / max)) : 0;
    const trRatio = max > 0 ? Math.max(ratio, Math.min(1, trail / max)) : 0;
    const r = opts.r ?? h / 2;

    Render.roundBox(x, y, w, h, r, {
      fill: opts.bg ?? 'rgba(8, 10, 18, 0.82)',
      border: opts.border ?? 'rgba(130,152,200,0.22)',
      borderW: opts.borderW ?? 0.6,
    });
    if (trRatio > 0.005) {
      Render.roundBox(x + 0.6, y + 0.6, Math.max(1.5, (w - 1.2) * trRatio), h - 1.2, Math.max(0.5, r - 0.5), {
        fill: opts.trailColor ?? 'rgba(255, 224, 130, 0.72)',
      });
    }
    if (ratio > 0.005) {
      Render.roundBox(x + 0.6, y + 0.6, Math.max(1.5, (w - 1.2) * ratio), h - 1.2, Math.max(0.5, r - 0.5), {
        fill: opts.color ?? CONFIG.COLORS.danger,
      });
      const ctx = Render.ctx;
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(x + 1.5, y + 1, Math.max(0, (w - 3) * ratio), Math.max(0.6, h * 0.24));
    }
  }

  function statRow(x, y, w, label, value, color = CONFIG.COLORS.text) {
    Render.text(label, x, y, {
      size: 6.2,
      mono: true,
      color: CONFIG.COLORS.textDim,
    });
    Render.text(String(value), x + w, y, {
      size: 6.6,
      mono: true,
      color,
      align: 'right',
    });
  }

  function hintBar(text) {
    const cx = Render.w / 2;
    const w = Math.max(150, Math.min(Render.w - 20, text.length * 4.05 + 24));
    const h = 13;
    const y = Render.h - 17;
    Render.roundBox(cx - w / 2, y, w, h, h / 2, {
      fill: 'rgba(8, 12, 22, 0.68)',
      border: 'rgba(130,152,200,0.20)',
      borderW: 0.6,
    });
    Render.text(text, cx, y + h / 2 + 0.2, {
      size: 5.8,
      mono: true,
      color: CONFIG.COLORS.textDim,
      align: 'center',
      baseline: 'middle',
    });
  }

  function heartIcon(x, y, size, filled) {
    const img = filled && typeof Assets !== 'undefined' ? Assets.get('heart') : null;
    if (img) {
      Render.sprite(img, x, y, size, size * (91 / 96), { anchorX: 0, anchorY: 0 });
      return;
    }
    const ctx = Render.ctx;
    ctx.save();
    ctx.fillStyle = filled ? CONFIG.COLORS.danger : 'rgba(60, 70, 96, 0.45)';
    const cx = x + size / 2;
    const cy = y + size / 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy + size * 0.42);
    ctx.bezierCurveTo(x - size * 0.1, cy + size * 0.05, x, y - size * 0.08, cx, y + size * 0.24);
    ctx.bezierCurveTo(x + size, y - size * 0.08, x + size * 1.1, cy + size * 0.05, cx, cy + size * 0.42);
    ctx.fill();
    ctx.restore();
  }

  return { hit, panel, pill, button, progressBar, statRow, hintBar, heartIcon };
})();
window.UI = UI;
