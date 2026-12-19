/* =============================================================
 * main.js — boot, screen state machine, fixed-timestep 60Hz loop
 * with render interpolation (alpha) and hitstop-safe edge input.
 * Every screen implements: { enter(), update(dt), draw(alpha?) }
 * ============================================================= */
function boot() {
  const canvas = document.getElementById('game');
  Render.init(canvas);
  Settings.load();

  const screens = {
    menu: window.ScreenMenu,
    settings: window.ScreenSettings,
    game: window.ScreenGame,
    pause: window.ScreenPause,
    gameover: window.ScreenGameOver,
  };

  let current = screens.menu;

  // Direct level launch: levelN.html sets __START_LEVEL
  // (index.html maps its ?level=N query to the same hook)
  if (typeof window.__START_LEVEL === 'number' && window.__START_LEVEL >= 1) {
    LevelLoader.go(window.__START_LEVEL - 1);
    current = screens.game;
  }
  current.enter();

  // Public API screens use to move between states.
  // skipEnter = true resumes the screen exactly as it was.
  window.Game = {
    switchTo(name, skipEnter) {
      if (!screens[name]) return;
      current = screens[name];
      if (!skipEnter) current.enter();
    },
  };

  // FPS counter (toggle: Settings -> SHOW FPS)
  let fpsFrames = 0, fpsTime = 0, fps = 60;

  const STEP = CONFIG.LOOP.step;
  const MAX_DT = CONFIG.LOOP.maxFrameTime;
  let acc = 0;
  let last = performance.now();

  const isGameFrozen = () =>
    current === screens.game &&
    typeof window.Fx !== 'undefined' &&
    typeof Fx.hitstopActive === 'function' &&
    Fx.hitstopActive();

  function frame(now) {
    let dt = (now - last) / 1000;
    last = now;
    if (dt < 0) dt = 0;
    if (dt > MAX_DT) dt = MAX_DT;

    acc += dt;
    while (acc >= STEP) {
      // Sample freeze state BEFORE update so inputs consumed by the tick
      // that triggers hitstop clear cleanly, while inputs pressed during
      // an active freeze wait for the first unfrozen tick.
      const wasFrozen = isGameFrozen();
      current.update(STEP);
      if (!wasFrozen) Input.endFrame();
      acc -= STEP;
    }

    const alpha = Math.max(0, Math.min(1, acc / STEP));
    Render.beginFrame();
    current.draw(alpha);

    fpsTime += dt;
    fpsFrames++;
    if (fpsTime >= 0.5) {
      fps = Math.round(fpsFrames / fpsTime);
      fpsFrames = 0;
      fpsTime = 0;
    }
    if (Settings.data.showFps) {
      const label = fps + ' FPS';
      Render.roundBox(Render.w - 46, 5, 40, 12, 4, {
        fill: 'rgba(10, 14, 26, 0.78)',
        border: 'rgba(92, 224, 133, 0.35)',
        borderW: 0.6,
      });
      Render.text(label, Render.w - 26, 11, {
        size: 6.5,
        mono: true,
        color: CONFIG.COLORS.success,
        align: 'center',
        baseline: 'middle',
      });
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

// Defer boot until the whole page has parsed so inline level data runs first.
if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
