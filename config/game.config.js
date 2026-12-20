/* =============================================================
 * game.config.js — EVERY game constant lives here (single source).
 * Edit numbers in this file only; never hunt through code.
 * Logical world coordinates stay 480x270; RENDER drives HD backing.
 * ============================================================= */
const CONFIG = {
  TITLE: 'STEEL RUNNER',
  VERSION: '1.0.0',

  // Logical viewport coordinates (level layouts & physics unchanged)
  CANVAS: { width: 480, height: 270 },

  // HD backing buffer target (DPR-aware, 16:9, capped for smooth FPS)
  RENDER: {
    width: 1280,
    height: 720,
    minWidth: 960,
    maxDpr: 2,
    maxWidth: 1920,
    maxHeight: 1080,
  },

  // Fixed-timestep loop: 60 Hz physics + interpolated HD render
  LOOP: { fps: 60, step: 1 / 60, maxFrameTime: 0.1 },

  // Player feel — tune here only (units: logical pixels, seconds)
  PLAYER: {
    w: 12, h: 16,
    speed: 110,         // max run speed px/s
    accel: 900,         // ground acceleration px/s²
    airAccel: 760,      // responsive mid-air steering px/s²
    friction: 1000,     // ground deceleration px/s²
    jumpVel: 245,       // initial jump impulse px/s
    maxJumps: 2,        // double jump: ground jump + one mid-air jump
    airJump: 0.9,       // mid-air jump power (factor of jumpVel)
    gravity: 620,       // px/s²
    maxFall: 260,       // terminal velocity px/s
    jumpCut: 80,        // releasing jump early caps rise (variable jump)
    coyoteTime: 0.08,   // grace period to jump after leaving a ledge
    jumpBuffer: 0.10,   // pressing jump slightly before landing still jumps
    dashSpeed: 265,     // burst horizontal dash speed px/s
    dashDur: 0.16,      // dash duration + i-frame dodge window (s)
    dashCd: 0.72,       // cooldown between dashes (s)
  },

  // Kinesthetic polish & FX limits
  FEEL: {
    apexVy: 32,          // |vy| threshold near jump peak for hang-time
    apexGravScale: 0.68, // gentler gravity while holding jump at apex
    cornerCorrectPx: 4,  // max horizontal nudge when brushing ceiling corner
    turnAccelMult: 1.45, // snappier reversal acceleration on ground
    lookaheadPx: 38,     // directional horizontal camera lead
    deadzoneY: 18,       // calm vertical camera deadzone
    maxParticles: 280,   // hard cap for smooth frame times
  },

  // Difficulty presets — fair damage curve + enemy/boss pacing
  DIFFICULTY: {
    easy:   { damage: 0.5,  playerHealth: 8, enemySpeed: 0.88, bossCooldown: 1.25 },
    normal: { damage: 1.0,  playerHealth: 6, enemySpeed: 1.00, bossCooldown: 1.00 },
    hard:   { damage: 1.25, playerHealth: 5, enemySpeed: 1.12, bossCooldown: 0.86 },
  },

  // Core palette tokens — dark steel + amber accent + crisp cyan/crimson
  COLORS: {
    bg:        '#0a0c16',
    bg2:       '#121626',
    panel:     'rgba(14, 18, 32, 0.84)',
    panelSolid:'#14192c',
    panelLine: 'rgba(130, 152, 200, 0.28)',
    panelGlow: 'rgba(255, 210, 63, 0.22)',
    text:      '#f0f4ff',
    textDim:   '#93a0bd',
    primary:   '#ffd23f',   // primary accent (selection / CTA)
    secondary: '#4fd6e0',   // secondary tech accent
    danger:    '#ff5d6c',
    success:   '#5ce085',
    warning:   '#ff9f45',
  },

  // Offline-safe typography & spacing tokens (logical px, rendered crisp in HD)
  UI: {
    font: "'Segoe UI', 'Inter', system-ui, -apple-system, 'Trebuchet MS', sans-serif",
    fontDisplay: "'Segoe UI', 'Inter', system-ui, -apple-system, 'Trebuchet MS', sans-serif",
    fontMono: "'JetBrains Mono', 'Cascadia Mono', 'SFMono-Regular', ui-monospace, monospace",
    sizeTitle: 28,   // page titles
    sizeItem: 10,    // menu rows / body
    sizeSmall: 7,    // hints / badges / labels
    rowH: 24,        // vertical rhythm of list rows
    pad: 24,         // page margin
  },
};
window.CONFIG = CONFIG;
