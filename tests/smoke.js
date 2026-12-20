/* Smoke test: run the game's real JS in a simulated browser and
 * verify the 60FPS loop, screen switching, input and settings persistence.
 * Levels are self-contained PAGES now (levels/levelN.html): the test
 * simulates page navigation with a location stub and runs each page's
 * inline level-data script when the player "arrives" on it. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const DIR = path.resolve(__dirname, '..');

/* ---------- browser stubs ---------- */
const ctxMock = {
  imageSmoothingEnabled: true, imageSmoothingQuality: 'high',
  fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter',
  shadowBlur: 0, shadowColor: 'transparent',
  globalCompositeOperation: 'source-over',
  font: '', textAlign: '', textBaseline: '', globalAlpha: 1,
  fillRect() {}, strokeRect() {}, fillText() {}, clearRect() {},
  setTransform() {}, resetTransform() {},
  save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
  beginPath() {}, arc() {}, ellipse() {}, stroke() {}, rect() {}, clip() {},
  roundRect() {}, quadraticCurveTo() {}, bezierCurveTo() {}, setLineDash() {},
  moveTo() {}, lineTo() {}, closePath() {}, fill() {},
  drawImage() {},
  createPattern: () => ({}),
  createLinearGradient: () => ({ addColorStop() {} }),  // skies
  createRadialGradient: () => ({ addColorStop() {} }),  // fx vignette
};
const canvasMock = {
  getContext: () => ctxMock,
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
  addEventListener() {},
  style: {}, width: 1280, height: 720,
};
// the DOM weapon strip records toggle calls so asserts can verify it
const weaponBarState = {};
const weaponBarMock = {
  classList: {
    toggle(c, v) { weaponBarState[c] = v; },
    contains: (c) => Boolean(weaponBarState[c]),
  },
  innerHTML: '',
  dataset: {},
  addEventListener() {},
  querySelectorAll: () => [],
  offsetHeight: 48,
};
globalThis.document = {
  readyState: 'complete',
  getElementById: (id) =>
    id === 'game' ? canvasMock : id === 'weaponbar' ? weaponBarMock : null,
  createElement: () => ({
    width: 0, height: 0,
    getContext: () => ctxMock,
  }),
};
globalThis.window = globalThis;
globalThis.innerWidth = 1440;
globalThis.innerHeight = 810;
globalThis.devicePixelRatio = 1;
globalThis.location = { href: '', pathname: '/index.html', search: '' }; // navigation stub (screens/pages set href)
const store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
};
// minimal DOM event system (Node's globalThis lacks addEventListener)
const listeners = {};
globalThis.addEventListener = (type, fn) => { (listeners[type] ??= []).push(fn); };
globalThis.removeEventListener = () => {};
globalThis.dispatchEvent = (ev) => {
  (listeners[ev.type] || []).forEach((fn) => fn(ev));
  return true;
};
let rafCb = null;
globalThis.requestAnimationFrame = (cb) => { rafCb = cb; return 0; };
let now = 0;
function pump(frames, stepMs = 16.667) {
  for (let i = 0; i < frames; i++) {
    now += stepMs;
    const cb = rafCb; rafCb = null;
    if (!cb) throw new Error('loop stopped requesting frames!');
    cb(now);
  }
}
function key(k, type = 'keydown') {
  const ev = new Event(type);
  ev.key = k;
  globalThis.dispatchEvent(ev);
  if (type === 'keydown') {
    // simulate a full tap: press + release (so a second tap is a new edge)
    const up = new Event('keyup');
    up.key = k;
    globalThis.dispatchEvent(up);
  }
}
function press(k) { // hold a key down (no release)
  const ev = new Event('keydown');
  ev.key = k;
  globalThis.dispatchEvent(ev);
}
function release(k) {
  const ev = new Event('keyup');
  ev.key = k;
  globalThis.dispatchEvent(ev);
}

/* ---------- level pages: data lives in ONE file per level ---------- */
// levels/levelN.html carries its data in <script id="level-data">;
// "opening the page" = running that script, which registers the level
// at its absolute slot (LevelLoader.solo) and boots into the game.
function dataScript(n) {
  const html = fs.readFileSync(`${DIR}/levels/level${n}.html`, 'utf8');
  const m = html.match(/<script id="level-data">([\s\S]*?)<\/script>/);
  if (!m) throw new Error(`levels/level${n}.html has no level-data script`);
  return m[1];
}
function gotoPage(n) {
  vm.runInThisContext(dataScript(n), { filename: `levels/level${n}.html#level-data` });
  Game.switchTo('game'); // the page boots straight into the game
  pump(2);
}

/* ---------- load all game files as ONE script (shared scope) ---------- */
// canonical file list parsed from boot.js (single source of truth —
// the smoke test can never forget a file again)
const files = [...fs.readFileSync(`${DIR}/boot.js`, 'utf8').matchAll(/'([^']+\.js)'/g)]
  .map((m) => m[1]);
if (!files.includes('main.js')) throw new Error('boot.js file list parse failed');
let src = files.map((f) => fs.readFileSync(`${DIR}/${f}`, 'utf8')).join('\n;\n');
vm.runInThisContext(src, { filename: 'game.concat.js' });

/* ---------- assertions ---------- */
const assert = require('assert');
let last = 'menu';
const orig = Game.switchTo;
Game.switchTo = (n, s) => { last = n; return orig(n, s); };

let boxesDrawn = 0;
const origBox = Render.box;
const origRoundBox = Render.roundBox;
Render.box = (...a) => { boxesDrawn++; return origBox(...a); };
Render.roundBox = (...a) => { boxesDrawn++; return origRoundBox(...a); };

assert.strictEqual(typeof CONFIG, 'object', 'CONFIG missing');
assert.strictEqual(typeof Game, 'object', 'Game missing');
assert.strictEqual(typeof ScreenMenu, 'object', 'ScreenMenu missing');

pump(30); // 0.5s on menu
assert.ok(boxesDrawn > 10, 'menu never drew');

// menu: down -> SETTINGS -> enter
key('ArrowDown'); pump(2); key('Enter'); pump(5);
assert.strictEqual(last, 'settings', 'did not switch to settings');

// settings: right -> musicVol 6 -> 7, persisted
key('ArrowRight'); pump(2);
assert.strictEqual(Settings.data.musicVol, 7, 'musicVol not changed');
assert.strictEqual(JSON.parse(store['steel-runner.settings.v1']).musicVol, 7, 'settings not saved to localStorage');

// toggle + choice rows
key('ArrowDown'); pump(1); // SFX VOL
key('ArrowDown'); pump(1); // SCREEN SHAKE
key('Enter'); pump(1);
assert.strictEqual(Settings.data.screenShake, false, 'toggle did not flip');
key('ArrowDown'); pump(1); key('ArrowDown'); pump(1); // DIFFICULTY
key('ArrowRight'); pump(1);
assert.strictEqual(Settings.data.difficulty, 'hard', 'choice did not cycle');

// back to menu; START opens the first level PAGE (navigation model)
key('Escape'); pump(2);
assert.strictEqual(last, 'menu', 'ESC did not return to menu');
key('Enter'); pump(5);
assert.strictEqual(location.href, 'levels/level1.html', 'START did not open the level 1 page');
location.href = ''; // simulate the browser arriving on levels/level1.html
gotoPage(1);
assert.strictEqual(last, 'game', 'level 1 page did not boot the game');
assert.strictEqual(globalThis.__game.levelIndex, 0, 'level 1 page not on slot 0');

/* ---------- step 2: player physics ---------- */
const p = globalThis.__game.player;

// run right (hold) — player must move
const startX = p.x;
press('ArrowRight'); pump(30);
assert.ok(p.x > startX + 30, 'player did not move right, dx=' + (p.x - startX));
release('ArrowRight');

// full-height jump (hold) — must leave ground, rise >= 40px, land back
const groundY = p.y;
press(' '); pump(4);
assert.ok(!p.grounded, 'player did not jump');
let minY = p.y;
for (let i = 0; i < 30; i++) { pump(1); if (p.y < minY) minY = p.y; }
release(' ');
for (let i = 0; i < 60; i++) { pump(1); if (p.y < minY) minY = p.y; }
assert.ok(groundY - minY >= 40, 'jump too low: ' + (groundY - minY));
assert.ok(p.grounded, 'player did not land');
assert.ok(Math.abs(p.y - groundY) < 1, 'player did not return to ground level');

// short tap jump — variable jump must cut the rise short
press(' '); pump(1); release(' ');
let minY2 = p.y;
for (let i = 0; i < 40; i++) { pump(1); if (p.y < minY2) minY2 = p.y; }
assert.ok(groundY - minY2 < groundY - minY, 'jump cut did not shorten hop');
assert.ok(p.grounded, 'player did not land after hop');

// double jump: a second mid-air press adds a real second stage
const djy = p.y;
press(' '); pump(4);                       // stage 1: leave the ground
assert.ok(!p.grounded, 'player did not jump (stage 1)');
let apex1 = p.y;
for (let i = 0; i < 14; i++) { pump(1); if (p.y < apex1) apex1 = p.y; }
release(' '); pump(1);                     // a real tap releases between presses
press(' '); pump(2);                       // stage 2: air jump
assert.ok(p.vy < -100, 'double jump did not fire, vy=' + p.vy);
let apex2 = apex1;
for (let i = 0; i < 34; i++) { pump(1); if (p.y < apex2) apex2 = p.y; }
release(' ');
for (let i = 0; i < 80; i++) { pump(1); if (p.y < apex2) apex2 = p.y; }
assert.ok(p.grounded, 'player did not land after double jump');
assert.ok(djy - apex2 > djy - apex1 + 15,
  'air jump added no height: ' + (djy - apex1) + ' -> ' + (djy - apex2));

/* ---------- step 3: weapons ---------- */
assert.strictEqual(p.weapon, 0, 'default weapon not pistol');

// pistol tap-fire: exactly one bullet, travelling right
key('x'); pump(1);
assert.strictEqual(Bullets.count(), 1, 'pistol did not spawn one bullet');
const b = Bullets.first();
const bx = b.x;
pump(10);
assert.ok(b.x > bx + 30, 'bullet did not travel (dx=' + (b.x - bx) + ')');

// bullet dies on the left wall
press('ArrowLeft'); pump(1); release('ArrowLeft'); // face left during a real tick
Bullets.clear();
key('x'); pump(1);
pump(30);
assert.strictEqual(Bullets.count(), 0, 'bullet did not die on wall');

// shotgun: 5 pellets, expire by range
key('2'); pump(6); // swap cooldown ~0.08s must elapse
assert.strictEqual(p.weapon, 1, 'did not switch to shotgun');
key('x'); pump(1);
assert.ok(Bullets.count() >= 5, 'shotgun pellets missing');
pump(60);
assert.strictEqual(Bullets.count(), 0, 'shotgun pellets did not expire');

// laser: cooldown respected, then a second shot allowed
key('3'); pump(6); // swap cooldown
assert.strictEqual(p.weapon, 2, 'did not switch to laser');
press('ArrowRight'); pump(1); release('ArrowRight'); // face right during a real tick
key('x'); pump(1);
const c1 = Bullets.count();
assert.strictEqual(c1, 1, 'laser did not fire');
key('x'); pump(1);
assert.strictEqual(Bullets.count(), c1, 'cooldown not respected');
pump(40); // > 0.6s fireRate
key('x'); pump(1);
assert.strictEqual(Bullets.count(), c1 + 1, 'no second shot after cooldown');
Bullets.clear();

