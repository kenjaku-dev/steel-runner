/* =============================================================
 * screens/screen.menu.js — Cinematic Main Menu + Level Select.
 * Features a framed hero showcase pedestal, metallic brand
 * lockup, campaign progress pill (L{n}/10 · ◆Cores · S-Ranks),
 * clear single-primary-CTA hierarchy, vector mute button, and
 * upgraded 5x2 Level Select modal with scrimmed thumbnails.
 * Keyboard order preserved:
 *   [CONTINUE L{n}?, START GAME, SETTINGS, LEVEL SELECT]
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
        primary: true,
        action: () => { location.href = 'levels/level' + prog + '.html'; },
      });
    }
    list.push(
      {
        label: 'START GAME',
        accent: CONFIG.COLORS.primary,
        primary: prog <= 1,
        action: () => { location.href = 'levels/level1.html'; },
      },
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
      // Atmospheric directional contrast glaze so UI lockup stays razor-sharp
      const g = ctx.createLinearGradient(0, 0, Render.w, Render.h);
      g.addColorStop(0, 'rgba(6, 9, 20, 0.34)');
      g.addColorStop(0.55, 'rgba(8, 12, 26, 0.56)');
      g.addColorStop(1, 'rgba(5, 7, 16, 0.84)');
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
      ctx.globalAlpha = 0.25 + 0.30 * (0.5 + 0.5 * Math.sin(tNow * 2.5 + e.ph));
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
    const cw = 78;
    const ch = 66;
    const gx = 8;
    const gy = 9;
    const totalW = cw * 5 + gx * 4;
    const startX = Render.w / 2 - totalW / 2;
    const startY = 72;
    return { x: startX + col * (cw + gx), y: startY + row * (ch + gy), w: cw, h: ch };
  }

  function closeModalRect() {
    return { x: Render.w - 48, y: 29, w: 18, h: 16 };
  }

  function muteRect() {
    return { x: Render.w - 44, y: 10, w: 34, h: 13 };
  }

  function itemRect(i) {
    const w = 170;
    const h = 21;
    const gap = 5.5;
    const totalH = items.length * h + (items.length - 1) * gap;
    const panelX = 210;
    const panelW = 210;
    const y0 = 120 + (108 - totalH) / 2;
    return { x: panelX + (panelW - w) / 2, y: y0 + i * (h + gap), w, h };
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

    // Quick vector audio mute pill
    if (UI.hit(muteRect()) && Input.consumeClick()) {
      if (Sound.toggleMute) Sound.toggleMute();
      Sound.play('uiMove');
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

  function campaignStats() {
    const all = (typeof Records !== 'undefined' && Records.all) ? Records.all() : {};
    let totalCores = 0;
    let sCount = 0;
    for (const k of Object.keys(all)) {
      totalCores += all[k].bestCores || 0;
      if (all[k].rank === 'S') sCount++;
    }
    return { totalCores, sCount };
  }

  function drawHeroPedestal(ctx) {
    const C = CONFIG.COLORS;
    const hx = 112;
    const floorY = 216;
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.2);

    // Subtle vertical cyber spotlight behind the hero
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const beam = ctx.createLinearGradient(0, 32, 0, floorY);
    beam.addColorStop(0, 'rgba(79,214,224,0)');
    beam.addColorStop(1, 'rgba(79,214,224,' + (0.08 + pulse * 0.04).toFixed(3) + ')');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(hx - 24, 32);
    ctx.lineTo(hx + 24, 32);
    ctx.lineTo(hx + 52, floorY);
    ctx.lineTo(hx - 52, floorY);
    ctx.closePath();
    ctx.fill();

    // Glowing holographic pedestal rings
    ctx.strokeStyle = 'rgba(79,214,224,' + (0.36 + pulse * 0.16).toFixed(3) + ')';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(hx, floorY, 46, 8.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,210,63,0.42)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.ellipse(hx, floorY + 0.5, 32 + pulse * 3, 5.2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Soft contact ground shadow
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.beginPath();
    ctx.ellipse(hx, floorY, 26, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const hero = typeof Assets !== 'undefined' ? Assets.get('player') : null;
    if (hero) {
      Render.sprite(hero, hx, floorY - 3 + Math.sin(t * 2.1) * 2.8, 70, 100.8, {
        anchorX: 0.5, anchorY: 1,
      });
    }
  }

  function drawLevelModal(ctx) {
    const C = CONFIG.COLORS;
    const prog = LevelLoader.progress();
    Render.box(0, 0, Render.w, Render.h, { fill: 'rgba(5, 8, 16, 0.78)' });
    UI.panel(20, 20, Render.w - 40, Render.h - 40, {
      r: 12, fill: 'rgba(11, 15, 28, 0.94)', bracket: true, bracketColor: 'rgba(79,214,224,0.42)',
    });

    // Clickable close (×) button with clean crisp stroke
    const cr = closeModalRect();
    const cHov = UI.hit(cr);
    Render.roundBox(cr.x, cr.y, cr.w, cr.h, 4.5, {
      fill: cHov ? 'rgba(255,93,108,0.26)' : 'rgba(255,255,255,0.06)',
      border: cHov ? C.danger : 'rgba(148,172,220,0.34)',
      borderW: 0.8,
    });
    Render.text('×', cr.x + cr.w / 2, cr.y + cr.h / 2 + 0.4, {
      size: 10.5, color: cHov ? C.danger : C.text, align: 'center', baseline: 'middle', weight: '700',
    });

    Render.glowText('SELECT LEVEL', Render.w / 2, 39, {
      size: 16, color: C.primary, align: 'center', baseline: 'middle', glow: C.primary, blur: 8, weight: '800',
    });
    Render.text('REACHED L' + prog + '/10   ·   PREVIEWING KEEPS CONTINUE SAFE', Render.w / 2, 55, {
      size: 5.3, mono: true, color: C.textDim, align: 'center', baseline: 'middle',
    });

    const cat = LevelLoader.CATALOG;
    for (let i = 0; i < cat.length; i++) {
      const c = cat[i];
      const r = levelCardRect(i);
      const isSel = i === lvlSel;
      const reached = c.level <= prog;
      const T = LevelLoader.THEMES[c.theme] ?? LevelLoader.THEMES.grass;
      const thumb = typeof Assets !== 'undefined' ? Assets.get('bg_' + c.theme) : null;

      Render.roundBox(r.x, r.y, r.w, r.h, 7, {
        fill: isSel ? 'rgba(28, 34, 54, 0.96)' : 'rgba(15, 20, 36, 0.92)',
        border: isSel ? C.primary : (c.boss ? 'rgba(255,93,108,0.52)' : 'rgba(130,152,200,0.24)'),
        borderW: isSel ? 1.4 : 0.75,
        glow: isSel ? C.primary : undefined,
        blur: 10,
      });

      // Theme thumbnail with bottom readability scrim
      ctx.save();
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(r.x + 2, r.y + 2, r.w - 4, 36, 5);
      else ctx.rect(r.x + 2, r.y + 2, r.w - 4, 36);
      ctx.clip();
      if (thumb) ctx.drawImage(thumb, r.x + 2, r.y + 2, r.w - 4, 36);
      else { ctx.fillStyle = T.ground; ctx.fillRect(r.x + 2, r.y + 2, r.w - 4, 36); }
      const scrim = ctx.createLinearGradient(0, r.y + 18, 0, r.y + 38);
      scrim.addColorStop(0, 'rgba(0,0,0,0)');
      scrim.addColorStop(1, 'rgba(10,14,24,0.82)');
      ctx.fillStyle = scrim;
      ctx.fillRect(r.x + 2, r.y + 18, r.w - 4, 20);
      ctx.restore();

      const rec = typeof Records !== 'undefined' ? Records.get(c.level) : null;
      UI.pill(r.x + 4, r.y + 4, 19, 9.5, 'L' + c.level, {
        fill: 'rgba(8,10,18,0.86)',
        border: isSel ? C.primary : 'rgba(255,255,255,0.22)',
        color: isSel ? C.primary : C.text,
        size: 5.1,
      });
      if (rec && rec.rank) {
        const rCol = rec.rank === 'S' ? C.primary : (rec.rank === 'A' ? C.secondary : C.success);
        UI.pill(r.x + r.w - 17, r.y + 4, 13, 9.5, rec.rank, {
          fill: 'rgba(10,14,24,0.92)', border: rCol, color: rCol, size: 5.1,
        });
      } else if (c.boss) {
        UI.pill(r.x + r.w - 27, r.y + 4, 23, 9.5, 'BOSS', {
          fill: 'rgba(80,14,24,0.92)', border: C.danger, color: C.danger, size: 4.5,
        });
      } else if (reached) {
        Render.circle(r.x + r.w - 8.5, r.y + 8.5, 2.4, { fill: C.success });
      }

      Render.text(c.name, r.x + r.w / 2, r.y + 46, {
        size: 5.2,
        color: isSel ? C.primary : C.text,
        align: 'center',
        baseline: 'middle',
        weight: '700',
      });
      if (rec) {
        const tBest = Records.formatTime(rec.bestTime);
        const dots = !c.boss ? (' ' + '◆'.repeat(rec.bestCores || 0) + '◇'.repeat(Math.max(0, 3 - (rec.bestCores || 0)))) : (rec.hitless ? ' ★' : '');
        Render.text(tBest + dots, r.x + r.w / 2, r.y + 57, {
          size: 4.4,
          mono: true,
          color: rec.rank === 'S' ? C.primary : C.secondary,
          align: 'center',
          baseline: 'middle',
        });
      } else {
        Render.text(c.theme.toUpperCase(), r.x + r.w / 2, r.y + 57, {
          size: 4.6,
          mono: true,
          color: reached ? C.success : C.textDim,
          align: 'center',
          baseline: 'middle',
        });
      }
    }

    UI.hintBar('ARROWS SELECT   ENTER PLAY   ESC BACK');
  }

  function draw() {
    const C = CONFIG.COLORS;
    const ctx = Render.ctx;

    drawScene(ctx, t);

    if (showLevels) {
      drawLevelModal(ctx);
      Fx.draw();
      return;
    }

    // Left hero showcase pedestal
    drawHeroPedestal(ctx);

    // Top-right clickable audio mute pill
    UI.muteButton(muteRect());

    // Right column: Metallic brand lockup + campaign pill + sleek glass action card
    const panelX = 210;
    const panelW = 210;
    const midX = panelX + panelW / 2;

    Render.text('ACTION PLATFORMER · 10 WORLDS', midX, 40, {
      size: 5.6, mono: true, color: C.secondary, align: 'center', shadow: true, weight: '700',
    });

    // Crisp metallic wordmark with subtle amber bevel glow
    Render.glowText(CONFIG.TITLE, midX, 50, {
      size: 23.5, color: C.primary, align: 'center', glow: C.primary, blur: 12, weight: '800',
    });
    // Accent steel rule under wordmark
    Render.roundBox(midX - 66, 78, 132, 1.8, 1, { fill: C.primary, glow: C.primary, blur: 5 });

    // Campaign status summary pill (live progress + cores + S-ranks)
    const prog = LevelLoader.progress();
    const cs = campaignStats();
    const statusTxt = 'L' + prog + '/10  ·  ◆' + cs.totalCores + '/24' + (cs.sCount > 0 ? ('  ·  ' + cs.sCount + '×S') : '');
    UI.pill(midX - 68, 88, 136, 13, statusTxt, {
      fill: 'rgba(10, 14, 26, 0.80)',
      border: 'rgba(79,214,224,0.34)',
      color: C.text,
      size: 5.3,
    });

    // Corner-bracketed frosted action card
    const cardH = items.length * 26.5 + 16;
    const cardY = 120 + (108 - cardH) / 2 - 4;
    UI.panel(panelX, cardY, panelW, cardH, {
      r: 11,
      bracket: true,
      bracketColor: 'rgba(255,210,63,0.38)',
    });

    items.forEach((it, i) => {
      const r = itemRect(i);
      UI.button(r, it.label, {
        active: i === sel,
        hovered: UI.hit(r),
        primary: Boolean(it.primary),
        chevron: Boolean(it.primary),
        accent: it.accent,
        size: 8.1,
      });
    });

    UI.pill(10, Render.h - 17, 36, 11.5, 'v' + CONFIG.VERSION, {
      fill: 'rgba(10,14,26,0.78)', border: 'rgba(130,152,200,0.22)', color: C.textDim, size: 5.1,
    });
    UI.hintBar('ARROWS MOVE   ENTER SELECT   L LEVELS');

    Fx.draw();
  }

  return {
    enter, update, draw,
    drawScene,
    showingLevels: () => showLevels,
  };
})();
window.ScreenMenu = ScreenMenu;
