/* =============================================================
 * bosses/defs.js — modular boss registry bag (BOSS_DEFS) and
 * shared BossKit helpers for spacing, projectiles, telegraphs,
 * and HD procedural boss overlays.
 * Add a new boss = add ONE file in bosses/ + ONE line in boot.js.
 * ============================================================= */
const BOSS_DEFS = [];
window.BOSS_DEFS = BOSS_DEFS;

const BossKit = (() => {
  const FLOOR_Y = 246;
  const GROUND_Y = FLOOR_Y - 44;

  function cdMult() {
    return CONFIG.DIFFICULTY[Settings.data.difficulty]?.bossCooldown ?? 1.0;
  }

  function spawnWave(b, dir, color, speed = 132) {
    Bullets.spawnRaw({
      x: b.x + b.w / 2 - 7,
      y: FLOOR_Y - 12,
      vx: dir * speed,
      vy: 0,
      w: 14, h: 12,
      dmg: 2,
      hostile: true,
      style: 'wave',
      range: 460,
      color: color ?? CONFIG.COLORS.danger,
    });
  }

  function spawnPlasma(x, y, ang, speed, color) {
    Bullets.spawnRaw({
      x: x - 2.5, y: y - 2.5,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      w: 5, h: 5,
      dmg: 1,
      hostile: true,
      style: 'plasma',
      range: 420,
      color: color ?? '#ff9f45',
    });
  }

  function spawnBolt(x, y, ang, speed, color) {
    Bullets.spawnRaw({
      x: x - 2.5, y: y - 2.5,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      w: 5, h: 5,
      dmg: 1,
      hostile: true,
      style: 'bolt',
      range: 440,
      color: color ?? '#8ff0f6',
    });
  }

  // Maintains readable engagement distance so bosses don't sit directly over the player
  function smartMoveX(b, p, world, speed, minGap, maxGap, dt) {
    const pcx = p.x + p.w / 2;
    const bcx = b.x + b.w / 2;
    const dx = pcx - bcx;
    const adx = Math.abs(dx);
    let moveDir = 0;
    if (adx > maxGap) moveDir = Math.sign(dx);
    else if (adx < minGap) moveDir = -Math.sign(dx || b.dir);
    else moveDir = Math.sin(b.t * 1.4) * 0.25;
    b.x = Math.max(12, Math.min(b.x + moveDir * speed * dt, world.w - b.w - 12));
  }

  function drawGroundShadow(ctx, cx, bottomY, maxRadius = 28) {
    const hAbove = FLOOR_Y - bottomY;
    if (hAbove >= 185) return;
    const s = Math.max(0.35, 1 - Math.max(0, hAbove) / 185);
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,' + (0.40 * s).toFixed(3) + ')';
    ctx.beginPath();
    ctx.ellipse(cx, FLOOR_Y + 0.6, maxRadius * s, 4.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawFloorLight(ctx, cx, color, radius = 44, alpha = 0.22) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(cx, FLOOR_Y, 2, cx, FLOOR_Y, radius);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, FLOOR_Y, radius, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPhaseAura(ctx, cx, cy, color, radius, alpha) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, radius);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawTelegraphRing(ctx, cx, cy, ratio, color, rMin = 12, rMax = 44) {
    const r = rMin + Math.max(0, Math.min(1, ratio)) * (rMax - rMin);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(4, rMin * (1 - ratio * 0.4)), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawAimFan(ctx, cx, cy, baseAng, count, step, len, color, alpha) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 1.05;
    ctx.setLineDash([4, 4]);
    for (let i = 0; i < count; i++) {
      const a = baseAng + (i - (count - 1) / 2) * step;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawWarningShaft(ctx, cx, topY, width, color, pulse) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createLinearGradient(0, topY, 0, FLOOR_Y);
    g.addColorStop(0, 'rgba(255,93,108,0.04)');
    g.addColorStop(1, color);
    ctx.globalAlpha = 0.16 + 0.14 * pulse;
    ctx.fillStyle = g;
    ctx.fillRect(cx - width / 2, topY, width, Math.max(0, FLOOR_Y - topY));

    // Crisp side guide rails
    ctx.globalAlpha = 0.55 + 0.25 * pulse;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.0;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(cx - width / 2, topY); ctx.lineTo(cx - width / 2, FLOOR_Y);
    ctx.moveTo(cx + width / 2, topY); ctx.lineTo(cx + width / 2, FLOOR_Y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Floor impact ellipse reticle
    ctx.globalAlpha = 0.78;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(cx, FLOOR_Y - 0.5, width * 0.62, 4.2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  return {
    FLOOR_Y, GROUND_Y,
    cdMult,
    spawnWave, spawnPlasma, spawnBolt,
    smartMoveX,
    drawGroundShadow, drawFloorLight, drawPhaseAura,
    drawTelegraphRing, drawAimFan, drawWarningShaft,
  };
})();
window.BossKit = BossKit;