// Q/E cycling wraps around the weapon list
key('q'); pump(1);
assert.strictEqual(p.weapon, 1, 'Q cycle failed');
key('q'); pump(1);
assert.strictEqual(p.weapon, 0, 'Q cycle wrap failed');
key('e'); pump(1);
assert.strictEqual(p.weapon, 1, 'E cycle failed');
key('1'); pump(6);

// hold-to-autofire with pistol
const c0 = Bullets.count();
press('x'); pump(60);
release('x');
assert.ok(Bullets.count() >= c0 + 3, 'hold-to-fire did not autofire, count=' + Bullets.count());
Bullets.clear();

// sword (melee): one swing kills everything in its arc, then expires
key('4'); pump(14); // swap + residual pistol autofire cooldown (0.22s) must elapse
assert.strictEqual(p.weapon, 3, 'did not switch to sword');
Enemies.spawnAll([{ type: 'walker', x: p.x + 26, y: 236 }]);
p.facing = 1;
key('x'); pump(2); // hit lands this tick; the corpse is swept next tick
assert.strictEqual(Enemies.count(), 0, 'sword slash did not kill the enemy in reach');
assert.ok(Bullets.count() >= 1, 'slash hitbox missing');
pump(15); // the strike motion (0.14s) must end
assert.strictEqual(Bullets.count(), 0, 'slash hitbox lingered');
Bullets.clear();

// grenade (key 5): lobbed, falls under gravity, the blast kills nearby
p.x = 560; p.y = 230; p.vx = 0; p.vy = 0; // clear corridor over the level's pit
key('5'); pump(9); // swap + residual autofire cooldown must elapse
assert.strictEqual(p.weapon, 4, 'did not switch to grenade');
Enemies.spawnAll([{ type: 'walker', x: p.x + 90, y: 236 }]);
p.facing = 1;
key('x'); pump(1);
const g = Bullets.first();
assert.ok(g, 'grenade did not fire');
assert.ok(g.grav > 0, 'grenade carries no gravity');
assert.ok(g.bomb, 'grenade is not flagged as a bomb');
assert.ok(g.vy < 0, 'grenade did not lob upward');
pump(90); // ~1.5s: lob, fall, detonate — the blast sweeps the walker
assert.strictEqual(Enemies.count(), 0, 'grenade blast did not kill the walker');
assert.strictEqual(Bullets.count(), 0, 'grenade did not explode');
Bullets.clear();

// seeker (key 6): fired AWAY from a flyer behind + above, it steers back
key('6'); pump(9);
assert.strictEqual(p.weapon, 5, 'did not switch to seeker');
Enemies.spawnAll([{ type: 'flyer', x: p.x - 60, y: 90 }]);
Enemies.list()[0].hp = 1; // one homing hit must finish it
p.facing = 1;
key('x'); pump(1);
const sk = Bullets.first();
assert.ok(sk && sk.seek, 'seeker did not fire with homing');
let turned = false;
for (let i = 0; i < 240 && Enemies.count() > 0; i++) {
  pump(1);
  if (Bullets.count() > 0 && Bullets.list()[0].vx < 0) turned = true;
}
assert.ok(turned, 'seeker never steered back toward the target');
assert.strictEqual(Enemies.count(), 0, 'seeker did not kill the enemy it homed onto');
Bullets.clear();

/* ---------- step 4: enemies ---------- */
// explicit spawns (independent of level content); world.enemies stays
// the same array because spawnAll mutates it in place
Enemies.spawnAll([
  { type: 'walker', x: 300, y: 236 },
  { type: 'walker', x: 700, y: 236 },
  { type: 'flyer',  x: 500, y: 90 },
  { type: 'turret', x: 640, y: 234 },
]);
assert.strictEqual(Enemies.count(), 4, 'expected 4 enemies spawned');

// walker patrols
const w1 = Enemies.list()[0];
const wx = w1.x;
pump(30);
assert.ok(Math.abs(w1.x - wx) > 5, 'walker does not patrol');

// shoot walker1 twice with pistol -> dies
p.x = w1.x - 24; p.y = 230; p.vx = 0; p.vy = 0; p.facing = 1;
key('1'); pump(6);
key('x'); pump(15);
key('x'); pump(15);
assert.strictEqual(Enemies.count(), 3, 'walker did not die after 2 pistol shots');

// laser pierces walker2 + flyer lined up to the LEFT, then dies on wall
const w2 = Enemies.list()[0];
const fl = Enemies.list()[1];
w2.x = 60; w2.y = 236; w2.x0 = 60;
fl.x = 40; fl.baseY = 234; fl.y = 234; fl.x0 = 40; fl.t = 0; fl.dir = -1; fl.amp = 2;
p.x = 100; p.y = 230; p.vx = 0; p.vy = 0;
press('ArrowLeft'); pump(1); release('ArrowLeft'); // face left during a real tick
key('3'); pump(6);         // laser + swap cooldown
key('x'); pump(1);
pump(20);
assert.strictEqual(Enemies.count(), 1, 'laser did not pierce both enemies');
Bullets.clear();

// contact damage: overlap the turret
const tu = Enemies.list()[0];
assert.strictEqual(tu.type, 'turret', 'expected turret remaining');
p.hp = p.maxHp; p.invincibleT = 0;
p.x = tu.x - 4; p.y = 230; p.vx = 0; p.vy = 0;
pump(2);
assert.ok(p.hp < p.maxHp, 'contact damage did not apply');

// turret shoots the player at range
p.hp = p.maxHp; p.invincibleT = 0;
tu.cooldown = 0.1; // deterministic first shot
p.x = tu.x - 100; p.y = 230; p.vx = 0; p.vy = 0;
const hpBefore = p.hp;
pump(120);
assert.ok(p.hp < hpBefore, 'turret bullet did not hit player');

// death -> game over screen -> RETRY restores at checkpoint/spawn
p.hp = 1; p.invincibleT = 0;
p.hurt(1, 1);
assert.strictEqual(p.deaths, 1, 'death not counted');
assert.strictEqual(Bullets.count(), 0, 'bullets not cleared on death');
pump(2);
assert.strictEqual(last, 'gameover', 'death did not open game over');
key('Enter'); pump(2); // RETRY (first item)
assert.strictEqual(last, 'game', 'RETRY did not return to game');
assert.strictEqual(p.dead, false, 'player still dead after retry');
assert.strictEqual(p.hp, p.maxHp, 'hp not restored on retry');
const sp = globalThis.__game.level.spawn;
assert.strictEqual(Math.round(p.x), sp.x, 'did not respawn at spawn point');

// run 2 seconds of gameplay loop
boxesDrawn = 0;
pump(120);
assert.ok(boxesDrawn > 100, 'game screen never drew');

/* ---------- pause / game over wiring ---------- */
// ESC pauses instead of quitting
key('Escape'); pump(2);
assert.strictEqual(last, 'pause', 'ESC did not open pause');
key('Enter'); pump(2); // RESUME (first item) — must keep the world
assert.strictEqual(last, 'game', 'pause RESUME did not return to game');
assert.ok(p.hp > 0, 'hp lost across pause round-trip');

// RESTART LEVEL from pause: fresh attempt on the same level
key('Escape'); pump(2);
key('ArrowDown'); pump(1); key('Enter'); pump(2);
assert.strictEqual(last, 'game', 'pause RESTART did not relaunch');
assert.strictEqual(globalThis.__game.levelIndex, 0, 'restart changed level');
const p2 = globalThis.__game.player; // restart re-entered: fresh player
assert.strictEqual(p2.hp, p2.maxHp, 'restart did not reset hp');

// pause -> QUIT TO MENU: navigates back to the hub page
key('Escape'); pump(2);
key('ArrowDown'); pump(1); key('ArrowDown'); pump(1); key('Enter'); pump(2);
assert.strictEqual(location.href, '../index.html', 'pause QUIT did not navigate to the hub');
location.href = '';

/* ---------- step 5: level pages & door navigation ---------- */
// structure: every level is ONE self-contained page in levels/
for (let i = 1; i <= 10; i++) {
  const html = fs.readFileSync(`${DIR}/levels/level${i}.html`, 'utf8');
  assert.ok(html.includes(`__START_LEVEL = ${i}`), `levels/level${i}.html start-level hook wrong`);
  assert.ok(html.includes('id="level-data"'), `levels/level${i}.html missing its data block`);
  assert.ok(html.includes('src="../boot.js"'), `levels/level${i}.html must load ../boot.js`);
}
assert.strictEqual(LevelLoader.isBoss(4), true, 'level 5 must be boss');
assert.ok(!LevelLoader.isBoss(3), 'level 4 must not be boss');
assert.strictEqual(LevelLoader.isBoss(9), true, 'level 10 must be boss');
assert.ok(!LevelLoader.isBoss(8), 'level 9 must not be boss');

// page 1: touch the open door -> navigate to level2.html
gotoPage(1);
let gp = globalThis.__game.player;
gp.x = 1652; gp.y = 230; gp.vx = 0; gp.vy = 0;
pump(3);
assert.strictEqual(location.href, 'level2.html', 'door did not navigate to level2.html');

// arrive on page 2: its door is LOCKED (key mechanic)
location.href = '';
gotoPage(2);
gp = globalThis.__game.player;
gp.x = 1832; gp.y = 230; gp.vx = 0; gp.vy = 0;
pump(3);
assert.strictEqual(location.href, '', 'locked door must not navigate');

// grab the key floating above its platform
gp.x = 1302; gp.y = 138; gp.vx = 0; gp.vy = 0;
pump(2);
assert.strictEqual(globalThis.__game.hasKey, true, 'key not picked up');

// door opens now -> level3.html
gp.x = 1832; gp.y = 230; gp.vx = 0; gp.vy = 0;
pump(3);
assert.strictEqual(location.href, 'level3.html', 'keyed door did not navigate to level3.html');

// page 3 -> page 4
location.href = '';
gotoPage(3);
gp = globalThis.__game.player;
gp.x = 1752; gp.y = 230; gp.vx = 0; gp.vy = 0;
pump(3);
assert.strictEqual(location.href, 'level4.html', 'level 3 door did not navigate');

// page 4 -> page 5 (boss arena)
location.href = '';
gotoPage(4);
gp = globalThis.__game.player;
gp.x = 1952; gp.y = 230; gp.vx = 0; gp.vy = 0;
pump(3);
assert.strictEqual(location.href, 'level5.html', 'level 4 door did not navigate to the boss page');

// arrive on the boss page; pause QUIT returns to the hub
location.href = '';
gotoPage(5);
assert.strictEqual(globalThis.__game.levelIndex, 4, 'game did not load the boss page');
assert.ok(globalThis.__game.world.boss, 'boss missing on the boss page');
key('Escape'); pump(2);
assert.strictEqual(last, 'pause', 'ESC did not open pause on the boss page');
key('ArrowDown'); pump(1); key('ArrowDown'); pump(1); key('Enter'); pump(2);
assert.strictEqual(location.href, '../index.html', 'pause QUIT did not navigate to the hub');
location.href = '';

/* ---------- step 6: boss (page 5 — MECHA GUARDIAN) ---------- */
// arrive fresh on the boss page (its page-data is already registered)
gotoPage(5);
assert.strictEqual(globalThis.__game.levelIndex, 4, 'not on the boss page');
const boss = globalThis.__game.world.boss;
assert.ok(boss, 'boss not created');
assert.strictEqual(boss.hp, 45, 'boss should start at 45 hp');
assert.deepStrictEqual(boss.notches, [30, 15], 'guardian notches wrong');
const bp = globalThis.__game.player; // fresh player object after re-enter

