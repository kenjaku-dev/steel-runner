/* =============================================================
 * systems/input.js — keyboard + pointer + wheel input with edge
 * detection. Call Input.endFrame() once per active update tick.
 * ============================================================= */
const Input = (() => {
  const down = new Set();    // currently held physical keys
  const vDown = new Set();   // currently held virtual touch keys
  const pressed = new Set(); // pressed since last endFrame()
  const pointer = { x: 0, y: 0, down: false, moved: false, clicked: false };
  let wheel = 0;

  const normKey = (k) => (k && k.length === 1 ? k.toLowerCase() : k);
  const norm = (e) => normKey(e.key);

  function toLogical(e) {
    const canvas = document.getElementById('game');
    if (!canvas || typeof canvas.getBoundingClientRect !== 'function') return;
    const r = canvas.getBoundingClientRect();
    if (!r || !r.width || !r.height) return;
    pointer.x = ((e.clientX - r.left) / r.width) * CONFIG.CANVAS.width;
    pointer.y = ((e.clientY - r.top) / r.height) * CONFIG.CANVAS.height;
    pointer.moved = true;
  }

  window.addEventListener('keydown', (e) => {
    const k = norm(e);
    if (!down.has(k)) pressed.add(k);
    down.add(k);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Enter'].includes(k)) {
      e.preventDefault();
    }
  });

  window.addEventListener('keyup', (e) => down.delete(norm(e)));

  window.addEventListener('pointermove', (e) => {
    toLogical(e);
  });

  window.addEventListener('pointerdown', (e) => {
    const canvas = document.getElementById('game');
    if (canvas && e.target && e.target !== canvas) return;
    toLogical(e);
    if (e.button === 0 || e.button === undefined) {
      pointer.down = true;
      pointer.clicked = true;
    }
  });

  window.addEventListener('pointerup', () => {
    pointer.down = false;
  });

  window.addEventListener('wheel', (e) => {
    const canvas = document.getElementById('game');
    if (canvas && e.target === canvas) {
      e.preventDefault();
      wheel += Math.sign(e.deltaY || 0);
    }
  }, { passive: false });

  window.addEventListener('blur', () => {
    down.clear();
    vDown.clear();
    pressed.clear();
    pointer.down = false;
    pointer.clicked = false;
    wheel = 0;
  });

  const has = (set, keys) => keys.some((k) => set.has(k));
  const isDown = (keys) => keys.some((k) => down.has(k) || vDown.has(k));

  function setVirtual(key, active) {
    const k = normKey(key);
    if (!k) return;
    if (active) {
      if (!vDown.has(k) && !down.has(k)) pressed.add(k);
      vDown.add(k);
    } else {
      vDown.delete(k);
    }
  }

  function consumeClick() {
    if (!pointer.clicked) return false;
    pointer.clicked = false;
    return true;
  }

  function resetMouse() {
    pointer.clicked = false;
    pointer.down = false;
    wheel = 0;
  }

  return {
    down: (...keys) => isDown(keys),
    justPressed: (...keys) => has(pressed, keys),
    endFrame: () => { pressed.clear(); pointer.clicked = false; wheel = 0; },
    setVirtual,
    consumeClick,
    resetMouse,
    pointer,
    get wheel() { return wheel; },
    // semantic aliases
    left: () => isDown(['ArrowLeft', 'a']),
    right: () => isDown(['ArrowRight', 'd']),
    up: () => isDown(['ArrowUp', 'w']),
    downKey: () => isDown(['ArrowDown', 's']),
    confirm: () => has(pressed, ['Enter', ' ']),
    cancel: () => has(pressed, ['Escape']),
  };
})();
window.Input = Input;
