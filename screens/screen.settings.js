/* =============================================================
 * screens/screen.settings.js — modern frosted Settings card.
 * Preserves exact row indices 0..5 for tests/smoke.js:
 *   0: MUSIC VOL       4: DIFFICULTY
 *   1: SFX VOL         5: RESET DEFAULTS
 *   2: SCREEN SHAKE    6: CRT OVERLAY
 *   3: SHOW FPS        7: DAMAGE NUMBERS
 * Supports keyboard AND direct mouse clicks/slider clicks.
 * ============================================================= */
const ScreenSettings = (() => {
  const rows = [
    { label: 'MUSIC VOL', type: 'range', min: 0, max: 10,
      get: (d) => d.musicVol, set: (d, v) => { d.musicVol = v; if (Sound.setVolume) Sound.setVolume(); } },
    { label: 'SFX VOL', type: 'range', min: 0, max: 10,
      get: (d) => d.sfxVol, set: (d, v) => { d.sfxVol = v; if (Sound.setVolume) Sound.setVolume(); } },
    { label: 'SCREEN SHAKE', type: 'toggle',
      get: (d) => d.screenShake, set: (d, v) => { d.screenShake = v; } },
    { label: 'SHOW FPS', type: 'toggle',
      get: (d) => d.showFps, set: (d, v) => { d.showFps = v; } },
    { label: 'DIFFICULTY', type: 'choice', choices: ['easy', 'normal', 'hard'],
      get: (d) => d.difficulty, set: (d, v) => { d.difficulty = v; } },
    { label: 'RESET DEFAULTS', type: 'action',
      run: () => { Settings.reset(); if (Sound.setVolume) Sound.setVolume(); } },
    { label: 'CRT OVERLAY', type: 'toggle',
      get: (d) => d.crtOverlay, set: (d, v) => { d.crtOverlay = v; } },
    { label: 'DAMAGE NUMBERS', type: 'toggle',
      get: (d) => d.showDmgNums, set: (d, v) => { d.showDmgNums = v; } },
    { label: 'UP TO JUMP', type: 'toggle',
      get: (d) => d.upToJump, set: (d, v) => { d.upToJump = v; } },
    { label: 'RESET PROGRESS', type: 'action',
      run: () => {
        if (typeof LevelLoader !== 'undefined' && LevelLoader.resetProgress) LevelLoader.resetProgress();
        if (typeof Fx !== 'undefined' && Fx.toast) {
          Fx.toast('PROGRESS RESET', 'CONTINUE RESET TO L1', CONFIG.COLORS.warning, 1.3);
        }
      } },
  ];

  let sel = 0;
  let t = 0;
  let returnTo = 'menu';

  function setReturnTo(screenName) {
    returnTo = screenName || 'menu';
  }

  function rowRect(i) {
    return { x: 76, y: 42 + i * 19.2, w: Render.w - 152, h: 17 };
  }
  function sliderRect(i) {
    return { x: 224, y: 42 + i * 19.2 + 4, w: 120, h: 8.5 };
  }

  function enter() {
    sel = 0;
    t = 0;
    if (returnTo !== 'pause') HUD.showWeaponBar(false);
  }

  function update(dt) {
    t += dt || (1 / 60);
    Fx.update(dt || (1 / 60));
    const d = Settings.data;
    const row = rows[sel];
    let changed = false;

    const prev = sel;
    if (Input.justPressed('ArrowUp', 'w')) sel = (sel + rows.length - 1) % rows.length;
    if (Input.justPressed('ArrowDown', 's')) sel = (sel + 1) % rows.length;
    if (sel !== prev) Sound.play('uiMove');

    const left = Input.justPressed('ArrowLeft', 'a');
    const right = Input.justPressed('ArrowRight', 'd');

    if (row.type === 'range') {
      if (left) { row.set(d, Math.max(row.min, row.get(d) - 1)); changed = true; Sound.play('uiMove'); }
      if (right) { row.set(d, Math.min(row.max, row.get(d) + 1)); changed = true; Sound.play('uiMove'); }
    } else if (row.type === 'toggle') {
      if (left || right || Input.confirm()) { row.set(d, !row.get(d)); changed = true; Sound.play('uiSelect'); }
    } else if (row.type === 'choice') {
      if (left || right || Input.confirm()) {
        const i = Math.max(0, row.choices.indexOf(row.get(d)));
        const step = left ? row.choices.length - 1 : 1;
        row.set(d, row.choices[(i + step) % row.choices.length]);
        changed = true;
        Sound.play('uiMove');
      }
    } else if (row.type === 'action') {
      if (Input.confirm()) { row.run(); Sound.play('uiSelect'); }
    }

    // Pointer hover + click / slider scrubbing
    for (let i = 0; i < rows.length; i++) {
      const rr = rowRect(i);
      if (!UI.hit(rr)) continue;
      if (Input.pointer.moved) sel = i;
      const rw = rows[i];
      if (rw.type === 'range' && Input.pointer.down && UI.hit(sliderRect(i))) {
        const sr = sliderRect(i);
        const pct = Math.max(0, Math.min(1, (Input.pointer.x - sr.x) / sr.w));
        const val = Math.round(pct * rw.max);
        if (val !== rw.get(d)) {
          rw.set(d, val);
          changed = true;
        }
        Input.consumeClick();
      } else if (Input.consumeClick()) {
        if (rw.type === 'toggle') { rw.set(d, !rw.get(d)); changed = true; Sound.play('uiSelect'); }
        else if (rw.type === 'choice') {
          const ci = Math.max(0, rw.choices.indexOf(rw.get(d)));
          rw.set(d, rw.choices[(ci + 1) % rw.choices.length]);
          changed = true;
          Sound.play('uiMove');
        } else if (rw.type === 'action') {
          rw.run(); Sound.play('uiSelect');
        }
      }
    }

    if (changed) Settings.save();
    if (Input.cancel()) {
      Sound.play('uiMove');
      const target = returnTo || 'menu';
      returnTo = 'menu';
      Game.switchTo(target);
    }
  }

  function draw() {
    const C = CONFIG.COLORS;
    const ctx = Render.ctx;
    const cx = Render.w / 2;
    const d = Settings.data;

    if (returnTo === 'pause' && typeof ScreenGame !== 'undefined' && ScreenGame.drawFrame) {
      ScreenGame.drawFrame(1, false);
    } else if (typeof ScreenMenu !== 'undefined' && ScreenMenu.drawScene) {
      ScreenMenu.drawScene(ctx, t);
    } else {
      Render.clear(C.bg);
    }
    Render.box(0, 0, Render.w, Render.h, { fill: 'rgba(6, 9, 20, 0.66)' });

    Render.glowText('SETTINGS', cx, 21, {
      size: 18, color: C.primary, align: 'center', baseline: 'middle', glow: C.primary, blur: 10,
    });

    const panelH = rows.length * 19.2 + 14;
    UI.panel(62, 35, Render.w - 124, panelH, {
      r: 11, bracket: true, bracketColor: 'rgba(79,214,224,0.40)',
    });

    rows.forEach((row, i) => {
      const r = rowRect(i);
      const isSel = i === sel;
      const isHov = UI.hit(r);

      Render.roundBox(r.x, r.y, r.w, r.h, 5, {
        fill: isSel ? 'rgba(54,44,18,0.68)' : isHov ? 'rgba(30,38,62,0.58)' : 'rgba(255,255,255,0.02)',
        border: isSel ? C.primary : 'rgba(130,152,200,0.12)',
        borderW: isSel ? 0.9 : 0.5,
      });

      Render.text(row.label, r.x + 12, r.y + r.h / 2 + 0.3, {
        size: 7.5,
        color: isSel ? C.primary : C.text,
        baseline: 'middle',
        weight: isSel ? '800' : '600',
      });

      if (row.type === 'range') {
        const sr = sliderRect(i);
        const v = row.get(d);
        for (let b = 0; b < row.max; b++) {
          const segW = (sr.w - (row.max - 1) * 2) / row.max;
          Render.roundBox(sr.x + b * (segW + 2), sr.y, segW, sr.h, 2, {
            fill: b < v ? (isSel ? C.primary : C.secondary) : 'rgba(255,255,255,0.08)',
          });
        }
        Render.text(v + '/' + row.max, r.x + r.w - 12, r.y + r.h / 2 + 0.3, {
          size: 7, mono: true, color: isSel ? C.primary : C.textDim, align: 'right', baseline: 'middle',
        });
      } else if (row.type === 'toggle') {
        UI.toggleSwitch(r.x + r.w - 44, r.y + (r.h - 11) / 2, Boolean(row.get(d)), isSel);
      } else if (row.type === 'choice') {
        const val = row.get(d).toUpperCase();
        const col = val === 'HARD' ? C.danger : val === 'EASY' ? C.success : C.secondary;
        UI.pill(r.x + r.w - 64, r.y + (r.h - 11) / 2, 54, 11, val, {
          fill: 'rgba(18,24,42,0.9)', border: col, color: col, size: 5.5,
        });
      } else {
        const isDestructive = row.label === 'RESET PROGRESS';
        UI.pill(r.x + r.w - 60, r.y + (r.h - 11) / 2, 50, 11, isDestructive ? 'CLEAR' : 'RESET', {
          fill: isDestructive ? 'rgba(58,20,28,0.88)' : 'rgba(42,36,20,0.85)',
          border: isDestructive ? 'rgba(255,93,108,0.52)' : 'rgba(255,210,63,0.42)',
          color: isDestructive ? C.danger : C.primary,
          size: 5.1,
        });
      }
    });

    UI.hintBar('ARROWS CHANGE   ENTER TOGGLE   ESC BACK');
    Fx.draw();
  }

  return { enter, update, draw, setReturnTo };
})();
window.ScreenSettings = ScreenSettings;
