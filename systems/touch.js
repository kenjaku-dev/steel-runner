/* =============================================================
 * systems/touch.js — responsive virtual touch pad for mobile &
 * tablet play. Auto-detects coarse-pointer / touch devices and
 * stays completely hidden on desktop browsers. Routes touches
 * cleanly through Input.setVirtual().
 * ============================================================= */
const Touch = (() => {
  let root = null;
  let visible = false;
  let touchDevice = false;

  function detectTouch() {
    if (typeof window === 'undefined') return false;
    try {
      if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return true;
      if ('ontouchstart' in window || (navigator && navigator.maxTouchPoints > 0)) return true;
    } catch (e) {}
    return false;
  }

  function syncClass() {
    if (!root || !root.classList) return;
    root.classList.toggle('on', Boolean(visible && touchDevice));
  }

  function bindBtn(el, key) {
    if (!el || !el.addEventListener) return;
    const on = (e) => {
      if (e && e.preventDefault) e.preventDefault();
      touchDevice = true;
      syncClass();
      Input.setVirtual(key, true);
      if (el.classList) el.classList.add('held');
    };
    const off = (e) => {
      if (e && e.preventDefault) e.preventDefault();
      Input.setVirtual(key, false);
      if (el.classList) el.classList.remove('held');
    };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('pointerleave', off);
  }

  function init() {
    if (root || typeof document === 'undefined' || !document.getElementById) return;
    root = document.getElementById('touchbar');
    if (!root) return;
    touchDevice = detectTouch();
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('touchstart', () => {
        if (!touchDevice) { touchDevice = true; syncClass(); }
      }, { once: true, passive: true });
    }
    root.innerHTML =
      '<div class="tgroup">' +
        '<button type="button" class="tbtn" data-k="ArrowLeft" aria-label="Left">◀</button>' +
        '<button type="button" class="tbtn" data-k="ArrowRight" aria-label="Right">▶</button>' +
        '<button type="button" class="tbtn tbtn-up" data-k="w" aria-label="Aim Up">▲</button>' +
      '</div>' +
      '<div class="tgroup">' +
        '<button type="button" class="tbtn tbtn-sm" data-k="Escape" aria-label="Pause">❚❚</button>' +
        '<button type="button" class="tbtn tbtn-sm" data-k="e" aria-label="Swap">⇄</button>' +
        '<button type="button" class="tbtn tbtn-jump" data-k="Shift" aria-label="Dash">DSH</button>' +
        '<button type="button" class="tbtn tbtn-jump" data-k=" " aria-label="Jump">JUMP</button>' +
        '<button type="button" class="tbtn tbtn-fire" data-k="x" aria-label="Fire">FIRE</button>' +
      '</div>';
    if (root.querySelectorAll) {
      const btns = root.querySelectorAll('.tbtn');
      for (let i = 0; i < btns.length; i++) {
        bindBtn(btns[i], btns[i].getAttribute('data-k'));
      }
    }
    syncClass();
  }

  function setVisible(on) {
    init();
    visible = Boolean(on);
    syncClass();
  }

  return {
    init,
    setVisible,
    isTouch: () => touchDevice,
  };
})();
window.Touch = Touch;
