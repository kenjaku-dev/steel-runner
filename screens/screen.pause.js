/* =============================================================
 * screens/screen.pause.js — frosted PAUSE overlay with run stats
 * and full mouse + keyboard control. Exact item order preserved:
 *   [RESUME, RESTART LEVEL, QUIT TO MENU]
 * ============================================================= */
const ScreenPause = (() => {
  let sel = 0;
  const items = [
    { label: 'RESUME', accent: CONFIG.COLORS.success, action: () => Game.switchTo('game', true) },
    { label: 'RESTART LEVEL', accent: CONFIG.COLORS.primary, action: () => Game.switchTo('game') },
    { label: 'QUIT TO MENU', accent: CONFIG.COLORS.danger, action: () => { location.href = '../index.html'; } },
  ];

  function itemRect(i) {
    return { x: Render.w / 2 - 80, y: 120 + i * 26, w: 160, h: 21 };
  }

  function enter() {
    sel = 0;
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

    UI.panel(cx - 102, 54, 204, 158, { r: 10, fill: 'rgba(12, 16, 30, 0.90)' });
    Render.glowText('PAUSED', cx, 72, {
      size: 19, color: C.primary, align: 'center', baseline: 'middle', glow: C.primary, blur: 10,
    });

    if (g.level && g.player) {
      UI.statRow(cx - 80, 92, 160, 'STAGE', 'L' + ((g.levelIndex ?? 0) + 1) + ' · ' + g.level.name, C.text);
      UI.statRow(cx - 80, 102, 160, 'HEALTH / PROGRESS', Math.ceil(g.player.hp) + '/' + g.player.maxHp + '  ·  ' + progPct + '%', C.secondary);
    }

    items.forEach((it, i) => {
      const r = itemRect(i);
      UI.button(r, it.label, {
        active: i === sel,
        hovered: UI.hit(r),
        accent: it.accent,
        size: 8.2,
      });
    });

    UI.hintBar('UP/DOWN OR MOUSE   ENTER SELECT   ESC RESUME');
  }

  return { enter, update, draw };
})();
window.ScreenPause = ScreenPause;