// phase 1: grounded — slam shockwaves must fire (jumpable waves)
pump(150);
assert.ok(Bullets.countHostile() >= 1, 'boss phase 1 produced no shockwaves');

// phase 2 at hp <= 30: takes off and hovers high (double-jump shots connect)
boss.hurt(16);                    // 45 - 16 = 29 -> phase 2
pump(60);
assert.strictEqual(boss.phase, 2, 'boss did not enter phase 2');
assert.ok(boss.y < 150, 'boss did not take off in phase 2, y=' + boss.y);

// spread shots in phase 2
pump(130);
assert.ok(Bullets.countHostile() >= 1, 'boss phase 2 produced no spread shots');

// phase 3 (rage) at hp <= 15
boss.hurt(15);                    // 29 - 15 = 14 -> phase 3
pump(1);
assert.strictEqual(boss.phase, 3, 'boss did not enter phase 3');
boss.hurt(5);
assert.strictEqual(boss.hp, 9, 'boss hp math off');

// player death -> game over -> RETRY -> boss resets (fair retry)
Bullets.clear();
bp.hp = 1; bp.invincibleT = 0;
bp.hurt(1, 1);                    // dies (hard difficulty multiplier)
pump(2);
assert.strictEqual(last, 'gameover', 'death did not open game over');
key('Enter'); pump(2);            // RETRY
assert.strictEqual(last, 'game', 'RETRY did not return to game');
pump(1);                          // boss notices the deaths change on its tick
assert.strictEqual(boss.hp, 45, 'boss did not reset after player death');
assert.strictEqual(bp.dead, false, 'player still dead after retry');
assert.strictEqual(bp.hp, bp.maxHp, 'player hp not restored');
assert.strictEqual(Bullets.count(), 0, 'bullets not cleared on death');

// final blow -> door unlocks -> victory -> next level (level6.html)
boss.hurt(45);
pump(2);
assert.ok(boss.hp <= 0, 'boss did not die');
bp.x = 892; bp.y = 230; bp.vx = 0; bp.vy = 0;   // boss door at x 900
pump(3);
assert.strictEqual(globalThis.__game.victory, true, 'boss door did not trigger victory');
key('Enter'); pump(2);
assert.strictEqual(location.href, 'level6.html', 'L5 mid-boss victory Enter must continue to level6.html');
location.href = '';
// the victory saves CONTINUE progress pointing at the next world
assert.strictEqual(LevelLoader.progress(), 6, 'victory did not save CONTINUE progress');

/* ---------- step 6b: new enemies (hopper / bomber / charger) ---------- */
gotoPage(6); // fresh jungle page — room to test every new behaviour
const np = globalThis.__game.player;

// HOPPER: crouch telegraph -> leap arc at the player
Enemies.spawnAll([{ type: 'hopper', x: 300, y: 236 }]);
const hop = Enemies.list()[0];
hop.cooldown = 0; // ready immediately
np.hp = np.maxHp; np.invincibleT = 0;
np.x = 340; np.y = 230; np.vx = 0; np.vy = 0;
let leapt = false, hopMin = hop.y;
for (let i = 0; i < 120; i++) {
  pump(1);
  if (hop.y < hopMin) hopMin = hop.y;
  if (hop.state === 'leap') leapt = true;
}
assert.ok(leapt, 'hopper never leapt');
assert.ok(hop.y - hopMin > 20, 'hopper leap arc too flat');
Enemies.clear(); Bullets.clear();

// BOMBER: drops a gravity bomb; it detonates on the ground near you
// (x 600 is a clear column on the jungle page: no canopy shelf above)
Enemies.spawnAll([{ type: 'bomber', x: 600, y: 90 }]);
const bo = Enemies.list()[0];
np.hp = np.maxHp; np.invincibleT = 0;
np.x = 600; np.y = 230; np.vx = 0; np.vy = 0;
bo.cooldown = 0.01; bo.baseY = 90; bo.y = 90; bo.t = 0;
pump(30);
assert.ok(bo.bombs >= 1, 'bomber never dropped a bomb');
const bomb = Bullets.list().find((bm) => bm.bomb);
assert.ok(bomb, 'dropped bomb missing');
assert.ok(bomb.grav > 0, 'bomb carries no gravity');
const hpBeforeBomb = np.hp;
pump(120); // the bomb falls ~0.9s, then the blast / hit lands
assert.ok(np.hp < hpBeforeBomb, 'bomb did not hurt the player');
Enemies.clear(); Bullets.clear();

// CHARGER: white tell flash, then a fast dash (stuns when blocked)
Enemies.spawnAll([{ type: 'charger', x: 500, y: 234 }]);
const ch = Enemies.list()[0];
np.hp = np.maxHp; np.invincibleT = 0;
np.x = 560; np.y = 230; np.vx = 0; np.vy = 0;
let told = false, dashed = false;
for (let i = 0; i < 150; i++) {
  pump(1);
  if (ch.state === 'tell') told = true;
  if (ch.state === 'dash') dashed = true;
}
assert.ok(told, 'charger never telegraphed');
assert.ok(dashed, 'charger never dashed');
assert.ok(Math.abs(ch.x - 500) > 20, 'charger dash did not move it');
Enemies.clear(); Bullets.clear();

// PICKUPS: heal one heart when hurt; stay available at full health
const pk = globalThis.__game.level.pickups[0];
np.x = pk.x - 2; np.y = pk.y - 6; np.vx = 0; np.vy = 0;
pump(3); // standing on the heart at FULL health: must not consume it
assert.strictEqual(globalThis.__game.collectedCount, 0, 'pickup consumed at full health');
np.hp = 1;
pump(3);
assert.strictEqual(globalThis.__game.collectedCount, 1, 'pickup did not get used');
assert.ok(np.hp > 1, 'pickup did not restore hp');

/* ---------- step 6c: door navigation for the new worlds ---------- */
// page 6 -> page 7 (jungle)
location.href = '';
gotoPage(6);
gp = globalThis.__game.player;
gp.x = 2012; gp.y = 230; gp.vx = 0; gp.vy = 0;
pump(3);
assert.strictEqual(location.href, 'level7.html', 'level 6 door did not navigate');

// page 7 -> page 8 (keyed vault: grab the key first)
location.href = '';
gotoPage(7);
gp = globalThis.__game.player;
gp.x = 918; gp.y = 98; gp.vx = 0; gp.vy = 0;
pump(2);
assert.strictEqual(globalThis.__game.hasKey, true, 'level 7 key not picked up');
gp.x = 2012; gp.y = 230; gp.vx = 0; gp.vy = 0;
pump(3);
assert.strictEqual(location.href, 'level8.html', 'keyed level 7 door did not navigate');

// page 8 -> page 9 (sky)
location.href = '';
gotoPage(8);
gp = globalThis.__game.player;
gp.x = 2112; gp.y = 230; gp.vx = 0; gp.vy = 0;
pump(3);
assert.strictEqual(location.href, 'level9.html', 'level 8 door did not navigate');

// page 9 -> page 10 (final boss arena)
location.href = '';
gotoPage(9);
gp = globalThis.__game.player;
gp.x = 2112; gp.y = 230; gp.vx = 0; gp.vy = 0;
pump(3);
assert.strictEqual(location.href, 'level10.html', 'level 9 door did not navigate to the final boss');

/* ---------- step 6d: boss 2 — VOLT WRAITH (page 10) ---------- */
// pause QUIT returns to the hub from a mid-run page too
location.href = '';
gp.x = 100; gp.y = 230; gp.vx = 0; gp.vy = 0; // step out of the door first
pump(2);
key('Escape'); pump(2);
assert.strictEqual(last, 'pause', 'ESC did not open pause after level 9');
key('ArrowDown'); pump(1); key('ArrowDown'); pump(1); key('Enter'); pump(2);
assert.strictEqual(location.href, '../index.html', 'pause QUIT did not navigate to the hub');
location.href = '';

// arrive fresh on the final boss page
gotoPage(10);
assert.strictEqual(globalThis.__game.levelIndex, 9, 'not on the final boss page');
const wraith = globalThis.__game.world.boss;
assert.ok(wraith, 'wraith not created');
assert.strictEqual(wraith.name, 'VOLT WRAITH', 'wrong boss name');
assert.strictEqual(wraith.hp, 80, 'wraith should start at 80 hp');
assert.deepStrictEqual(wraith.notches, [52, 26], 'wraith notches wrong');
const fp = globalThis.__game.player;
fp.invincibleT = 99999; // keep the run alive while the boss attacks

// phase 1: rotating radial electric bursts
pump(200);
assert.ok(Bullets.countHostile() >= 1, 'wraith phase 1 produced no radial shots');

// phase 2 at hp <= 52: telegraphed dive crashes begin
wraith.hurt(29);                    // 80 - 29 = 51 -> phase 2
pump(1);                            // the phase change lands on the boss's tick
assert.strictEqual(wraith.phase, 2, 'wraith did not enter phase 2');
let dove = false;
for (let i = 0; i < 240; i++) { pump(1); if (wraith.state === 'dive') dove = true; }
assert.ok(dove, 'wraith never dive-crashed in phase 2');
assert.ok(Bullets.countHostile() >= 1, 'wraith phase 2 produced no shots');

// phase 3 (rage) at hp <= 26
wraith.hurt(26);                    // 51 - 26 = 25 -> phase 3
pump(1);
assert.strictEqual(wraith.phase, 3, 'wraith did not enter phase 3');
wraith.hurt(16);
assert.strictEqual(wraith.hp, 9, 'wraith hp math off');

// final blow -> door unlocks -> victory -> hub page
wraith.hurt(80);
pump(2);
assert.ok(wraith.hp <= 0, 'wraith did not die');
fp.x = 1492; fp.y = 230; fp.vx = 0; fp.vy = 0;   // boss door at x 1500
pump(3);
assert.strictEqual(globalThis.__game.victory, true, 'wraith door did not trigger victory');
key('Enter'); pump(2);
assert.strictEqual(location.href, '../index.html', 'victory did not navigate to the hub');
location.href = '';
// CONTINUE progress caps at the final world (replayable)
assert.strictEqual(LevelLoader.progress(), 10, 'final victory did not keep progress at 10');

// keyup clears held state without crashing
key('ArrowLeft', 'keyup'); key('a', 'keyup'); pump(10);

// FPS counter on
Settings.data.showFps = true; pump(10);

/* ---------- step 7: hub page (boot.js = single source) ---------- */
const idxHtml = fs.readFileSync(`${DIR}/index.html`, 'utf8');
assert.ok(idxHtml.includes('boot.js'), 'index.html must load boot.js');
assert.ok(idxHtml.includes('URLSearchParams'), 'index.html lost the ?level deep link');
assert.ok(idxHtml.includes("location.href = 'levels/level'"), 'hub ?level redirect must go to levels/');
assert.ok(idxHtml.includes('Number(q) <= 10'), 'hub deep link lost levels 6-10');

// the old per-level launchers/data files must be gone (one page per level)
for (let i = 1; i <= 10; i++) {
  assert.ok(!fs.existsSync(`${DIR}/level${i}.html`), `old root level${i}.html still exists`);
  assert.ok(!fs.existsSync(`${DIR}/levels/level${i}.js`), `old levels/level${i}.js still exists`);
}

