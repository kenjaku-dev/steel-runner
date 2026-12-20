/* =============================================================
 * screens/screen.gameover.js — frosted GAME OVER overlay with
 * run stats and full mouse + keyboard control. Exact item order:
 *   [RETRY FROM CHECKPOINT, QUIT TO MENU]
 * ============================================================= */
const ScreenGameOver = (() => {
  let sel = 0;
  const items = [
    {
      label: 'RETRY FROM CHECKPOINT',
      accent: CONFIG.COLORS.primary,
      action: () => {
        const g = window.__game;
        if (g && g.player) g.player.respawn();
        Sound.startMusic(LevelLoader.get(g.levelIndex).theme);
        Game.switchTo('game', true);
      },
    },
    {
      label: 'QUIT TO MENU',
      accent: CONFIG.COLORS.danger,
      action: () => { location.href = '../index.html'; },
    },
  ];

  function itemRect(i) {
    return { x: Render.w / 2 - 96, y: 132 + i * 28, w: 192, h: 22 };
  }

  function enter() {
    sel = 0;
    Sound.stopMusic();
  }

  function update(dt) {
    Fx.update(dt);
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
      Sound.play('uiMove');
      items[1].action();
      return;
    }
    if (Input.confirm() && items[sel]) {
      Sound.play('uiSelect');
      items[sel].action();
    }
  }

  function draw() {
    ScreenGame.drawFrame(1, false);
    Render.box(0, 0, Render.w, Render.h, { fill: 'rgba(32, 6, 12, 0.72)' });

    const C = CONFIG.COLORS;
    const cx = Render.w / 2;
    const g = window.__game ?? {};
    const progPct = (g.player && g.level && g.level.exit)
      ? Math.min(100, Math.max(0, Math.round((g.player.x / Math.max(1, g.level.exit.x)) * 100)))
      : 0;

    UI.panel(cx - 118, 54, 236, 150, {
      r: 11, fill: 'rgba(18, 10, 16, 0.94)', border: 'rgba(255,93,108,0.50)',
      glow: C.danger, blur: 14, bracket: true, bracketColor: 'rgba(255,93,108,0.55)',
    });
    Render.glowText('GAME OVER', cx, 77, {
      size: 20.5, color: C.danger, align: 'center', baseline: 'middle', glow: C.danger, blur: 12, weight: '800',
    });

    if (g.level && g.player) {
      UI.statRow(cx - 94, 100, 188, 'STAGE', 'L' + ((g.levelIndex ?? 0) + 1) + ' · ' + g.level.name, C.text);
      UI.statRow(cx - 94, 111, 188, 'DEATHS / PROGRESS', g.player.deaths + '  ·  ' + progPct + '%', C.warning);
    }

    items.forEach((it, i) => {
      const r = itemRect(i);
      UI.button(r, it.label, {
        active: i === sel,
        hovered: UI.hit(r),
        primary: i === 0,
        chevron: i === 0,
        accent: it.accent,
        size: 7.9,
      });
    });

    UI.hintBar('ENTER RETRY   ESC MENU');
  }

  return { enter, update, draw };
})();
window.ScreenGameOver = ScreenGameOver;
