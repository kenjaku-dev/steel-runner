/* =============================================================
 * weapons/sword.js — melee arc: a short-lived slash hitbox that
 * sweeps through EVERYTHING in reach. No projectile, no recoil.
 * ============================================================= */
WEAPON_DEFS.push({
  key: 'sword',
  name: 'SWORD', dmg: 2, fireRate: 0.26,
  melee: true, reach: 34,   // base slash hitbox px in front of the player
  kick: 0, range: 0, pierce: 99,
  comboWindow: 0.62,        // seconds after a swing to chain into next hit
  combo: [
    { name: 'SLASH',    dmg: 2, reach: 34, fireRate: 0.26, ttl: 0.14, lunge: 55,  color: '#dbe7ff' },
    { name: 'CROSS',    dmg: 2, reach: 36, fireRate: 0.26, ttl: 0.14, lunge: 70,  color: '#8ff0f6' },
    { name: 'FINISHER', dmg: 4, reach: 44, fireRate: 0.42, ttl: 0.18, lunge: 105, color: '#ffd23f', hitstop: 0.036 },
  ],
  w: 0, h: 0, color: '#dbe7ff', // steel blade
});
