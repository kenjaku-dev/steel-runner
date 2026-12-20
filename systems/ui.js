/* =============================================================
 * systems/ui.js — Steel Runner HD Dark-Steel Glass UI Kit.
 * Follows concentric radii, single filled primary CTA hierarchy,
 * vector icons (never inconsistent emoji), rounded keyboard
 * keycaps in hintBar(), clear ON/OFF toggle switches, and clean
 * subtle sci-fi corner tech brackets.
 * ============================================================= */
const UI = (() => {
  function hit(rect) {
    if (!rect || typeof Input === 'undefined' || !Input.pointer) return false;
    const px = Input.pointer.x;
    const py = Input.pointer.y;
    return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
  }

  // Optional subtle corner tech brackets for hero/modal steel panels
  function drawBrackets(ctx, x, y, w, h, color = 'rgba(255,210,63,0.42)', len = 6) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.05;
    ctx.lineCap = 'round';
    ctx.beginPath();
    // top-left
    ctx.moveTo(x + 1, y + len); ctx.lineTo(x + 1, y + 1); ctx.lineTo(x + len, y + 1);
    // top-right
    ctx.moveTo(x + w - len, y + 1); ctx.lineTo(x + w - 1, y + 1); ctx.lineTo(x + w - 1, y + len);
    // bottom-left
    ctx.moveTo(x + 1, y + h - len); ctx.lineTo(x + 1, y + h - 1); ctx.lineTo(x + len, y + h - 1);
    // bottom-right
    ctx.moveTo(x + w - len, y + h - 1); ctx.lineTo(x + w - 1, y + h - 1); ctx.lineTo(x + w - 1, y + h - len);
    ctx.stroke();
    ctx.restore();
  }

  // Layered dark-steel glass card with subtle top specular rim & optional brackets
  function panel(x, y, w, h, opts = {}) {
    const r = opts.r ?? 10;
    const C = CONFIG.COLORS;
    const ctx = Render.ctx;

    // Grounded soft elevation shadow
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    if (typeof ctx.roundRect === 'function') {
      ctx.beginPath();
      ctx.roundRect(x + 0.5, y + 2.5, w, h, r);
      ctx.fill();
    } else {
      ctx.fillRect(x + 0.5, y + 2.5, w, h);
    }
    ctx.restore();

    let fillVal = opts.fill;
    if (!fillVal && typeof ctx.createLinearGradient === 'function') {
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, 'rgba(18, 24, 42, 0.88)');
      g.addColorStop(1, 'rgba(9, 12, 22, 0.92)');
      fillVal = g;
    }

    Render.roundBox(x, y, w, h, r, {
      fill: fillVal ?? 'rgba(12, 16, 30, 0.86)',
      border: opts.border ?? 'rgba(148, 172, 220, 0.24)',
      borderW: opts.borderW ?? 0.85,
      glow: opts.glow,
      blur: opts.blur ?? 12,
    });

    // Subtle inner top glass highlight edge
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    ctx.fillRect(x + r, y + 0.7, Math.max(0, w - r * 2), 0.9);
    ctx.restore();

    if (opts.bracket) {
      drawBrackets(ctx, x + 2.2, y + 2.2, w - 4.4, h - 4.4, opts.bracketColor ?? 'rgba(255,210,63,0.42)', 6);
    }
  }

  function pill(x, y, w, h, label, opts = {}) {
    const C = CONFIG.COLORS;
    Render.roundBox(x, y, w, h, h / 2, {
      fill: opts.fill ?? 'rgba(14, 19, 34, 0.84)',
      border: opts.border ?? 'rgba(148,172,220,0.24)',
      borderW: opts.borderW ?? 0.65,
      glow: opts.glow,
      blur: opts.blur ?? 6,
    });
    Render.text(label, x + w / 2, y + h / 2 + 0.25, {
      size: opts.size ?? 6.0,
      mono: opts.mono ?? true,
      color: opts.color ?? C.text,
      align: 'center',
      baseline: 'middle',
      weight: opts.weight ?? '700',
    });
  }

  // Interactive button with clear primary vs secondary vs danger hierarchy
  function button(rect, label, opts = {}) {
    const C = CONFIG.COLORS;
    const ctx = Render.ctx;
    const active = Boolean(opts.active);
    const hovered = Boolean(opts.hovered);
    const primary = Boolean(opts.primary);
    const accent = opts.accent ?? C.primary;
    const r = opts.r ?? 6;

    if (primary) {
      // Single filled primary CTA per view — unmistakable focal point
      Render.roundBox(rect.x, rect.y, rect.w, rect.h, r, {
        fill: active || hovered ? accent : 'rgba(255,210,63,0.88)',
        border: active || hovered ? '#fff5c8' : 'rgba(255,245,200,0.45)',
        borderW: active ? 1.15 : 0.75,
        glow: active ? accent : undefined,
        blur: active ? 11 : 6,
      });
      // Crisp inner top bevel highlight
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.26)';
      ctx.fillRect(rect.x + 5, rect.y + 0.9, Math.max(0, rect.w - 10), 1.0);
      ctx.restore();

      const textCol = opts.primaryText ?? '#0a0c16';
      if (opts.chevron) {
        // Optically centered play triangle on left side
        const tx = rect.x + 12.5;
        const ty = rect.y + rect.h / 2;
        ctx.save();
        ctx.fillStyle = textCol;
        ctx.beginPath();
        ctx.moveTo(tx - 2.2, ty - 3.0);
        ctx.lineTo(tx + 3.2, ty);
        ctx.lineTo(tx - 2.2, ty + 3.0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      Render.text(label, rect.x + rect.w / 2 + (opts.chevron ? 2.5 : 0), rect.y + rect.h / 2 + 0.3, {
        size: opts.size ?? 8.2,
        color: textCol,
        align: 'center',
        baseline: 'middle',
        weight: '800',
      });
      return;
    }

    // Secondary / neutral glass button
    Render.roundBox(rect.x, rect.y, rect.w, rect.h, r, {
      fill: active
        ? (opts.activeFill ?? 'rgba(42, 48, 72, 0.92)')
        : hovered
          ? 'rgba(32, 39, 64, 0.88)'
          : (opts.fill ?? 'rgba(18, 24, 42, 0.64)'),
      border: active ? accent : hovered ? 'rgba(210,224,250,0.42)' : 'rgba(130,152,200,0.20)',
      borderW: active ? 1.0 : 0.7,
      glow: active ? accent : undefined,
      blur: 7,
    });

    if (active) {
      Render.roundBox(rect.x + 3, rect.y + 4.5, 2.2, rect.h - 9, 1, { fill: accent });
    }

    Render.text(label, rect.x + rect.w / 2 + (active ? 1.2 : 0), rect.y + rect.h / 2 + 0.3, {
      size: opts.size ?? 8.0,
      color: active ? accent : (hovered ? '#ffffff' : C.text),
      align: 'center',
      baseline: 'middle',
      shadow: true,
      weight: active ? '800' : '600',
    });
  }

  // Clear ON/OFF pill toggle switch (position + label + color, never color alone)
  function toggleSwitch(x, y, on, active = false) {
    const C = CONFIG.COLORS;
    const w = 32, h = 11;
    Render.roundBox(x, y, w, h, h / 2, {
      fill: on ? (active ? '#46cf78' : '#1f8a4c') : 'rgba(34, 40, 58, 0.92)',
      border: active ? '#eafff0' : (on ? 'rgba(130,242,165,0.68)' : 'rgba(130,152,200,0.28)'),
      borderW: active ? 0.9 : 0.65,
    });
    const knobX = on ? x + w - h + 1.5 : x + 1.5;
    Render.circle(knobX + (h - 3) / 2, y + h / 2, (h - 3) / 2, {
      fill: on ? '#ffffff' : '#8b96b2',
    });
    Render.text(on ? 'ON' : 'OFF', on ? x + 10.5 : x + w - 10.5, y + h / 2 + 0.3, {
      size: 4.6,
      mono: true,
      color: on ? (active ? '#051f10' : '#f4fff8') : C.textDim,
      align: 'center',
      baseline: 'middle',
      weight: '800',
    });
  }

  // Vector speaker icon mute button (clean across all OS fonts, zero emoji drift)
  function muteButton(rect) {
    const C = CONFIG.COLORS;
    const ctx = Render.ctx;
    const muted = typeof Sound !== 'undefined' && Sound.isMuted && Sound.isMuted();
    const hov = hit(rect);

    Render.roundBox(rect.x, rect.y, rect.w, rect.h, rect.h / 2, {
      fill: hov ? 'rgba(34, 42, 68, 0.92)' : 'rgba(12, 16, 28, 0.82)',
      border: muted ? 'rgba(255,93,108,0.55)' : (hov ? C.primary : 'rgba(148,172,220,0.28)'),
      borderW: 0.75,
    });

    const sx = rect.x + 8.5;
    const sy = rect.y + rect.h / 2;
    const col = muted ? C.danger : C.secondary;
    ctx.save();
    ctx.fillStyle = col;
    ctx.strokeStyle = col;
    ctx.lineWidth = 0.95;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx - 3, sy - 1.5);
    ctx.lineTo(sx - 1.2, sy - 1.5);
    ctx.lineTo(sx + 1.0, sy - 3.3);
    ctx.lineTo(sx + 1.0, sy + 3.3);
    ctx.lineTo(sx - 1.2, sy + 1.5);
    ctx.lineTo(sx - 3, sy + 1.5);
    ctx.closePath();
    ctx.fill();
    if (muted) {
      ctx.beginPath();
      ctx.moveTo(sx + 2.6, sy - 1.8); ctx.lineTo(sx + 5.6, sy + 1.8);
      ctx.moveTo(sx + 5.6, sy - 1.8); ctx.lineTo(sx + 2.6, sy + 1.8);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(sx + 1.2, sy, 2.4, -0.75, 0.75);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx + 1.2, sy, 4.2, -0.7, 0.7);
      ctx.stroke();
    }
    ctx.restore();

    Render.text(muted ? 'OFF' : 'SND', rect.x + rect.w - 5.5, sy + 0.3, {
      size: 4.9,
      mono: true,
      color: muted ? C.danger : C.text,
      align: 'right',
      baseline: 'middle',
      weight: '700',
    });
  }

  // Horizontal progress/health bar with delayed damage trail + crisp bevel glint
  function progressBar(x, y, w, h, val, max, trail = val, opts = {}) {
    const ratio = max > 0 ? Math.max(0, Math.min(1, val / max)) : 0;
    const trRatio = max > 0 ? Math.max(ratio, Math.min(1, trail / max)) : 0;
    const r = opts.r ?? h / 2;

    Render.roundBox(x, y, w, h, r, {
      fill: opts.bg ?? 'rgba(6, 9, 16, 0.88)',
      border: opts.border ?? 'rgba(130,152,200,0.24)',
      borderW: opts.borderW ?? 0.65,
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
      size: 5.9,
      mono: true,
      color: CONFIG.COLORS.textDim,
    });
    Render.text(String(value), x + w, y, {
      size: 6.4,
      mono: true,
      color,
      align: 'right',
    });
  }

  // Modern keycap hint bar: parses groups separated by 2+ spaces into rounded keycaps
  function hintBar(text) {
    const cx = Render.w / 2;
    const h = 14;
    const y = Render.h - 17.5;
    const groups = String(text).split(/\s{2,}/).filter(Boolean);
    const items = groups.map((g) => {
      const sp = g.indexOf(' ');
      if (sp > 0) return { key: g.slice(0, sp), label: g.slice(sp + 1) };
      return { key: '', label: g };
    });

    const gap = 8.5;
    let totalW = 0;
    const widths = items.map((it) => {
      const kw = it.key ? Math.max(12, it.key.length * 3.1 + 5.5) : 0;
      const lw = it.label ? it.label.length * 3.25 : 0;
      const w = kw + (kw && lw ? 3 : 0) + lw;
      totalW += w;
      return { kw, lw, w };
    });
    totalW += Math.max(0, items.length - 1) * gap;
    const pillW = Math.min(Render.w - 16, totalW + 18);

    Render.roundBox(cx - pillW / 2, y, pillW, h, h / 2, {
      fill: 'rgba(8, 12, 22, 0.78)',
      border: 'rgba(130,152,200,0.22)',
      borderW: 0.65,
    });

    let x = cx - totalW / 2;
    items.forEach((it, idx) => {
      const m = widths[idx];
      if (it.key) {
        Render.roundBox(x, y + 2.5, m.kw, 9, 2.2, {
          fill: 'rgba(34, 42, 66, 0.92)',
          border: 'rgba(165, 185, 225, 0.34)',
          borderW: 0.6,
        });
        Render.text(it.key, x + m.kw / 2, y + 7.2, {
          size: 4.6,
          mono: true,
          color: '#e8eeff',
          align: 'center',
          baseline: 'middle',
          weight: '700',
        });
        x += m.kw + (it.label ? 3 : 0);
      }
      if (it.label) {
        Render.text(it.label, x, y + 7.2, {
          size: 4.8,
          mono: true,
          color: CONFIG.COLORS.textDim,
          align: 'left',
          baseline: 'middle',
          weight: '600',
        });
        x += m.lw;
      }
      x += gap;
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

  return {
    hit, drawBrackets, panel, pill, button, toggleSwitch, muteButton,
    progressBar, statRow, hintBar, heartIcon,
  };
})();
window.UI = UI;
