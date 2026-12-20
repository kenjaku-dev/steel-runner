/* =============================================================
 * screens/screen.menu.js — MAIN MENU + LEVEL SELECT (1-10).
 * Full HD Nano Banana bg_menu vista, floating embers, frosted
 * action card preserving exact keyboard index order:
 *   [CONTINUE L{n}?, START, SETTINGS, LEVEL SELECT]
 * Press 'L' or click LEVEL SELECT to open the 5x2 world grid;
 * launching from it uses ?from=select so CONTINUE stays clean.
 * ============================================================= */
const ScreenMenu = (() => {
  let items = [];
  let sel = 0;
  let showLevels = false;
  let lvlSel = 0;
  let t = 0;
  let embers = [];

  function buildItems() {
    const prog = LevelLoader.progress();
    const list = [];
    if (prog > 1) {
      list.push({
        label: 'CONTINUE  L' + prog,
        accent: CONFIG.COLORS.success,
        action: () => { location.href = 'levels/level' + prog + '.html'; },
      });
    }
    list.push(
      { label: 'START GAME', accent: CONFIG.COLORS.primary, action: () => { location.href = 'levels/level1.html'; } },
      { label: 'SETTINGS', accent: CONFIG.COLORS.secondary, action: () => Game.switchTo('settings') },
      { label: 'LEVEL SELECT', accent: CONFIG.COLORS.primary, action: () => openLevels() },
    );
    items = list;
  }

  function openLevels() {
    showLevels = true;
    lvlSel = Math.max(0, Math.min(9, LevelLoader.progress() - 1));
    if (typeof Assets !== 'undefined' && Assets.preload) {
      Assets.preload(LevelLoader.CATALOG.map((c) => 'bg_' + c.theme));
    }
  }

  function enter() {
    buildItems();
    sel = 0;
    showLevels = false;
    t = 0;
    Sound.stopMusic();
    HUD.showWeaponBar(false);
    Fx.reset();
    Fx.fadeIn(0.35);
    if (typeof Assets !== 'undefined' && Assets.preload) {
      Assets.preload(['bg_menu', 'player']);
    }
    embers = [];
    for (let i = 0; i < 28; i++) {
      embers.push({
        x: Math.random() * Render.w,
        y: Math.random() * Render.h,
        r: 0.7 + Math.random() * 1.4,
        vx: -4 + Math.random() * 8,
        vy: -8 - Math.random() * 14,
        ph: Math.random() * Math.PI * 2,
        c: i % 3 === 0 ? CONFIG.COLORS.secondary : CONFIG.COLORS.primary,
      });
    }
  }

  function drawScene(ctx, tNow) {
    const bg = typeof Assets !== 'undefined' ? Assets.get('bg_menu') : null;
    if (bg) {
      const drift = Math.sin(tNow * 0.14) * 14;
      const scale = 1.07;
      const dw = Render.w * scale;
      const dh = Render.h * scale;
      ctx.drawImage(bg, (Render.w - dw) / 2 + drift, (Render.h - dh) / 2, dw, dh);
      // atmospheric depth glaze for crisp UI contrast
      const g = ctx.createLinearGradient(0, 0, 0, Render.h);
      g.addColorStop(0, 'rgba(6, 9, 20, 0.36)');
      g.addColorStop(0.55, 'rgba(8, 12, 26, 0.42)');
      g.addColorStop(1, 'rgba(6, 8, 18, 0.78)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, Render.w, Render.h);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, Render.h);
      g.addColorStop(0, '#090c1c');
      g.addColorStop(1, '#1a153a');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, Render.w, Render.h);
    }

    // Subtle rising glowing embers
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const e of embers) {
      ctx.globalAlpha = 0.28 + 0.32 * (0.5 + 0.5 * Math.sin(tNow * 2.5 + e.ph));
      ctx.fillStyle = e.c;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function levelCardRect(idx) {
    const col = idx % 5;
    const row = Math.floor(idx / 5);
    const cw = 76;
    const ch = 64;
    const gx = 9;
    const gy = 10;
    const totalW = cw * 5 + gx * 4;
    const startX = Render.w / 2 - totalW / 2;
    const startY = 74;
    return { x: startX + col * (cw + gx), y: startY + row * (ch + gy), w: cw, h: ch };
  }

  function itemRect(i) {
    const w = 166;
    const h = 21;
    const gap = 5;
    const totalH = items.length * h + (items.length - 1) * gap;
    const y0 = 128 + (92 - totalH) / 2;
    return { x: Render.w / 2 - w / 2, y: y0 + i * (h + gap), w, h };
  }

  function closeModalRect() {
    return { x: Render.w - 50, y: 31, w: 18, h: 16 };
  }

  function update(dt) {
    t += dt;
    Fx.update(dt);
    for (const e of embers) {
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (e.y < -6) { e.y = Render.h + 6; e.x = Math.random() * Render.w; }
      if (e.x < -6) e.x = Render.w + 6;
      if (e.x > Render.w + 6) e.x = -6;
    }

    if (showLevels) {
      const cat = LevelLoader.CATALOG;
      if (Input.cancel() || (UI.hit(closeModalRect()) && Input.consumeClick())) {
        showLevels = false;
        Sound.play('uiMove');
        return;
      }
      const prev = lvlSel;
      if (Input.justPressed('ArrowRight', 'd')) lvlSel = (lvlSel + 1) % cat.length;
      if (Input.justPressed('ArrowLeft', 'a')) lvlSel = (lvlSel + cat.length - 1) % cat.length;
      if (Input.justPressed('ArrowDown', 's')) lvlSel = (lvlSel + 5) % cat.length;
      if (Input.justPressed('ArrowUp', 'w')) lvlSel = (lvlSel + cat.length - 5) % cat.length;
      if (lvlSel !== prev) Sound.play('uiMove');

      let clickedCard = -1;
      for (let i = 0; i < cat.length; i++) {
        const r = levelCardRect(i);
        if (UI.hit(r)) {
          if (Input.pointer.moved && lvlSel !== i) lvlSel = i;
          if (Input.consumeClick()) { clickedCard = i; break; }
        }
      }
      if (clickedCard >= 0) {
        Sound.play('uiSelect');
        location.href = 'levels/level' + cat[clickedCard].level + '.html?from=select';
        return;
      }
      if (Input.confirm() && cat[lvlSel]) {
        Sound.play('uiSelect');
        location.href = 'levels/level' + cat[lvlSel].level + '.html?from=select';
      }
      return;
    }

    if (Input.justPressed('l')) {
      Sound.play('uiSelect');
      openLevels();
      return;
    }

    const prev = sel;
    if (Input.justPressed('ArrowUp', 'w')) sel = (sel + items.length - 1) % items.length;
    if (Input.justPressed('ArrowDown', 's')) sel = (sel + 1) % items.length;
    if (sel !== prev) Sound.play('uiMove');

    for (let i = 0; i < items.length; i++) {
      if (UI.hit(itemRect(i))) {
        if (Input.pointer.moved) sel = i;
        if (Input.consumeClick()) {
          Sound.play('uiSelect');
          items[i].action();
          return;
        }
      }
    }

    if (Input.confirm() && items[sel]) {
      Sound.play('uiSelect');
      items[sel].action();
    }
  }

  function drawLevelModal(ctx) {
    const C = CONFIG.COLORS;
    const prog = LevelLoader.progress();
    Render.box(0, 0, Render.w, Render.h, { fill: 'rgba(6, 9, 18, 0.72)' });
    UI.panel(24, 24, Render.w - 48, Render.h - 48, { r: 10, fill: 'rgba(11, 15, 28, 0.90)' });

    // Clickable close (×) button for mouse-only players
    const cr = closeModalRect();
    const cHov = UI.hit(cr);
    Render.roundBox(cr.x, cr.y, cr.w, cr.h, 4, {
      fill: cHov ? 'rgba(255,93,108,0.28)' : 'rgba(255,255,255,0.06)',
      border: cHov ? C.danger : 'rgba(130,152,200,0.32)',
      borderW: 0.8,
    });
    Render.text('×', cr.x + cr.w / 2, cr.y + cr.h / 2 + 0.5, {
      size: 10, color: cHov ? C.danger : C.text, align: 'center', baseline: 'middle', weight: '700',
    });

    Render.glowText('SELECT LEVEL', Render.w / 2, 42, {
      size: 16, color: C.primary, align: 'center', baseline: 'middle', glow: C.primary, blur: 8,
    });
    Render.text('REACHED: L' + prog + '/10   ·   PREVIEWING DOES NOT OVERWRITE CONTINUE', Render.w / 2, 58, {
      size: 5.5, mono: true, color: C.textDim, align: 'center', baseline: 'middle',
    });

    const cat = LevelLoader.CATALOG;
    for (let i = 0; i < cat.length; i++) {
      const c = cat[i];
      const r = levelCardRect(i);
      const isSel = i === lvlSel;
      const reached = c.level <= prog;
      const T = LevelLoader.THEMES[c.theme] ?? LevelLoader.THEMES.grass;
      const thumb = typeof Assets !== 'undefined' ? Assets.get('bg_' + c.theme) : null;

      Render.roundBox(r.x, r.y, r.w, r.h, 6, {
        fill: 'rgba(16, 22, 38, 0.92)',
        border: isSel ? C.primary : (c.boss ? 'rgba(255,93,108,0.55)' : 'rgba(130,152,200,0.25)'),
        borderW: isSel ? 1.4 : 0.75,
        glow: isSel ? C.primary : undefined,
        blur: 10,
      });

      // Theme thumbnail
      ctx.save();
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(r.x + 2, r.y + 2, r.w - 4, 34, 4);
      else ctx.rect(r.x + 2, r.y + 2, r.w - 4, 34);
      ctx.clip();
      if (thumb) ctx.drawImage(thumb, r.x + 2, r.y + 2, r.w - 4, 34);
      else { ctx.fillStyle = T.ground; ctx.fillRect(r.x + 2, r.y + 2, r.w - 4, 34); }
      ctx.restore();

      const rec = typeof Records !== 'undefined' ? Records.get(c.level) : null;
      // Number badge + Boss / Rank / Reached tags
      UI.pill(r.x + 4, r.y + 4, 19, 9.5, 'L' + c.level, {
        fill: 'rgba(8,10,18,0.82)',
        border: isSel ? C.primary : 'rgba(255,255,255,0.2)',
        color: isSel ? C.primary : C.text,
        size: 5.2,
      });
      if (rec && rec.rank) {
        const rCol = rec.rank === 'S' ? C.primary : (rec.rank === 'A' ? C.secondary : C.success);
        UI.pill(r.x + r.w - 17, r.y + 4, 13, 9.5, rec.rank, {
          fill: 'rgba(10,14,24,0.92)', border: rCol, color: rCol, size: 5.2,
        });
      } else if (c.boss) {
        UI.pill(r.x + r.w - 27, r.y + 4, 23, 9.5, 'BOSS', {
          fill: 'rgba(80,14,24,0.9)', border: C.danger, color: C.danger, size: 4.5,
        });
      } else if (reached) {
        Render.circle(r.x + r.w - 8, r.y + 8.5, 2.5, { fill: C.success });
      }

      Render.text(c.name, r.x + r.w / 2, r.y + 44, {
        size: 5.2,
        color: isSel ? C.primary : C.text,
        align: 'center',
        baseline: 'middle',
        weight: '700',
      });
      if (rec) {
        const tBest = Records.formatTime(rec.bestTime);
        const dots = !c.boss ? (' ' + '◆'.repeat(rec.bestCores || 0) + '◇'.repeat(Math.max(0, 3 - (rec.bestCores || 0)))) : (rec.hitless ? ' ★' : '');
        Render.text(tBest + dots, r.x + r.w / 2, r.y + 55, {
          size: 4.4,
          mono: true,
          color: rec.rank === 'S' ? C.primary : C.secondary,
          align: 'center',
          baseline: 'middle',
        });
      } else {
        Render.text(c.theme.toUpperCase(), r.x + r.w / 2, r.y + 55, {
          size: 4.6,
          mono: true,
          color: reached ? C.success : C.textDim,
          align: 'center',
          baseline: 'middle',
        });
      }
    }

    UI.hintBar('ARROWS / CLICK SELECT   ENTER PLAY   ESC BACK');
  }

  function draw() {
    const C = CONFIG.COLORS;
    const ctx = Render.ctx;
    const cx = Render.w / 2;

    drawScene(ctx, t);

    if (showLevels) {
      drawLevelModal(ctx);
      Fx.draw();
      return;
    }

    // Subtle hero silhouette left side when wide view is clear
    const hero = typeof Assets !== 'undefined' ? Assets.get('player') : null;
    if (hero) {
      ctx.save();
      ctx.globalAlpha = 0.88;
      Render.sprite(hero, 78, 214 + Math.sin(t * 2.2) * 2.5, 62, 89.4, {
        anchorX: 0.5, anchorY: 1,
      });
      ctx.restore();
    }

    // Main title lockup (ONE primary focal point)
    Render.glowText(CONFIG.TITLE, cx, 46, {
      size: 29, color: C.primary, align: 'center', glow: C.primary, blur: 14, weight: '800',
    });
    // Accent underline bar
    Render.roundBox(cx - 56, 80, 112, 2, 1, { fill: C.primary, glow: C.primary, blur: 6 });
    Render.text('HD ACTION PLATFORMER', cx, 88, {
      size: 7, mono: true, color: C.secondary, align: 'center', shadow: true,
    });

    // Sleek frosted menu card
    const cardW = 190;
    const cardH = items.length * 26 + 16;
    const cardY = 122 + (92 - cardH) / 2;
    UI.panel(cx - cardW / 2, cardY, cardW, cardH, { r: 10 });

    items.forEach((it, i) => {
      const r = itemRect(i);
      UI.button(r, it.label, {
        active: i === sel,
        hovered: UI.hit(r),
        accent: it.accent,
        size: 8.2,
      });
    });

    UI.pill(8, Render.h - 19, 34, 11, 'v' + CONFIG.VERSION, {
      fill: 'rgba(10,14,26,0.7)', color: C.textDim, size: 5.4,
    });
    UI.hintBar('UP/DOWN OR MOUSE   ENTER SELECT   L LEVELS');

    Fx.draw();
  }

  return {
    enter, update, draw,
    drawScene,
    showingLevels: () => showLevels,
  };
})();
window.ScreenMenu = ScreenMenu;