/* ---------- step 8: polish systems (particles / sound / shake) ---------- */
// particles spawn and decay
Particles.clear();
Particles.burst(100, 100, 10, '#ff0000');
Particles.puff(100, 100);
Particles.spark(100, 100, '#00ff00');
assert.ok(Particles.count() >= 14, 'particles did not spawn');
for (let i = 0; i < 60; i++) Particles.update(1 / 60);
assert.strictEqual(Particles.count(), 0, 'particles never decayed');

// sound system must exist and no-op safely without WebAudio
assert.strictEqual(typeof Sound.play, 'function', 'Sound.play missing');
Sound.play('pistol'); Sound.play('slam'); Sound.play('victory');
Sound.play('heal'); Sound.play('boom'); Sound.play('tell'); Sound.play('dive');
Sound.startMusic('game'); Sound.startMusic('boss'); Sound.stopMusic();

// camera shake honors the user setting and decays
assert.strictEqual(typeof Camera.shake, 'function', 'Camera.shake missing');
Settings.data.screenShake = false;
Camera.shake(3, 0.25);
assert.ok(!Camera.shaking, 'shake must respect the OFF setting');
Settings.data.screenShake = true;
Camera.shake(3, 0.25);
assert.ok(Camera.shaking, 'camera shake did not start');
Camera.update(0.3);
assert.ok(!Camera.shaking, 'camera shake never ended');

/* ---------- step 9: graphics overhaul (backdrop / fx / hud) ---------- */
// backdrop: every theme draws without crashing (gradients, parallax, motes)
assert.strictEqual(typeof Backdrop.draw, 'function', 'Backdrop.draw missing');
for (const theme of ['grass', 'desert', 'mine', 'factory', 'boss', 'jungle', 'ice', 'sky', 'volcano', 'core']) {
  Backdrop.draw(theme, 120, 40, 1.5);
}

// fx: scanlines/vignette draw, hit pulse + flash decay through update
assert.strictEqual(typeof Fx.draw, 'function', 'Fx.draw missing');
Fx.hit(1);
Fx.update(0.1); Fx.draw();
Fx.flash(0.2);
Fx.update(0.3); Fx.draw();
Fx.reset();

// music: every level theme is its own song (legacy 'game' still maps)
assert.strictEqual(typeof Sound.startMusic, 'function', 'Sound.startMusic missing');
for (const s of ['grass', 'desert', 'mine', 'factory', 'boss', 'jungle', 'ice', 'sky', 'volcano', 'core']) {
  Sound.startMusic(s); // no-op without WebAudio, but must not crash
}
Sound.startMusic('game');
Sound.stopMusic();

// DOM weapon strip: hidden in menus, shown in game, synced safely
assert.strictEqual(typeof HUD.weaponBar, 'function', 'HUD.weaponBar missing');
Game.switchTo('menu');
pump(3);
assert.strictEqual(weaponBarState.on, false, 'menu must hide the DOM weapon bar');
Game.switchTo('game');
pump(3);
assert.strictEqual(weaponBarState.on, true, 'game must show the DOM weapon bar');
HUD.weaponBar(window.__game.player); // rebuild + highlight without a layout engine

/* ---------- phase 1: HD core modules ---------- */
assert.strictEqual(Render.w, 480, 'logical Render.w must stay 480');
assert.strictEqual(Render.h, 270, 'logical Render.h must stay 270');
assert.strictEqual(CONFIG.RENDER.width, 1280, 'CONFIG.RENDER.width must be 1280');
assert.strictEqual(CONFIG.RENDER.height, 720, 'CONFIG.RENDER.height must be 720');
assert.strictEqual(CONFIG.VERSION, '1.0.0', 'CONFIG.VERSION must be 1.0.0');
assert.strictEqual(typeof Render.beginFrame, 'function', 'Render.beginFrame missing');
assert.strictEqual(typeof Render.roundBox, 'function', 'Render.roundBox missing');
assert.strictEqual(typeof Render.glowText, 'function', 'Render.glowText missing');
assert.strictEqual(typeof Render.line, 'function', 'Render.line missing');
assert.strictEqual(typeof Render.circle, 'function', 'Render.circle missing');
assert.strictEqual(typeof Render.sprite, 'function', 'Render.sprite missing');
assert.ok(Render.pixelScale > 0, 'Render.pixelScale must be positive');
assert.strictEqual(LevelLoader.CATALOG.length, 10, 'LevelLoader.CATALOG must list 10 levels');
assert.strictEqual(LevelLoader.CATALOG[0].name, 'FIRST STEPS', 'CATALOG[0] mismatch');
assert.strictEqual(LevelLoader.CATALOG[4].boss, true, 'level 5 must be flagged boss in CATALOG');
assert.strictEqual(LevelLoader.CATALOG[9].boss, true, 'level 10 must be flagged boss in CATALOG');
assert.strictEqual(typeof Assets, 'object', 'Assets module missing');
assert.strictEqual(Assets.get('player'), null, 'Assets.get must return null safely in Node');
assert.strictEqual(typeof Assets.WEAPON_ANCHORS.pistol, 'object', 'WEAPON_ANCHORS.pistol missing');
assert.strictEqual(typeof Assets.preloadLevel, 'function', 'Assets.preloadLevel missing');
assert.strictEqual(Settings.data.crtOverlay, false, 'crtOverlay default must be false');
assert.strictEqual(Settings.data.showDmgNums, true, 'showDmgNums default must be true');
assert.strictEqual(typeof Input.consumeClick, 'function', 'Input.consumeClick missing');
assert.strictEqual(Input.pointer.x, 0, 'Input.pointer.x default must be 0');
assert.strictEqual(Input.wheel, 0, 'Input.wheel default must be 0');

// phase 1 task 1.3: fixed-timestep interpolation alpha + hitstop edge preservation
let seenAlpha;
const origGameDraw = ScreenGame.draw;
ScreenGame.draw = (a) => { seenAlpha = a; return origGameDraw(a); };
Game.switchTo('game');
pump(2);
ScreenGame.draw = origGameDraw;
assert.strictEqual(typeof seenAlpha, 'number', 'draw(alpha) must receive a number');
assert.ok(seenAlpha >= 0 && seenAlpha <= 1, 'alpha must be in [0,1], got ' + seenAlpha);

const origHitstopActive = Fx.hitstopActive;
Fx.hitstopActive = () => true;
press('z'); pump(1);
assert.strictEqual(Input.justPressed('z'), true, 'gameplay edge must survive hitstop tick');
release('z');
Fx.hitstopActive = origHitstopActive;
Input.endFrame();

/* ---------- phase 3 task 3.1: fx, particles, camera, bullets ---------- */
// hitstop decay & public interface
assert.strictEqual(typeof Fx.hitstop, 'function', 'Fx.hitstop missing');
assert.strictEqual(typeof Fx.hitstopActive, 'function', 'Fx.hitstopActive missing');
Fx.hitstop(0.05);
assert.strictEqual(Fx.hitstopActive(), true, 'hitstop should be active right after Fx.hitstop(0.05)');
Fx.update(0.06);
assert.strictEqual(Fx.hitstopActive(), false, 'hitstop must decay after elapsed time');

// floating damage numbers & toast queue
assert.strictEqual(typeof Fx.dmg, 'function', 'Fx.dmg missing');
assert.strictEqual(typeof Fx.toast, 'function', 'Fx.toast missing');
assert.strictEqual(typeof Fx.fadeIn, 'function', 'Fx.fadeIn missing');
Fx.dmg(100, 120, 2, '#ffd23f');
Fx.toast('PHASE 2', 'OVERDRIVE', '#ff9f45', 1.2);
Fx.fadeIn(0.4);
Fx.update(0.1);
Fx.draw();
Fx.drawWorld(ctxMock);
Fx.reset();

// particle pool hard cap at CONFIG.FEEL.maxParticles (280)
Particles.clear();
for (let i = 0; i < 400; i++) Particles.spawn(10, 10, 0, 0, 1, '#fff', 2, 0);
assert.ok(Particles.count() <= 280, 'particle pool exceeded cap: ' + Particles.count());
assert.strictEqual(typeof Particles.ring, 'function', 'Particles.ring missing');
assert.strictEqual(typeof Particles.glow, 'function', 'Particles.glow missing');
assert.strictEqual(typeof Particles.smoke, 'function', 'Particles.smoke missing');
Particles.ring(50, 50, 4, 24, 0.3, '#4fd6e0', 2);
Particles.glow(50, 50, 10, -10, 0.3, '#ffd23f', 3);
Particles.smoke(50, 50, 0, -15, 0.4, '#888', 4);
Particles.cullAndDraw(ctxMock, 0, 0, 480, 270);
Particles.clear();

// bullet prevX/prevY snap on spawn
Bullets.clear();
Bullets.fire(Weapons.defs.pistol, 123, 200, 1);
const pb = Bullets.first();
assert.strictEqual(pb.prevX, 123, 'bullet prevX must snap to spawn x');
assert.strictEqual(pb.prevY, 200, 'bullet prevY must snap to spawn y');
Bullets.clear();

// wide-boss AABB AoE blast: bomb explodes at x=168 (56px from boss center 224 > 44px,
// but only 32px from boss left edge 200 < 44px) — must damage MECHA GUARDIAN
const testBoss = Boss.create({ x: 200, y: 202 }, 1); // w:48, h:44 -> left=200, center=224
const blastWorld = {
  w: 960, h: 270,
  solids: [{ x: 0, y: 246, w: 960, h: 24 }, { x: 164, y: 220, w: 8, h: 26 }],
  enemies: [],
  boss: testBoss,
  player: null,
};
Bullets.spawnRaw({ x: 166, y: 224, vx: 60, vy: 0, w: 5, h: 5, dmg: 2, hostile: false, bomb: true, range: 200, color: '#ffd23f' });
Bullets.update(1 / 60, blastWorld);
assert.ok(testBoss.hp < 45, 'wide-boss AABB edge blast missed boss! hp=' + testBoss.hp);
Bullets.clear();

// camera lookahead + trauma shake setting honor
Camera.reset();
Settings.data.screenShake = false;
Camera.shake(4, 0.25);
assert.ok(!Camera.shaking, 'camera shake must respect OFF setting');
Settings.data.screenShake = true;
Camera.shake(4, 0.25);
assert.ok(Camera.shaking, 'camera trauma shake did not start');
Camera.update(0.5);
assert.ok(!Camera.shaking, 'camera trauma shake did not decay');
const rightCam = { x: 300, y: 200, w: 12, h: 16, facing: 1, vx: 110 };
const leftCam = { x: 300, y: 200, w: 12, h: 16, facing: -1, vx: -110 };
const camWorld = { w: 1200, h: 270 };
Camera.reset(); for (let i = 0; i < 60; i++) Camera.follow(rightCam, camWorld, 1 / 60);
const camXRight = Camera.x;
Camera.reset(); for (let i = 0; i < 60; i++) Camera.follow(leftCam, camWorld, 1 / 60);
const camXLeft = Camera.x;
assert.ok(camXRight > camXLeft + 30, 'camera lookahead failed: ' + camXRight + ' vs ' + camXLeft);

/* ---------- phase 3 task 3.2: player feel & HD overlay ---------- */
// fallback PAL must define 'G' (row 5 visor mid-tone)
const playerSrc = fs.readFileSync(`${DIR}/entities/player.js`, 'utf8');
assert.ok(/\bG\s*:/.test(playerSrc), 'player.js PAL is missing G color');

// respawn must snap prevX/prevY so interpolation never streaks
const tp = Player.create(40, 200);
tp.x = 500; tp.y = 100; tp.prevX = 500; tp.prevY = 100;
tp.respawn();
assert.strictEqual(tp.prevX, tp.x, 'respawn must snap prevX');
assert.strictEqual(tp.prevY, tp.y, 'respawn must snap prevY');

