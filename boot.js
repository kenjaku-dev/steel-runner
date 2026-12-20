/* =============================================================
 * boot.js — SINGLE SOURCE of engine script load order & HD shell.
 * Every page includes ONLY this file: it writes the styles +
 * canvas + weapon dock + all engine scripts in order. Works from
 * file:// on both index.html and levels/*.html pages.
 * ============================================================= */
(function () {
  const pathStr = String(location.pathname || '');
  const here = (pathStr.split('/').pop() || '');
  const ROOT = (pathStr.includes('/levels/') || here.startsWith('level')) ? '../' : '';
  window.__ASSET_ROOT = ROOT;

  const STYLE =
    'html,body{margin:0;padding:0;height:100%;overflow:hidden;' +
    'background:radial-gradient(circle at 50% 35%,#151b33 0%,#090b14 68%,#05060b 100%);' +
    'font-family:"Segoe UI","Inter",system-ui,-apple-system,"Trebuchet MS",sans-serif}' +
    'body{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px}' +
    '#game{display:block;border-radius:10px;background:#0a0c16;' +
    'box-shadow:0 18px 54px rgba(0,0,0,0.68),0 0 0 1px rgba(130,152,200,0.22);' +
    'cursor:default;touch-action:none}' +
    '#weaponbar{display:none;gap:7px;padding:6px 10px;user-select:none;' +
    'flex-wrap:wrap;justify-content:center;max-width:96vw;' +
    'background:linear-gradient(180deg,rgba(18,24,42,0.88),rgba(9,12,22,0.92));' +
    'backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);' +
    'border:1px solid rgba(148,172,220,0.24);border-radius:14px;' +
    'box-shadow:0 12px 32px rgba(0,0,0,0.55),inset 0 1px 0 rgba(255,255,255,0.08)}' +
    '#weaponbar.on{display:flex}' +
    '.wslot{position:relative;overflow:hidden;display:flex;align-items:center;gap:7px;' +
    'padding:6px 12px;border-radius:8px;cursor:pointer;-webkit-tap-highlight-color:transparent;' +
    'background:rgba(24,30,52,0.72);border:1px solid rgba(130,152,200,0.20);' +
    'color:#9aa7c6;font-weight:700;font-size:12px;letter-spacing:0.05em;' +
    'transition:transform .14s ease,border-color .14s ease,background .14s ease,box-shadow .14s ease,color .14s ease}' +
    '@media (hover:hover){.wslot:hover{transform:translateY(-1px);border-color:var(--wcol,#ffd23f);color:#eef3ff}}' +
    '.wslot.active{transform:translateY(-2px);background:rgba(36,34,48,0.95);' +
    'border-color:var(--wcol,#ffd23f);color:#fff9e8;' +
    'box-shadow:0 4px 16px color-mix(in srgb,var(--wcol,#ffd23f) 34%,transparent),inset 0 1px 0 rgba(255,255,255,0.16)}' +
    '.wcd{position:absolute;left:0;bottom:0;height:3px;width:0%;' +
    'background:linear-gradient(90deg,var(--wcol,#ffd23f),#ffffff);opacity:0.92;pointer-events:none}' +
    '.wkey{display:inline-flex;align-items:center;justify-content:center;font-variant-numeric:tabular-nums;' +
    'min-width:19px;height:18px;padding:0 5px;border-radius:5px;' +
    'background:rgba(130,152,200,0.20);border:1px solid rgba(165,185,225,0.18);' +
    'color:#dce4f7;font-size:11px;' +
    'font-family:"JetBrains Mono","Cascadia Mono",ui-monospace,monospace}' +
    '.wslot.active .wkey{background:var(--wcol,#ffd23f);border-color:transparent;color:#0a0c16;font-weight:800}' +
    '.wicon{width:18px;height:10px;border-radius:2px;flex:none}' +
    '.wicon-img{width:22px;height:14px;object-fit:contain;flex:none;' +
    'filter:drop-shadow(0 1px 2px rgba(0,0,0,0.65))}' +
    '.wname{white-space:nowrap}' +
    '#touchbar{display:none;width:min(96vw,780px);justify-content:space-between;align-items:center;' +
    'gap:8px;padding:4px 6px;user-select:none;touch-action:none}' +
    '#touchbar.on{display:flex}' +
    '.tgroup{display:flex;gap:8px;align-items:center}' +
    '.tbtn{min-width:48px;height:44px;padding:0 12px;border-radius:10px;border:1px solid rgba(130,152,200,0.34);' +
    'background:rgba(18,24,42,0.84);color:#e8eeff;font-weight:800;font-size:13px;letter-spacing:0.04em;' +
    'touch-action:none;user-select:none}' +
    '.tbtn.held{transform:scale(0.95);background:rgba(68,54,22,0.92);border-color:#ffd23f;color:#ffd23f}' +
    '.tbtn-sm{min-width:38px;height:38px;font-size:12px}' +
    '.tbtn-jump{border-color:rgba(79,214,224,0.55);color:#8ff0f6}' +
    '.tbtn-fire{border-color:rgba(255,210,63,0.65);color:#ffd23f}';

  const SCRIPTS = [
    'config/game.config.js', 'config/settings.js', 'systems/records.js',
    'systems/input.js', 'systems/touch.js', 'systems/render.js', 'systems/assets.js',
    'systems/backdrop.js', 'systems/fx.js',
    'systems/physics.js', 'systems/camera.js',
    'weapons/defs.js', 'weapons/pistol.js', 'weapons/shotgun.js',
    'weapons/laser.js', 'weapons/sword.js', 'weapons/grenade.js',
    'weapons/seeker.js', 'weapons/registry.js', 'systems/ui.js', 'systems/hud.js',
    'systems/particles.js', 'vendor/Tone.js', 'audio/tracks.js', 'systems/sound.js',
    'systems/hazards.js', 'entities/bullets.js', 'entities/enemies.js',
    'entities/player.js',
    'bosses/defs.js', 'bosses/guardian.js', 'bosses/wraith.js',
    'entities/boss.js',
    'levels/level.loader.js',
    'screens/screen.menu.js', 'screens/screen.settings.js',
    'screens/screen.game.js', 'screens/screen.pause.js', 'screens/screen.gameover.js',
    'main.js',
  ];

  document.write('<style>' + STYLE + '</style>');
  document.write('<canvas id="game" width="1280" height="720"></canvas>');
  document.write('<div id="weaponbar"></div>');
  document.write('<div id="touchbar"></div>');
  for (const s of SCRIPTS) {
    document.write('<script src="' + ROOT + s + '"><\/script>');
  }
})();
