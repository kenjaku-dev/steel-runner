/* =============================================================
 * systems/assets.js — non-blocking HD asset loader + caches.
 * Hides file:// root prefixing, Image readiness, pattern caching,
 * and source-atop white-silhouette hit-flash generation behind a
 * tiny interface. Safe no-op in headless Node tests (returns null).
 * ============================================================= */
const Assets = (() => {
  const THEME_LIST = [
    'grass', 'desert', 'mine', 'factory', 'boss',
    'jungle', 'ice', 'sky', 'volcano', 'core',
  ];

  const ENEMY_FILES = {
    walker:  'assets/sprites/enemy_walker.png',
    flyer:   'assets/sprites/enemy_flyer.png',
    turret:  'assets/sprites/enemy_turret.png',
    hopper:  'assets/sprites/enemy_hopper.png',
    bomber:  'assets/sprites/enemy_bomber.png',
    charger: 'assets/sprites/enemy_charger.png',
  };

  // Aspect-accurate draw geometry (logical px) for overlaying right-facing
  // Nano Banana weapons onto the unarmed player sprite's forward hand.
  const WEAPON_ANCHORS = {
    pistol:  { w: 8.5,  h: 6.0, gripX: 0.26, gripY: 0.72, handX: 10.6, handY: 7.6, melee: false },
    shotgun: { w: 13.5, h: 5.1, gripX: 0.28, gripY: 0.62, handX: 10.4, handY: 7.8, melee: false },
    laser:   { w: 14.5, h: 4.7, gripX: 0.28, gripY: 0.65, handX: 10.4, handY: 7.8, melee: false },
    sword:   { w: 19.0, h: 3.4, gripX: 0.18, gripY: 0.50, handX: 10.2, handY: 7.6, melee: true },
    grenade: { w: 4.2,  h: 6.4, gripX: 0.50, gripY: 0.58, handX: 10.8, handY: 7.9, melee: false },
    seeker:  { w: 12.2, h: 7.0, gripX: 0.34, gripY: 0.65, handX: 10.0, handY: 7.4, melee: false },
  };

  const PLAYER_FRAMES = [
    'player',
    'player_run1', 'player_run2', 'player_run3',
    'player_jump', 'player_fall',
    'player_attack', 'player_hurt',
  ];

  // Measured logical hand grip anchors (relative to 12x16 player box)
  // so held weapons track the painted Nano Banana hand on every pose.
  const PLAYER_HANDS = {
    player:        { hx: 10.6, hy: 7.6 },
    player_run1:   { hx: 11.8, hy: 6.6 },
    player_run2:   { hx: 10.5, hy: 6.1 },
    player_run3:   { hx: 12.3, hy: 5.8 },
    player_jump:   { hx: 11.8, hy: 3.8 },
    player_fall:   { hx: 11.8, hy: 6.0 },
    player_attack: { hx: 13.6, hy: 6.2 },
    player_hurt:   { hx: 10.2, hy: 7.2 },
  };

  const PATHS = {
    bg_menu:       'assets/maps/bg_menu.jpg',
    player:        'assets/sprites/player.png',
    player_run1:   'assets/sprites/player_run1.png',
    player_run2:   'assets/sprites/player_run2.png',
    player_run3:   'assets/sprites/player_run3.png',
    player_jump:   'assets/sprites/player_jump.png',
    player_fall:   'assets/sprites/player_fall.png',
    player_attack: 'assets/sprites/player_attack.png',
    player_hurt:   'assets/sprites/player_hurt.png',
    boss_guardian: 'assets/sprites/boss_guardian.png',
    boss_wraith:   'assets/sprites/boss_wraith.png',
    key:           'assets/props/key.png',
    heart:         'assets/props/heart.png',
  };
  for (const t of THEME_LIST) {
    PATHS['bg_' + t] = 'assets/maps/bg_' + t + '.jpg';
    PATHS['tile_' + t] = 'assets/maps/tile_' + t + '.jpg';
  }
  for (const [k, v] of Object.entries(ENEMY_FILES)) PATHS['enemy_' + k] = v;
  for (const k of Object.keys(WEAPON_ANCHORS)) PATHS['weapon_' + k] = 'assets/weapons/' + k + '.png';

  const cache = {};     // key -> { img, ok, failed }
  const patterns = {};  // key -> CanvasPattern
  const flashes = {};   // key -> offscreen white-silhouette canvas
  let pending = 0;

  const rootPrefix = () => (typeof window !== 'undefined' && window.__ASSET_ROOT) ? window.__ASSET_ROOT : '';
  const canLoad = () => typeof Image !== 'undefined';

  function pathOf(key) {
    const rel = PATHS[key];
    return rel ? rootPrefix() + rel : null;
  }

  function loadOne(key) {
    if (!canLoad() || cache[key]) return;
    const src = pathOf(key);
    if (!src) return;
    const img = new Image();
    const rec = { img, ok: false, failed: false };
    cache[key] = rec;
    pending++;
    img.onload = () => {
      rec.ok = img.naturalWidth > 0 && img.naturalHeight > 0;
      pending = Math.max(0, pending - 1);
    };
    img.onerror = () => {
      rec.failed = true;
      pending = Math.max(0, pending - 1);
    };
    img.src = src;
  }

  function preload(keys) {
    if (!canLoad() || !Array.isArray(keys)) return;
    for (const k of keys) loadOne(k);
  }

  function preloadLevel(level, isBoss, bossKind = 0) {
    if (!level) return;
    const keys = [...PLAYER_FRAMES, 'key', 'heart'];
    if (level.theme) {
      keys.push('bg_' + level.theme, 'tile_' + level.theme);
    }
    for (const k of Object.keys(WEAPON_ANCHORS)) keys.push('weapon_' + k);
    const seen = new Set();
    for (const e of level.enemies ?? []) {
      if (e && e.type && !seen.has(e.type)) {
        seen.add(e.type);
        keys.push('enemy_' + e.type);
      }
    }
    if (isBoss) {
      if (bossKind === 1) keys.push('boss_guardian');
      else if (bossKind === 2) keys.push('boss_wraith');
      else keys.push('boss_guardian', 'boss_wraith');
    }
    preload(keys);
  }

  function get(key) {
    if (!canLoad()) return null;
    const rec = cache[key];
    if (!rec) return null;
    return rec.ok ? rec.img : null;
  }

  function has(key) {
    return get(key) !== null;
  }

  function pattern(key, ctx) {
    if (!ctx || typeof ctx.createPattern !== 'function') return null;
    const img = get(key);
    if (!img) return null;
    if (patterns[key]) return patterns[key];
    try {
      const p = ctx.createPattern(img, 'repeat');
      if (p) patterns[key] = p;
      return p || null;
    } catch (e) {
      return null;
    }
  }

  // White-silhouette hit flash using source-atop compositing (no getImageData,
  // so it stays completely safe on file:// tainted canvases).
  function flash(key) {
    const img = get(key);
    if (!img) return null;
    if (flashes[key]) return flashes[key];
    if (typeof document === 'undefined' || !document.createElement) return null;
    try {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth || img.width;
      c.height = img.naturalHeight || img.height;
      if (!c.width || !c.height) return null;
      const g = c.getContext('2d');
      if (!g) return null;
      g.drawImage(img, 0, 0);
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, c.width, c.height);
      g.globalCompositeOperation = 'source-over';
      flashes[key] = c;
      return c;
    } catch (e) {
      return null;
    }
  }

  return {
    get,
    has,
    pattern,
    flash,
    preload,
    preloadLevel,
    pathOf,
    THEME_LIST,
    ENEMY_FILES,
    WEAPON_ANCHORS,
    PLAYER_FRAMES,
    PLAYER_HANDS,
    get ready() { return pending === 0; },
  };
})();
window.Assets = Assets;