// corner correction: rising jump clipping bottom-left corner of overhead solid by 3px
// nudges sideways and preserves upward velocity
const ccPlayer = Player.create(100, 122);
ccPlayer.vy = -180;
ccPlayer.vx = 0;
const ccWorld = {
  w: 480, h: 270,
  solids: [{ x: 109, y: 108, w: 60, h: 12 }], // overlaps player right edge [109..112] = 3px
};
press(' '); ccPlayer.update(1 / 60, ccWorld); release(' ');
assert.ok(ccPlayer.vy < -100, 'corner correction did not preserve upward vy: ' + ccPlayer.vy);
assert.ok(ccPlayer.x < 100, 'corner correction did not nudge player left: x=' + ccPlayer.x);

// apex hang-time: holding jump near |vy| < 32 lowers effective gravity
const apHold = Player.create(100, 100);
apHold.vy = -10;
const apDrop = Player.create(100, 100);
apDrop.vy = -10;
const emptyWorld = { w: 480, h: 270, solids: [] };
press(' '); apHold.update(1 / 60, emptyWorld); release(' ');
apDrop.update(1 / 60, emptyWorld);
assert.ok(apHold.vy < apDrop.vy, 'apex hang-time did not soften gravity when holding jump');
Input.endFrame();

/* ---------- phase 3 task 3.3: enemies, bosses, backdrop, world ---------- */
// synchronous boss phase shift inside boss.hurt() (before any pump)
const syncBoss = Boss.create({ x: 600, y: 202 }, 1);
syncBoss.hurt(16); // 45 -> 29 => phase 2 immediately
assert.strictEqual(syncBoss.phase, 2, 'boss.phase must update synchronously in hurt()');
syncBoss.hurt(15); // 29 -> 14 => phase 3 immediately
assert.strictEqual(syncBoss.phase, 3, 'boss.phase must enter 3 synchronously in hurt()');

// immediate dead-enemy removal inside Enemies.hurt() (survives hitstop)
Enemies.spawnAll([{ type: 'walker', x: 200, y: 236 }]);
const victim = Enemies.list()[0];
Fx.hitstop(0.08);
Enemies.hurt(victim, 5);
assert.strictEqual(Enemies.count(), 0, 'Enemies.hurt must remove defeated enemy immediately');
Fx.reset();

// enemy prevX/prevY initialized on spawn
Enemies.spawnAll([{ type: 'flyer', x: 180, y: 90 }]);
const ef = Enemies.list()[0];
assert.strictEqual(ef.prevX, 180, 'enemy prevX must snap on spawn');
assert.strictEqual(ef.prevY, 90, 'enemy prevY must snap on spawn');
Enemies.clear();

// backdrop accepts alpha & draws cleanly across all 10 themes with fallback
for (const th of ['grass', 'desert', 'mine', 'factory', 'boss', 'jungle', 'ice', 'sky', 'volcano', 'core']) {
  Backdrop.draw(th, 240, 20, 2.5);
}

/* ---------- phase 4 task 4.1: UI primitives & HD HUD ---------- */
assert.strictEqual(typeof UI, 'object', 'UI module missing');
Input.pointer.x = 50; Input.pointer.y = 50;
assert.strictEqual(UI.hit({ x: 40, y: 40, w: 20, h: 20 }), true, 'UI.hit should match inside rect');
assert.strictEqual(UI.hit({ x: 60, y: 60, w: 20, h: 20 }), false, 'UI.hit should reject outside rect');
Input.pointer.x = 0; Input.pointer.y = 0;

// HUD must dynamically show 1-6 (NOT hardcoded 1-4)
const hudTexts = [];
const origText = Render.text;
Render.text = (s, ...rest) => { hudTexts.push(String(s)); return origText(s, ...rest); };
HUD.draw({
  player: Player.create(40, 200),
  world: { w: 1200, h: 270, boss: null },
  level: { name: 'TEST', theme: 'grass', exit: { x: 1100, y: 214 }, checkpoints: [], key: null },
  levelIndex: 0,
  hasKey: false,
});
Render.text = origText;
assert.ok(hudTexts.some((t) => t.includes('1-6')), 'HUD hint must show dynamic 1-6, got: ' + hudTexts.join(' | '));
assert.ok(!hudTexts.some((t) => t.includes('1-4')), 'HUD hint still has hardcoded 1-4');

