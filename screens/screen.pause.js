/* =============================================================
 * screens/screen.pause.js — frosted PAUSE overlay with run stats,
 * audio ducking, and full mouse + keyboard control.
 * Exact indices 0..2 preserved for tests/smoke.js:
 *   0: RESUME   1: RESTART LEVEL   2: QUIT TO MENU   3: SETTINGS
 * ============================================================= */
const ScreenPause = (() => {
  let sel = 0;
  const items = [
    {
      label: 'RESUME',
      accent: CONFIG.COLORS.success,
      action: () => {
        if (Sound.setPaused) Sound.setPaused(false);
        Game.switchTo('game', true);
      },
    },
    {
      label: 'RESTART LEVEL',
      accent: CONFIG.COLORS.primary,
      action: () => {
        if (Sound.setPaused) Sound.setPaused(false);
        Game.switchTo('game');
      },
    },
    {
      label: 'QUIT TO MENU',
      accent: CONFIG.COLORS.danger,
      action: () => {
        if (Sound.setPaused) Sound.setPaused(false);
        location.href = '../index.html';
      },
    },
    {
      label: 'SETTINGS',
      accent: CONFIG.COLORS.secondary,
      action: () => {
        if (typeof ScreenSettings !== 'undefined' && ScreenSettings.setReturnTo) {
          ScreenSettings.setReturnTo('pause');
        }
        Game.switchTo('settings');
      },
    },
  ];

  function itemRect(i) {
    return { x: Render.w / 2 - 80, y: 112 + i * 24, w: 160, h: 20 };
  }

  function enter() {
    sel = 0;
    if (Sound.setPaused) Sound.setPaused(true);
  }

  function muteRect() {
    return { x: Render.w / 2 + 64, y: 47, w: 33, h: 12.5 };
  }

  function update(dt) {
    Fx.update(dt);
    if (UI.hit(muteRect()) && Input.consumeClick()) {
      if (Sound.toggleMute) Sound.toggleMute();
      Sound.play('uiMove');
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

    if (Input.cancel()) {
      Sound.play('uiSelect');
      items[0].action();
      return;
    }
    if (Input.confirm() && items[sel]) {
      Sound.play('uiSelect');
      items[sel].action();
    }
  }

  function draw() {
    ScreenGame.drawFrame(1, false);
    Render.box(0, 0, Render.w, Render.h, { fill: 'rgba(6, 9, 20, 0.64)' });

    const C = CONFIG.COLORS;
    const cx = Render.w / 2;
    const g = window.__game ?? {};
    const progPct = (g.player && g.level && g.level.exit)
      ? Math.min(100, Math.max(0, Math.round((g.player.x / Math.max(1, g.level.exit.x)) * 100)))
      : 0;

    UI.panel(cx - 104, 40, 208, 182, {
      r: 11, fill: 'rgba(11, 15, 28, 0.92)', bracket: true, bracketColor: 'rgba(255,210,63,0.42)',
    });
    UI.muteButton(muteRect());
    Render.glowText('PAUSED', cx, 59, {
      size: 18.5, color: C.primary, align: 'center', baseline: 'middle', glow: C.primary, blur: 10, weight: '800',
    });

    if (g.level && g.player) {
      const tStr = typeof Records !== 'undefined' ? Records.formatTime(g.runTime || 0) : '';
      const coreStr = (g.coresTotal > 0) ? ('  ·  ◆' + (g.coresCollected || 0) + '/' + g.coresTotal) : '';
      UI.statRow(cx - 80, 77, 160, 'STAGE', 'L' + ((g.levelIndex ?? 0) + 1) + ' · ' + g.level.name, C.text);
      UI.statRow(cx - 80, 87, 160, 'HEALTH / PROGRESS', Math.ceil(g.player.hp) + '/' + g.player.maxHp + '  ·  ' + progPct + '%', C.secondary);
      UI.statRow(cx - 80, 97, 160, 'TIME' + (g.coresTotal > 0 ? ' / CORES' : ''), tStr + coreStr, C.primary);
    }

    items.forEach((it, i) => {
      const r = itemRect(i);
      UI.button(r, it.label, {
        active: i === sel,
        hovered: UI.hit(r),
        primary: i === 0,
        chevron: i === 0,
        primaryText: '#061a0e',
        accent: it.accent,
        size: 7.9,
      });
    });

    UI.hintBar('ENTER SELECT   ESC RESUME');
  }

  return { enter, update, draw };
})();
window.ScreenPause = ScreenPause;