// DOM weaponBar rebuilds 6 clickable slots with .wcd cooldown indicator
weaponBarState.on = true;
weaponBarMock.innerHTML = '';
HUD.weaponBar(Player.create(40, 200));
assert.strictEqual((weaponBarMock.innerHTML.match(/data-i="/g) || []).length, 6, 'weaponBar must render 6 slots');
assert.ok(weaponBarMock.innerHTML.includes('class="wcd"'), 'weaponBar slots missing .wcd cooldown bar');

/* ---------- phase 4 task 4.2: menus, level select, ?from=select ---------- */
// settings rows 6 (CRT OVERLAY) and 7 (DAMAGE NUMBERS) toggle & persist
Game.switchTo('settings'); pump(2);
for (let i = 0; i < 6; i++) { key('ArrowDown'); pump(1); } // row 6: CRT OVERLAY
key('Enter'); pump(1);
assert.strictEqual(Settings.data.crtOverlay, true, 'row 6 CRT OVERLAY did not toggle ON');
assert.strictEqual(JSON.parse(store['steel-runner.settings.v1']).crtOverlay, true, 'crtOverlay not persisted');
key('ArrowDown'); pump(1); // row 7: DAMAGE NUMBERS
key('Enter'); pump(1);
assert.strictEqual(Settings.data.showDmgNums, false, 'row 7 DAMAGE NUMBERS did not toggle OFF');
assert.strictEqual(JSON.parse(store['steel-runner.settings.v1']).showDmgNums, false, 'showDmgNums not persisted');
key('Escape'); pump(2);

// menu: 'L' opens Level Select modal, 'Escape' closes it
assert.strictEqual(typeof ScreenMenu.showingLevels, 'function', 'ScreenMenu.showingLevels missing');
assert.strictEqual(ScreenMenu.showingLevels(), false, 'level select should start closed');
key('l'); pump(2);
assert.strictEqual(ScreenMenu.showingLevels(), true, 'L hotkey did not open Level Select');
key('Escape'); pump(2);
assert.strictEqual(ScreenMenu.showingLevels(), false, 'Escape did not close Level Select');

// ?from=select progress isolation: previewing L9 does NOT jump CONTINUE ahead
store['steel-runner.progress.v1'] = '1';
location.search = '?from=select';
gotoPage(9);
assert.strictEqual(LevelLoader.progress(), 1, '?from=select must not advance CONTINUE progress');
location.search = '';
gotoPage(2);
assert.strictEqual(LevelLoader.progress(), 2, 'normal level entry must still advance CONTINUE progress');

/* ---------- phase 4 task 4.3: upgraded key-free Sound ---------- */
assert.deepStrictEqual(Sound.EXTERNAL_TRACKS, {}, 'EXTERNAL_TRACKS must ship empty (no missing-file requests)');
assert.strictEqual(typeof Sound.setVolume, 'function', 'Sound.setVolume missing');
Sound.play('land'); Sound.play('swap'); Sound.play('phaseShift');
Sound.setVolume();

/* ---------- v0.9.5 slice A: weapon balance & difficulty curve ---------- */
assert.strictEqual(Weapons.defs.laser.dmg, 3, 'laser must be rebalanced to dmg 3');
assert.strictEqual(Weapons.defs.grenade.dmg, 4, 'grenade must be buffed to dmg 4');
assert.strictEqual(Weapons.defs.seeker.dmg, 2, 'seeker must be buffed to dmg 2');
assert.strictEqual(CONFIG.DIFFICULTY.hard.playerHealth, 5, 'hard mode must have 5 fair HP');
assert.strictEqual(CONFIG.DIFFICULTY.hard.damage, 1.25, 'hard mode damage mult must be 1.25');
assert.strictEqual(typeof CONFIG.DIFFICULTY.hard.bossCooldown, 'number', 'bossCooldown missing on DIFFICULTY');
assert.strictEqual(typeof LevelLoader.scaleFor, 'function', 'LevelLoader.scaleFor missing');
assert.strictEqual(LevelLoader.scaleFor(0).hpScale, 1.0, 'L1 hpScale must be 1.0');
assert.ok(LevelLoader.scaleFor(8).hpScale > LevelLoader.scaleFor(0).hpScale, 'L9 hpScale must exceed L1');
assert.ok(LevelLoader.scaleFor(8).speedScale > LevelLoader.scaleFor(0).speedScale, 'L9 speedScale must exceed L1');
assert.ok(LevelLoader.scaleFor(8).fireRateScale < LevelLoader.scaleFor(0).fireRateScale, 'L9 fireRateScale must be faster than L1');

/* ---------- v0.9.5 slice B: 3-hit sword combo, deflect, weapon animations ---------- */
{
  const cp = Player.create(100, 230);
  const cw = { w: 600, h: 270, solids: [{ x: 0, y: 246, w: 600, h: 24 }], enemies: [] };
  cp.switchWeapon(3); // SWORD
  cp.cooldown = 0;
  Bullets.clear();

  // Hit 1: SLASH (dmg 2)
  cp.fire();
  assert.strictEqual(cp.comboStep, 1, 'first sword swing must be comboStep 1');
  assert.strictEqual(Bullets.first().dmg, 2, 'combo hit 1 must deal 2 dmg');
  assert.strictEqual(Bullets.first().comboStep, 1, 'slash must carry comboStep 1');

  // Hit 2: CROSS (dmg 2)
  cp.cooldown = 0;
  Bullets.clear();
  cp.fire();
  assert.strictEqual(cp.comboStep, 2, 'second sword swing must be comboStep 2');
  assert.strictEqual(Bullets.first().dmg, 2, 'combo hit 2 must deal 2 dmg');

  // Hit 3: FINISHER (dmg 4, wider reach, lunge)
  cp.cooldown = 0;
  cp.vx = 0;
  Bullets.clear();
  cp.fire();
  assert.strictEqual(cp.comboStep, 3, 'third sword swing must be comboStep 3 FINISHER');
  assert.strictEqual(Bullets.first().dmg, 4, 'finisher hit 3 must deal 4 dmg');
  assert.ok(Bullets.first().reach >= 42, 'finisher reach must widen');
  assert.ok(cp.vx > 50, 'finisher must lunge forward');

  // Sword deflect: destroys small hostile orb inside slash hitbox
  Bullets.clear();
  const bossWaveDummy = { x: 120, y: 226, vx: -80, vy: 0, w: 4, h: 4, dmg: 1, hostile: true, range: 200, color: '#ff5d6c' };
  Bullets.spawnRaw(bossWaveDummy);
  Bullets.slash(Weapons.defs.sword, cp.x + cp.w / 2, cp.y + cp.h / 2, 1, 1);
  Bullets.update(1 / 60, cw);
  assert.strictEqual(Bullets.countHostile(), 0, 'sword slash must deflect/cut small hostile orbs');
  Bullets.clear();

  // Double jump triggers 360 spin timer
  cp.grounded = false; cp.coyote = 0; cp.jumpsLeft = 1; cp.spinT = 0;
  press(' '); cp.update(1 / 60, cw); release(' ');
  assert.ok(cp.spinT > 0, 'double jump must start somersault spin animation');
  Input.endFrame();

  // Weapon casing helper exists for pistol ejection
  assert.strictEqual(typeof Particles.casing, 'function', 'Particles.casing missing');
}

/* ---------- v0.9.5 slice C: enemy knockback, charger stun safety, turret LoS, scaling ---------- */
{
  // 1. Progressive scaling applies HP on high levels (L9 turret: 4 * 1.4 = 6 HP)
  Enemies.spawnAll([{ type: 'turret', x: 300, y: 234 }], 8);
  assert.ok(Enemies.list()[0].hp > 4, 'L9 turret HP must scale above base 4, got ' + Enemies.list()[0].hp);
  Enemies.clear();

  // 2. Non-fatal hit applies knockback + staggerT hitstun
  Enemies.spawnAll([{ type: 'walker', x: 300, y: 236 }], 0);
  const kw = Enemies.list()[0];
  Enemies.hurt(kw, 1, 1, 90);
  assert.ok(kw.staggerT > 0, 'non-fatal hit must apply staggerT hitstun');
  assert.ok(kw.kbVx > 0, 'non-fatal hit must apply directional knockback kbVx');
  Enemies.clear();

  // 3. Charger deals NO contact damage while stunned (bait & punish!)
  Enemies.spawnAll([{ type: 'charger', x: 300, y: 234 }], 0);
  const ch2 = Enemies.list()[0];
  ch2.state = 'stun'; ch2.stateT = 0.8;
  const tp = Player.create(302, 230);
  tp.invincibleT = 0;
  const hp0 = tp.hp;
  Enemies.update(1 / 60, { w: 600, h: 270, solids: [{ x: 0, y: 246, w: 600, h: 24 }], player: tp });
  assert.strictEqual(tp.hp, hp0, 'stunned charger must NOT deal contact damage');
  Enemies.clear();

  // 4. Turret must NOT fire through a solid wall blocking line of sight
  Enemies.spawnAll([{ type: 'turret', x: 200, y: 234 }], 0);
  const tr = Enemies.list()[0];
  tr.cooldown = 0;
  const wp = Player.create(280, 230);
  Bullets.clear();
  Enemies.update(1 / 60, {
    w: 600, h: 270,
    solids: [{ x: 0, y: 246, w: 600, h: 24 }, { x: 240, y: 180, w: 16, h: 66 }],
    player: wp,
  });
  assert.strictEqual(Bullets.countHostile(), 0, 'turret fired straight through a solid wall');
  Enemies.clear();
  Bullets.clear();
}

/* ---------- attack upward (W / ArrowUp + X/F) ---------- */
{
  const up = Player.create(120, 230);
  const uw = { w: 600, h: 270, solids: [{ x: 0, y: 246, w: 600, h: 24 }], enemies: [] };
  Bullets.clear();

  // Pistol upward shot
  up.switchWeapon(0); up.cooldown = 0;
  press('w'); up.fire(); release('w');
  const ub = Bullets.first();
  assert.ok(ub && ub.vy < -150 && Math.abs(ub.vx) < 1, 'pistol must fire straight up when holding W');
  Bullets.clear();

  // Shotgun upward fan (5 pellets)
  up.switchWeapon(1); up.cooldown = 0;
  press('ArrowUp'); up.fire(); release('ArrowUp');
  assert.strictEqual(Bullets.count(), 5, 'shotgun upward fire must spawn 5 pellets');
  assert.ok(Bullets.list().every((b) => b.vy < -150), 'all shotgun upward pellets must travel upward');
  Bullets.clear();

  // Grenade high upward lob
  up.switchWeapon(4); up.cooldown = 0;
  press('w'); up.fire(); release('w');
  assert.ok(Bullets.first().vy < -220, 'grenade upward lob must arc steeply upward');
  Bullets.clear();

  // Sword upward slash hits an enemy directly overhead
  up.switchWeapon(3); up.cooldown = 0; up.comboStep = 0; up.comboT = 0;
  Enemies.spawnAll([{ type: 'bomber', x: 119, y: 204 }], 0);
  uw.enemies = Enemies.list();
  press('w'); up.fire(); release('w');
  const sl = Bullets.first();
  assert.ok(sl && sl.aimUp === true && sl.y < up.y, 'sword up-slash hitbox must sit above player');
  Bullets.update(1 / 60, uw);
  assert.strictEqual(Enemies.count(), 0, 'sword up-slash did not kill overhead bomber');
  Enemies.clear();
  Bullets.clear();
  Input.endFrame();
}

/* ---------- player Nano Banana frames & gameplay polish ---------- */
{
  // Asset manifest declares all 8 player frames + per-frame hand anchors
  assert.ok(Array.isArray(Assets.PLAYER_FRAMES), 'Assets.PLAYER_FRAMES missing');
  assert.strictEqual(Assets.PLAYER_FRAMES.length, 8, 'must declare 8 distinct player frames');
  for (const k of Assets.PLAYER_FRAMES) {
    assert.strictEqual(typeof Assets.PLAYER_HANDS[k], 'object', 'missing hand anchor for ' + k);
  }

  // Player animation state machine selects correct pose for every state
  const ap = Player.create(100, 230);
  ap.grounded = true; ap.vx = 0; ap.vy = 0;
  assert.strictEqual(ap.animState(), 'idle', 'standing still must select idle');
  ap.vx = 90; ap.runPhase = 0;
  assert.strictEqual(ap.animState(), 'run1', 'runPhase 0 must select run1');
  ap.runPhase = 1;
  assert.strictEqual(ap.animState(), 'run2', 'runPhase 1 must select run2');
  ap.runPhase = 2;
  assert.strictEqual(ap.animState(), 'run3', 'runPhase 2 must select run3');
  ap.grounded = false; ap.vy = -120;
  assert.strictEqual(ap.animState(), 'jump', 'rising airborne must select jump');
  ap.vy = 120;
  assert.strictEqual(ap.animState(), 'fall', 'falling airborne must select fall');
  ap.slashAnimT = 0.1;
  assert.strictEqual(ap.animState(), 'attack', 'attacking must override to attack pose');
  ap.hitFlash = 0.1;
  assert.strictEqual(ap.animState(), 'hurt', 'hurt hitFlash must override to hurt pose');

  // Ground enemy anti-stack separation nudges two overlapping walkers apart
  Enemies.spawnAll([{ type: 'walker', x: 200, y: 236 }, { type: 'walker', x: 200, y: 236 }], 0);
  const [wa, wb] = Enemies.list();
  Enemies.update(1 / 60, { w: 600, h: 270, solids: [{ x: 0, y: 246, w: 600, h: 24 }], player: Player.create(500, 230) });
  assert.ok(Math.abs(wa.x - wb.x) > 0.3, 'overlapping walkers must separate cleanly');
  Enemies.clear();
}

/* ---------- bespoke projectile styles & modular fair bosses ---------- */
{
  // Every weapon tags its projectiles with a distinct visual style
  const sp = Player.create(120, 230);
  Bullets.clear();
  sp.switchWeapon(0); sp.cooldown = 0; sp.fire();
  assert.strictEqual(Bullets.first().style, 'pistol', 'pistol shot must carry style "pistol"');
  Bullets.clear();
  sp.switchWeapon(1); sp.cooldown = 0; sp.fire();
  assert.strictEqual(Bullets.first().style, 'pellet', 'shotgun shot must carry style "pellet"');
  Bullets.clear();
  sp.switchWeapon(2); sp.cooldown = 0; sp.fire();
  assert.strictEqual(Bullets.first().style, 'laser', 'laser shot must carry style "laser"');
  Bullets.clear();
  sp.switchWeapon(5); sp.cooldown = 0; sp.fire();
  assert.strictEqual(Bullets.first().style, 'seeker', 'seeker shot must carry style "seeker"');
  Bullets.clear();

  // Enemy turret shot carries style "turret"
  Bullets.fireAimed({ speed: 120, w: 4, h: 4, dmg: 1, range: 260, color: '#ff5d6c' }, 100, 100, 200, 100);
  assert.strictEqual(Bullets.first().style, 'turret', 'turret aimed shot must carry style "turret"');
  Bullets.clear();

  // Modular boss registry exists with both bosses defined independently
  assert.ok(Array.isArray(globalThis.BOSS_DEFS) && BOSS_DEFS.length >= 2, 'BOSS_DEFS modular registry missing');
  assert.strictEqual(Boss.getDef(1).name, 'MECHA GUARDIAN', 'Boss.getDef(1) missing guardian');
  assert.strictEqual(Boss.getDef(2).name, 'VOLT WRAITH', 'Boss.getDef(2) missing wraith');

  // Guardian Phase 2 telegraphs with "charge" before firing "plasma" spread
  const gWorld = {
    w: 960, h: 270,
    solids: [{ x: 0, y: 246, w: 960, h: 24 }],
    enemies: [],
    player: Player.create(120, 230),
  };
  gWorld.player.invincibleT = 9999;
  gWorld.boss = Boss.create({ x: 600, y: 202 }, 1);
  gWorld.boss.hurt(16); // enters Phase 2
  let sawCharge = false, sawPlasma = false;
  for (let i = 0; i < 160; i++) {
    Boss.update(1 / 60, gWorld);
    if (gWorld.boss.state === 'charge') sawCharge = true;
    if (Bullets.list().some((b) => b.style === 'plasma')) sawPlasma = true;
  }
  assert.ok(sawCharge, 'Guardian phase 2 must telegraph in "charge" before firing spread');
  assert.ok(sawPlasma, 'Guardian spread shots must use style "plasma"');

  // Guardian Phase 3 NEVER fires shockwaves while hovering high — must descend to ground
  Bullets.clear();
  gWorld.boss.hurt(15); // enters Phase 3 (hp 14)
  let sawWaveOnGround = false, midAirWave = false;
  for (let i = 0; i < 360; i++) {
    const prevWaves = Bullets.list().filter((b) => b.style === 'wave').length;
    Boss.update(1 / 60, gWorld);
    const nowWaves = Bullets.list().filter((b) => b.style === 'wave').length;
    if (nowWaves > prevWaves) {
      if (gWorld.boss.y < 185) midAirWave = true;
      else sawWaveOnGround = true;
    }
    Bullets.update(1 / 60, gWorld);
  }
  assert.strictEqual(midAirWave, false, 'Guardian phase 3 must NEVER spawn shockwaves from mid-air');
  assert.ok(sawWaveOnGround, 'Guardian phase 3 must slam to ground to spawn shockwaves');
  Bullets.clear();

  // Wraith Phase 1 telegraphs "charge" before "bolt" radial, and Phase 2 NEVER fires bolts mid-dive
  const wWorld = {
    w: 1600, h: 270,
    solids: [{ x: 0, y: 246, w: 1600, h: 24 }],
    enemies: [],
    player: Player.create(200, 230),
  };
  wWorld.player.invincibleT = 9999;
  wWorld.boss = Boss.create({ x: 640, y: 120 }, 2);
  let wCharge = false, wBolt = false;
  for (let i = 0; i < 200; i++) {
    Boss.update(1 / 60, wWorld);
    if (wWorld.boss.state === 'charge') wCharge = true;
    if (Bullets.list().some((b) => b.style === 'bolt')) wBolt = true;
  }
  assert.ok(wCharge, 'Wraith phase 1 must telegraph in "charge" before firing radial');
  assert.ok(wBolt, 'Wraith radial shots must use style "bolt"');

  Bullets.clear();
  wWorld.boss.hurt(29); // Phase 2
  let boltDuringDive = false, sawDiveWave = false;
  for (let i = 0; i < 320; i++) {
    const prevBolts = Bullets.list().filter((b) => b.style === 'bolt').length;
    const prevWaves = Bullets.list().filter((b) => b.style === 'wave').length;
    Boss.update(1 / 60, wWorld);
    const nowBolts = Bullets.list().filter((b) => b.style === 'bolt').length;
    const nowWaves = Bullets.list().filter((b) => b.style === 'wave').length;
    if (wWorld.boss.state === 'dive' && nowBolts > prevBolts) boltDuringDive = true;
    if (nowWaves > prevWaves) sawDiveWave = true;
    Bullets.update(1 / 60, wWorld);
  }
  assert.strictEqual(boltDuringDive, false, 'Wraith must NEVER fire radial bolts mid-dive');
  assert.ok(sawDiveWave, 'Wraith dive crash must spawn "wave" shockwaves');
  Bullets.clear();

  // Regression: player dying from a hostile bullet while other bullets exist must NOT crash Bullets.update
  const dp = Player.create(120, 230);
  dp.hp = 1; dp.invincibleT = 0;
  const dw = { w: 600, h: 270, solids: [{ x: 0, y: 246, w: 600, h: 24 }], enemies: [], player: dp };
  Bullets.spawnRaw({ x: 40, y: 200, vx: 100, vy: 0, w: 4, h: 4, dmg: 1, hostile: false, style: 'seeker', seek: true, turn: 5, color: '#b35df0' });
  Bullets.spawnRaw({ x: 60, y: 200, vx: 100, vy: 0, w: 4, h: 4, dmg: 1, hostile: false, style: 'pistol', color: '#ffd23f' });
  Bullets.spawnRaw({ x: 122, y: 232, vx: -10, vy: 0, w: 6, h: 6, dmg: 2, hostile: true, style: 'plasma', color: '#ff5d6c' });
  Bullets.update(1 / 60, dw);
  assert.strictEqual(dp.dead, true, 'lethal hostile bullet must kill player');
  assert.strictEqual(Bullets.count(), 0, 'player death mid-update must cleanly leave 0 bullets without throwing');
}

/* ---------- Tone.js modular audio engine & 10 A/B tracks ---------- */
{
  // Local Tone.js vendor bundle + license must exist offline
  assert.ok(fs.existsSync(`${DIR}/vendor/Tone.js`), 'vendor/Tone.js missing');
  assert.ok(fs.statSync(`${DIR}/vendor/Tone.js`).size > 100000, 'vendor/Tone.js looks truncated');
  assert.ok(files.includes('vendor/Tone.js'), 'boot.js must load vendor/Tone.js');
  assert.ok(files.includes('audio/tracks.js'), 'boot.js must load audio/tracks.js');

  // All 10 themed tracks must ship with A/B 8-bar structure (128 steps) and rich palettes
  assert.strictEqual(typeof globalThis.AUDIO_TRACKS, 'object', 'AUDIO_TRACKS missing');
  const expectedThemes = ['grass', 'desert', 'mine', 'factory', 'boss', 'jungle', 'ice', 'sky', 'volcano', 'core'];
  assert.strictEqual(typeof Sound.tracks, 'function', 'Sound.tracks() missing');
  assert.strictEqual(typeof Sound.setIntensity, 'function', 'Sound.setIntensity() missing');
  assert.strictEqual(typeof Sound.engineName, 'function', 'Sound.engineName() missing');
  for (const k of expectedThemes) {
    assert.ok(Sound.tracks().includes(k), 'missing track key: ' + k);
    const tr = AUDIO_TRACKS[k];
    assert.ok(tr && tr.bpm >= 80 && tr.bpm <= 190, k + ' invalid bpm');
    assert.ok(tr.palette && tr.palette.lead && tr.palette.bass && tr.palette.pad && tr.palette.arp, k + ' missing synth palette');
    assert.ok(Array.isArray(tr.sections) && tr.sections.length === 2, k + ' must have A & B sections');
    for (const sec of tr.sections) {
      assert.strictEqual(sec.lead.length, 64, k + ' section lead must be 64 steps (4 bars)');
      assert.strictEqual(sec.bass.length, 64, k + ' section bass must be 64 steps (4 bars)');
      assert.strictEqual(sec.chords.length, 4, k + ' section chords must have 4 bar voicings');
      assert.strictEqual(sec.drums.join('').length, 64, k + ' section drums must be 64 steps');
    }
  }

  // Dynamic intensity & combo-pitched SFX must work safely with or without AudioContext
  Sound.setIntensity(1); Sound.setIntensity(2); Sound.setIntensity(3); Sound.setIntensity(1);
  Sound.play('sword', { combo: 1 });
  Sound.play('sword', { combo: 2 });
  Sound.play('sword', { combo: 3 });
  assert.deepStrictEqual(Sound.EXTERNAL_TRACKS, {}, 'EXTERNAL_TRACKS must remain empty');

  // Boss phase transition updates Sound intensity cleanly
  const iw = { w: 960, h: 270, solids: [{ x: 0, y: 246, w: 960, h: 24 }], enemies: [], player: Player.create(120, 230) };
  iw.boss = Boss.create({ x: 600, y: 202 }, 1);
  assert.strictEqual(typeof Sound.intensity, 'function', 'Sound.intensity() getter missing');
  iw.boss.hurt(16); // phase 2
  assert.strictEqual(Sound.intensity(), 2, 'boss phase 2 must raise Sound intensity to 2');
  iw.boss.hurt(15); // phase 3
  assert.strictEqual(Sound.intensity(), 3, 'boss phase 3 must raise Sound intensity to 3');
  Sound.setIntensity(1);
}

/* ---------- full audit fix plan (Phases A, B, C, D) ---------- */
{
  // Phase A1: index.html rejects decimal ?level=1.5 via Number.isInteger
  const idx = fs.readFileSync(`${DIR}/index.html`, 'utf8');
  assert.ok(idx.includes('Number.isInteger'), 'index.html must validate integer ?level query');

  // Phase A2: all 10 level HTML pages include responsive viewport meta
  for (let n = 1; n <= 10; n++) {
    const lh = fs.readFileSync(`${DIR}/levels/level${n}.html`, 'utf8');
    assert.ok(lh.includes('name="viewport"'), `levels/level${n}.html missing viewport meta tag`);
  }

  // Phase A3: W / ArrowUp aims upward WITHOUT forcing accidental ground jump by default
  Settings.data.upToJump = false;
  const ap = Player.create(120, 230);
  const aw = { w: 600, h: 270, solids: [{ x: 0, y: 246, w: 600, h: 24 }], enemies: [] };
  ap.grounded = true; ap.vy = 0;
  press('w');
  ap.update(1 / 60, aw);
  release('w');
  assert.strictEqual(ap.grounded, true, 'pressing W must NOT jump when upToJump is false');
  assert.strictEqual(ap.aimUp, true, 'pressing W must still aim upward');
  Input.endFrame();

  // Optional upToJump=true restores W-to-jump behavior
  Settings.data.upToJump = true;
  press('w');
  ap.update(1 / 60, aw);
  release('w');
  assert.strictEqual(ap.grounded, false, 'pressing W must jump when upToJump is true');
  Settings.data.upToJump = false;
  Input.endFrame();

  // Phase B1: Camera.shake honors custom dur & tall-world baseY snap
  Settings.data.screenShake = true;
  Camera.reset();
  Camera.shake(4, 0.5);
  Camera.update(0.32);
  assert.strictEqual(Camera.shaking, true, 'Camera.shake(4, 0.5) ended too early at 0.32s');
  Camera.update(0.25);
  assert.strictEqual(Camera.shaking, false, 'Camera.shake(4, 0.5) never stopped after 0.57s');

  Camera.reset();
  Camera.follow({ x: 100, y: 400, w: 12, h: 16, vx: 0, facing: 1 }, { w: 960, h: 540 }, 1 / 60);
  assert.ok(Camera.y > 100, 'Camera.follow must initialize vertical framing on tall worlds');
  Camera.reset();

  // Phase B2: Pause audio ducking + Pause -> Settings -> ESC back to Pause
  assert.strictEqual(typeof Sound.setPaused, 'function', 'Sound.setPaused missing');
  Sound.setPaused(true);
  assert.strictEqual(Sound.paused(), true, 'Sound.paused() must report true');
  Sound.setPaused(false);
  assert.strictEqual(Sound.paused(), false, 'Sound.paused() must report false');

  gotoPage(1);
  key('Escape'); pump(2);
  assert.strictEqual(last, 'pause', 'ESC must open pause');
  // Item 3 is SETTINGS in ScreenPause (0:RESUME, 1:RESTART, 2:QUIT, 3:SETTINGS)
  key('ArrowDown'); pump(1); key('ArrowDown'); pump(1); key('ArrowDown'); pump(1);
  key('Enter'); pump(2);
  assert.strictEqual(last, 'settings', 'Pause SETTINGS item must open ScreenSettings');
  key('Escape'); pump(2);
  assert.strictEqual(last, 'pause', 'ESC from Pause->Settings must return to Pause, not menu');

  // Phase B3: LevelLoader.resetProgress resets CONTINUE to 1
  assert.strictEqual(typeof LevelLoader.resetProgress, 'function', 'LevelLoader.resetProgress missing');
  LevelLoader.saveProgress(8);
  assert.strictEqual(LevelLoader.progress(), 8);
  LevelLoader.resetProgress();
  assert.strictEqual(LevelLoader.progress(), 1, 'resetProgress did not reset progress to 1');

  // Phase C: vercel.json caches vendor/ + security headers, CONFIG.VERSION === 1.0.0
  const vc = JSON.parse(fs.readFileSync(`${DIR}/vercel.json`, 'utf8'));
  const sources = (vc.headers || []).map((h) => h.source);
  assert.ok(sources.some((s) => s.includes('vendor')), 'vercel.json missing /vendor cache header');
  assert.ok(sources.some((s) => s === '/(.*)'), 'vercel.json missing global security headers');
  assert.strictEqual(CONFIG.VERSION, '1.0.0', 'CONFIG.VERSION must be bumped to 1.0.0');

  // Phase D: Virtual touch input seam + systems/touch.js registered in boot.js
  assert.ok(files.includes('systems/touch.js'), 'boot.js must load systems/touch.js');
  assert.strictEqual(typeof Input.setVirtual, 'function', 'Input.setVirtual missing');
  Input.setVirtual('ArrowRight', true);
  assert.strictEqual(Input.right(), true, 'virtual ArrowRight did not activate Input.right()');
  Input.setVirtual('ArrowRight', false);
  assert.strictEqual(Input.right(), false, 'releasing virtual ArrowRight did not clear Input.right()');
  Input.endFrame();
}

/* ---------- v1.1 Sprint 1: Dash / Dodge Roll, Data Cores & Speedrun Ranks ---------- */
{
  // Dash config & SFX exist
  assert.ok(CONFIG.PLAYER.dashSpeed >= 240, 'CONFIG.PLAYER.dashSpeed missing');
  assert.ok(CONFIG.PLAYER.dashDur > 0 && CONFIG.PLAYER.dashCd > 0, 'dash timers missing');
  Sound.play('dash'); Sound.play('core'); Sound.play('rank');

  // Ground dash: bursts speed, suspends gravity, grants dodge i-frames, respects cooldown
  const dp = Player.create(100, 230);
  const dw = { w: 800, h: 270, solids: [{ x: 0, y: 246, w: 800, h: 24 }], enemies: [] };
  dp.grounded = true; dp.facing = 1; dp.invincibleT = 0;
  const x0 = dp.x, hp0 = dp.hp;
  press('Shift');
  dp.update(1 / 60, dw);
  release('Shift');
  assert.ok(dp.dashT > 0, 'pressing Shift did not trigger dash');
  assert.ok(dp.x - x0 > 3.5, 'dash did not burst horizontally');
  assert.ok(dp.invincibleT > 0, 'dash did not grant i-frames');
  dp.hurt(2, -1);
  assert.strictEqual(dp.hp, hp0, 'player took damage during dash i-frames');
  Input.endFrame();

  // Cannot immediately re-dash while on cooldown
  for (let i = 0; i < 12; i++) dp.update(1 / 60, dw);
  assert.strictEqual(dp.dashT, 0, 'dash should have ended');
  assert.ok(dp.dashCd > 0, 'dash cooldown should still be active');
  press('c'); dp.update(1 / 60, dw); release('c');
  assert.strictEqual(dp.dashT, 0, 'dash must respect cooldown');
  Input.endFrame();

  // Air dash allowed once per jump until landing
  dp.dashCd = 0; dp.grounded = false; dp.airDashReady = true; dp.vy = 40;
  press('c'); dp.update(1 / 60, dw); release('c');
  assert.ok(dp.dashT > 0, 'air dash with C did not trigger');
  assert.strictEqual(dp.airDashReady, false, 'air dash did not consume airDashReady');
  Input.endFrame();

  // Records module: loaded in boot.js, computes ranks accurately, merges best records
  assert.ok(files.includes('systems/records.js'), 'boot.js must load systems/records.js');
  assert.strictEqual(typeof globalThis.Records, 'object', 'Records module missing');
  Records.reset();
  assert.strictEqual(Records.computeRank({ time: 28, deaths: 0, cores: 3, maxCores: 3, parTime: 35 }), 'S');
  assert.strictEqual(Records.computeRank({ time: 45, deaths: 1, cores: 2, maxCores: 3, parTime: 35 }), 'A');
  assert.strictEqual(Records.computeRank({ time: 80, deaths: 3, cores: 0, maxCores: 3, parTime: 35 }), 'B');
  assert.strictEqual(Records.computeRank({ time: 120, deaths: 5, cores: 0, maxCores: 3, parTime: 35 }), 'C');

  Records.save(1, { time: 42.5, deaths: 1, cores: 2, maxCores: 3, parTime: 35 });
  assert.strictEqual(Records.get(1).rank, 'A');
  Records.save(1, { time: 29.0, deaths: 0, cores: 3, maxCores: 3, parTime: 35 });
  assert.strictEqual(Records.get(1).rank, 'S');
  assert.strictEqual(Records.get(1).bestTime, 29.0);
  // A worse later run must NOT downgrade best rank, bestTime, or bestCores
  Records.save(1, { time: 95.0, deaths: 4, cores: 1, maxCores: 3, parTime: 35 });
  assert.strictEqual(Records.get(1).rank, 'S', 'worse run downgraded best rank');
  assert.strictEqual(Records.get(1).bestTime, 29.0, 'worse run overwrote bestTime');
  assert.strictEqual(Records.get(1).bestCores, 3, 'worse run lowered bestCores');

  // All 8 non-boss levels declare 3 valid Data Cores, and collecting one works in ScreenGame
  gotoPage(1);
  const l1 = globalThis.__game.level;
  assert.ok(Array.isArray(l1.cores) && l1.cores.length === 3, 'L1 must declare 3 Data Cores');
  assert.strictEqual(globalThis.__game.coresCollected, 0, 'coresCollected must start at 0');
  const p1 = globalThis.__game.player;
  p1.x = l1.cores[0].x - 2; p1.y = l1.cores[0].y - 2; p1.vx = 0; p1.vy = 0;
  pump(2);
  assert.strictEqual(globalThis.__game.coresCollected, 1, 'overlapping Data Core did not collect it');
  assert.ok(globalThis.__game.runTime > 0, 'live speedrun timer runTime not advancing');
  // Regression: Fx.dmg must preserve string labels like 'CORE 1/3' and '+1' without turning into NaN
  Settings.data.showDmgNums = true;
  const origTxt = Render.text;
  const seenLabels = [];
  Render.text = (s, ...rest) => { seenLabels.push(String(s)); return origTxt(s, ...rest); };
  Fx.dmg(100, 100, 'CORE 1/3', '#8ff0f6');
  Fx.dmg(100, 100, '+1', '#5ce085');
  Fx.drawWorld(ctxMock);
  Render.text = origTxt;
  assert.ok(seenLabels.includes('CORE 1/3'), 'Fx.dmg string label "CORE 1/3" was lost or became NaN');
  assert.ok(seenLabels.includes('+1'), 'Fx.dmg string label "+1" was lost');
  assert.ok(!seenLabels.includes('NaN'), 'Fx.dmg rendered NaN!');
  Records.reset();
}

/* ---------- v1.1 Sprint 2: Signature Biome Hazards (systems/hazards.js) ---------- */
{
  assert.ok(files.includes('systems/hazards.js'), 'boot.js must load systems/hazards.js');
  assert.strictEqual(typeof globalThis.Hazards, 'object', 'Hazards module missing');
  Sound.play('spring'); Sound.play('crumble');

  const baseSolids = [{ x: 0, y: 246, w: 900, h: 24 }];
  const hp = Player.create(120, 184);
  const hw = { w: 900, h: 270, solids: baseSolids, enemies: [], player: hp };

  // 1. Crumbling sandstone platform: solid -> shakes when stood on -> gone -> respawns
  Hazards.init([{ type: 'crumble', x: 110, y: 200, w: 48, h: 10 }]);
  assert.strictEqual(Hazards.activeSolids().length, 1, 'crumble must start solid');
  hp.x = 120; hp.y = 184; hp.grounded = true;
  Hazards.update(0.05, hw);
  assert.strictEqual(Hazards.list()[0].state, 'shake', 'standing on crumble must start shake');
  for (let i = 0; i < 35; i++) Hazards.update(1 / 60, hw);
  assert.strictEqual(Hazards.list()[0].state, 'gone', 'crumble did not drop after shake');
  assert.strictEqual(Hazards.activeSolids().length, 0, 'gone crumble must not be solid');

  // 2. Moving rail platform: oscillates & carries grounded player
  Hazards.init([{ type: 'mover', x: 200, y: 180, w: 56, h: 10, dx: 60, dy: 0, speed: 2.0 }]);
  hp.x = 216; hp.y = 164; hp.grounded = true;
  const px0 = hp.x;
  Hazards.update(0.1, hw);
  assert.ok(hp.x > px0 + 1, 'mover did not carry grounded player');

  // 3. Conveyor belt & Ice zone ground modifiers
  Hazards.init([
    { type: 'conveyor', x: 300, y: 200, w: 80, h: 10, push: 48 },
    { type: 'ice', x: 420, y: 246, w: 120, h: 10 },
  ]);
  hp.x = 320; hp.y = 184; hp.grounded = true;
  assert.strictEqual(Hazards.groundMod(hp).pushVx, 48, 'conveyor must provide pushVx');
  hp.x = 450; hp.y = 230; hp.grounded = true;
  assert.ok(Hazards.groundMod(hp).frictionScale < 0.3, 'ice zone must reduce ground friction');

  // 4. Jungle spore bounce pad launches player sharply upward (even without holding Space!)
  Hazards.init([{ type: 'spring', x: 150, y: 238, w: 22, h: 8 }]);
  hp.x = 154; hp.y = 228; hp.vy = 20; hp.grounded = false;
  Hazards.update(1 / 60, hw);
  assert.ok(hp.vy < -300, 'spring bounce pad did not launch player upward, vy=' + hp.vy);
  let minSpringY = hp.y;
  for (let i = 0; i < 24; i++) {
    hp.update(1 / 60, hw);
    if (hp.y < minSpringY) minSpringY = hp.y;
  }
  assert.ok(228 - minSpringY >= 70, 'spring launch was cut short by jumpCut! rise=' + (228 - minSpringY));

  // 5. Sky updraft wind column lifts player upward
  Hazards.init([{ type: 'updraft', x: 240, y: 120, w: 36, h: 126 }]);
  hp.x = 250; hp.y = 190; hp.vy = 20; hp.grounded = false;
  for (let i = 0; i < 12; i++) Hazards.update(1 / 60, hw);
  assert.ok(hp.vy < -40, 'updraft did not lift player upward, vy=' + hp.vy);

  // 6. Laser gate & Magma geyser hurt player only when active
  Hazards.init([{ type: 'laserGate', x: 360, y: 160, h: 86, phase: 2.3 }]);
  hp.x = 356; hp.y = 210; hp.invincibleT = 0; hp.hp = hp.maxHp;
  const hpBeforeLaser = hp.hp;
  Hazards.update(0.05, hw);
  assert.ok(hp.hp < hpBeforeLaser, 'active laserGate did not hurt player');

  // 7. All 7 biome exploration levels (L2,3,4,6,7,8,9) declare hazards
  for (const n of [2, 3, 4, 6, 7, 8, 9]) {
    const lh = fs.readFileSync(`${DIR}/levels/level${n}.html`, 'utf8');
    assert.ok(lh.includes('hazards:'), `levels/level${n}.html missing biome hazards`);
  }
  Hazards.clear();
}

/* ---------- Audio stutter root-cause fixes & UI overhaul ---------- */
{
  // Sound anti-stutter config & mute toggle seam
  assert.strictEqual(typeof Sound.engineStats, 'function', 'Sound.engineStats missing');
  const st = Sound.engineStats();
  assert.ok(st.lookAhead >= 0.14, 'Tone lookAhead too tight for 60fps canvas: ' + st.lookAhead);
  assert.strictEqual(st.reverbFixed, true, 'Reverb IR must be fixed (never regenerated on track switch)');
  assert.ok(st.sidechainMinGap >= 0.18, 'Sidechain minGap too short (causes double-kick clicks)');
  assert.ok(st.maxOscPerVoice <= 2, 'Fat oscillators must be capped at 2 for stutter-free playback');

  assert.strictEqual(typeof Sound.toggleMute, 'function', 'Sound.toggleMute missing');
  assert.strictEqual(typeof Sound.isMuted, 'function', 'Sound.isMuted missing');
  const origMv = Settings.data.musicVol;
  const origSv = Settings.data.sfxVol;
  Settings.data.musicVol = 6; Settings.data.sfxVol = 8;
  Sound.toggleMute();
  assert.strictEqual(Sound.isMuted(), true, 'toggleMute did not mute audio');
  Sound.toggleMute();
  assert.strictEqual(Sound.isMuted(), false, 'second toggleMute did not restore audio');
  assert.strictEqual(Settings.data.musicVol, 6, 'toggleMute did not restore previous musicVol');
  Settings.data.musicVol = origMv; Settings.data.sfxVol = origSv;

  // UI primitives: toggleSwitch & muteButton exist and render safely
  assert.strictEqual(typeof UI.toggleSwitch, 'function', 'UI.toggleSwitch missing');
  assert.strictEqual(typeof UI.muteButton, 'function', 'UI.muteButton missing');
  UI.toggleSwitch(10, 10, true, true);
  UI.muteButton({ x: 400, y: 8, w: 36, h: 13 });
  UI.hintBar('ENTER SELECT   ESC BACK   SHIFT DASH');
}

console.log('SMOKE TEST PASSED — steps 1-9 OK: loop, screens, 10 level pages, doors, 2 bosses, pause, game over, hub, polish, new enemies, pickups, graphics, music, weapon bar');
