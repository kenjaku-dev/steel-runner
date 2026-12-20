/* =============================================================
 * screens/screen.game.js — THE GAME: plays the current level
 * with Nano Banana HD backdrops, painted tiled platforms, soft
 * ambient lighting, animated checkpoints/key/hearts/portal,
 * render interpolation (alpha), and hitstop-aware bookkeeping.
 * ============================================================= */
const ScreenGame = (() => {
  let level, levelIndex, world, player;
  let hasKey = false, victory = false, introT = 0;
  let activated;
  let collected;
  let coresSet;
  let runTime = 0;
  let tookDamage = false;
  let lastRank = null;
  let kills = 0, streak = 0;
  let drops = [];

  function onEnemyKill(e) {
    kills++;
    streak++;
    // Fair aggressive-play recovery: every 5th kill drops a temporary +1 HP heart when hurt
    if (player && player.hp < player.maxHp && kills % 5 === 0 && e) {
      drops.push({ x: e.x + e.w / 2 - 4, y: e.y - 2, vy: -90, ttl: 8.0, t: 0 });
    }
  }

  function onPlayerHurt() {
    streak = 0;
    tookDamage = true;
  }

  function fromLevelSelect() {
    try {
      return new URLSearchParams(location.search || '').get('from') === 'select';
    } catch (e) {
      return false;
    }
  }

  function enter() {
    levelIndex = LevelLoader.current;
    level = LevelLoader.get(levelIndex);
    hasKey = false;
    victory = false;
    introT = 1.6;
    activated = new Set();
    collected = new Set();
    coresSet = new Set();
    runTime = 0;
    tookDamage = false;
    lastRank = null;
    kills = 0;
    streak = 0;
    drops = [];

    // Previewing a later stage from Level Select does not jump CONTINUE ahead
    if (!fromLevelSelect()) {
      LevelLoader.saveProgress(levelIndex + 1);
    }

    const isBoss = LevelLoader.isBoss(levelIndex);
    const bossKind = isBoss ? Math.min(2, Math.floor((levelIndex + 1) / 5)) : 0;
    if (typeof Assets !== 'undefined' && Assets.preloadLevel) {
      Assets.preloadLevel(level, isBoss, bossKind);
    }

    player = Player.create(level.spawn.x, level.spawn.y);
    Camera.reset();
    Camera.setArena(isBoss);
    Bullets.clear();
    Particles.clear();
    Fx.reset();
    Fx.fadeIn(0.42);
    const T = LevelLoader.THEMES[level.theme] ?? LevelLoader.THEMES.grass;
    Fx.toast('LEVEL ' + (levelIndex + 1), level.name, isBoss ? CONFIG.COLORS.danger : CONFIG.COLORS.primary, 1.8);

    HUD.showWeaponBar(true);
    if (Sound.setIntensity) Sound.setIntensity(1);
    Sound.startMusic(level.theme);

    const baseSolids = [
      { x: -8, y: 0, w: 8, h: level.h, wall: true },
      { x: level.w, y: 0, w: 8, h: level.h, wall: true },
      ...level.platforms,
    ];
    if (typeof Hazards !== 'undefined' && Hazards.init) Hazards.init(level.hazards ?? []);

    world = {
      w: level.w, h: level.h,
      baseSolids,
      solids: baseSolids.concat(typeof Hazards !== 'undefined' ? Hazards.activeSolids() : []),
      enemies: Enemies.spawnAll(level.enemies, levelIndex),
      player,
    };
    world.boss = isBoss
      ? Boss.create(level.bossSpawn ?? { x: level.w - 160, y: 202 },
                    Math.min(2, Math.floor((levelIndex + 1) / 5)))
      : undefined;

    window.__game = {
      get player() { return player; },
      get world() { return world; },
      get level() { return level; },
      get levelIndex() { return levelIndex; },
      get hasKey() { return hasKey; },
      get victory() { return victory; },
      get collectedCount() { return collected.size; },
      get coresCollected() { return coresSet ? coresSet.size : 0; },
      get coresTotal() { return (level && level.cores) ? level.cores.length : 0; },
      get runTime() { return runTime; },
      get lastRank() { return lastRank; },
    };
  }

  const doorRect = () => ({ x: level.exit.x, y: level.exit.y, w: 16, h: 32 });
  const keyRect = () => ({ x: level.key.x, y: level.key.y, w: 8, h: 8 });

  function doorLocked() {
    if (LevelLoader.isBoss(levelIndex)) {
      return !(world.boss && world.boss.hp <= 0);
    }
    return Boolean(level.key) && !hasKey;
  }

  function checkStateTransitions() {
    if (player.y > world.h + 30) player.die();
    if (player.dead) {
      Game.switchTo('gameover');
      return true;
    }

    if (!doorLocked() && Physics.overlap(player, doorRect())) {
      const saveRun = () => {
        if (typeof Records !== 'undefined' && Records.save) {
          const res = Records.save(levelIndex + 1, {
            time: runTime,
            deaths: player.deaths,
            cores: coresSet.size,
            maxCores: (level.cores || []).length,
            parTime: level.parTime || 45,
            hitless: !tookDamage && player.deaths === 0,
          });
          lastRank = res.rank;
        }
      };
      if (LevelLoader.next()) {
        saveRun();
        Sound.play('door');
        enter();
      } else if (LevelLoader.isBoss(levelIndex)) {
        saveRun();
        victory = true;
        LevelLoader.saveProgress(levelIndex + 2);
        Sound.stopMusic();
        Sound.play('victory');
        Sound.play('rank');
        Fx.flash(0.6);
      } else {
        saveRun();
        Sound.play('door');
        Fx.flash(0.35);
        location.href = 'level' + (levelIndex + 2) + '.html';
      }
      return true;
    }
    return false;
  }

  function victoryButtons() {
    const cx = Render.w / 2;
    const hasNext = levelIndex + 1 < LevelLoader.CATALOG.length;
    if (hasNext) {
      return [
        {
          label: 'NEXT LEVEL (L' + (levelIndex + 2) + ')',
          accent: CONFIG.COLORS.success,
          rect: { x: cx - 122, y: 154, w: 118, h: 22 },
          action: () => { location.href = 'level' + (levelIndex + 2) + '.html'; },
        },
        {
          label: 'MAIN MENU',
          accent: CONFIG.COLORS.primary,
          rect: { x: cx + 4, y: 154, w: 118, h: 22 },
          action: () => { location.href = '../index.html'; },
        },
      ];
    }
    return [
      {
        label: 'RETURN TO MENU',
        accent: CONFIG.COLORS.primary,
        rect: { x: cx - 80, y: 154, w: 160, h: 22 },
        action: () => { location.href = '../index.html'; },
      },
    ];
  }

  function update(dt) {
    Fx.update(dt);
    if (victory) {
      const btns = victoryButtons();
      for (const b of btns) {
        if (UI.hit(b.rect) && Input.consumeClick()) {
          Sound.play('uiSelect');
          b.action();
          return;
        }
      }
      if (Input.confirm()) {
        Sound.play('uiSelect');
        btns[0].action();
        return;
      }
      if (Input.cancel()) {
        Sound.play('uiMove');
        location.href = '../index.html';
        return;
      }
      return;
    }

    Sound.startMusic(level.theme);

    if (Fx.hitstopActive()) {
      Camera.update(dt);
      // Authoritative transitions stay instantaneous even during freeze frames
      checkStateTransitions();
      return;
    }

    if (introT > 0) {
      introT -= dt;
      if (Input.confirm()) introT = 0;
    }
    runTime += dt;

    if (typeof Hazards !== 'undefined' && Hazards.update) {
      Hazards.update(dt, world);
      world.solids = world.baseSolids.concat(Hazards.activeSolids());
    }
    player.update(dt, world);
    Enemies.update(dt, world);
    Boss.update(dt, world);
    Bullets.update(dt, world);
    Camera.follow(player, world, dt);
    Camera.update(dt);
    Particles.update(dt);

    if (checkStateTransitions()) return;

    // checkpoints
    for (const cp of level.checkpoints ?? []) {
      if (!activated.has(cp) && Physics.overlap(player, { x: cp.x - 6, y: cp.y - 6, w: 24, h: 30 })) {
        activated.add(cp);
        player.checkpoint = { x: cp.x, y: cp.y };
        Bullets.flash(cp.x + 4, cp.y, CONFIG.COLORS.success);
        Particles.spark(cp.x + 4, cp.y - 8, CONFIG.COLORS.success);
        Particles.ring(cp.x + 4, cp.y, 4, 24, 0.35, CONFIG.COLORS.success, 1.8);
        Fx.toast('CHECKPOINT', 'PROGRESS SAVED', CONFIG.COLORS.success, 1.2);
        Sound.play('checkpoint');
      }
    }

    // key pickup
    if (level.key && !hasKey && Physics.overlap(player, keyRect())) {
      hasKey = true;
      Bullets.flash(level.key.x + 4, level.key.y + 4, CONFIG.COLORS.primary);
      Particles.burst(level.key.x + 4, level.key.y + 4, 10, CONFIG.COLORS.primary, { speed: 80 });
      Particles.ring(level.key.x + 4, level.key.y + 4, 3, 22, 0.32, CONFIG.COLORS.primary, 1.6);
      Fx.toast('KEY ACQUIRED', 'EXIT DOOR UNLOCKED', CONFIG.COLORS.primary, 1.4);
      Sound.play('pickup');
    }

    // Data Core collectibles (3 hidden diamonds per exploration level)
    for (const c of level.cores ?? []) {
      if (coresSet.has(c)) continue;
      if (Physics.overlap(player, { x: c.x - 2, y: c.y - 2, w: 12, h: 12 })) {
        coresSet.add(c);
        Bullets.flash(c.x + 4, c.y + 4, CONFIG.COLORS.secondary);
        Particles.burst(c.x + 4, c.y + 4, 14, CONFIG.COLORS.secondary, {
          colors: ['#8ff0f6', '#ffd23f', '#ffffff'], speed: 95, life: 0.45,
        });
        Particles.ring(c.x + 4, c.y + 4, 3, 24, 0.34, '#8ff0f6', 1.8);
        Fx.dmg(c.x + 4, c.y - 2, 'CORE ' + coresSet.size + '/' + (level.cores ? level.cores.length : 3), '#8ff0f6');
        Fx.toast('DATA CORE ' + coresSet.size + '/' + (level.cores ? level.cores.length : 3),
          coresSet.size === (level.cores ? level.cores.length : 3) ? 'ALL CORES FOUND!' : 'SIGNAL SECURED',
          CONFIG.COLORS.secondary, 1.3);
        Sound.play('core');
      }
    }

    // health pickups
    for (const pk of level.pickups ?? []) {
      if (collected.has(pk)) continue;
      if (!Physics.overlap(player, { x: pk.x, y: pk.y, w: 10, h: 10 })) continue;
      if (player.hp >= player.maxHp) continue;
      collected.add(pk);
      player.hp = Math.min(player.maxHp, player.hp + 1);
      Particles.burst(pk.x + 5, pk.y + 5, 10, CONFIG.COLORS.success, {
        colors: [CONFIG.COLORS.success, '#ffffff'], speed: 76,
      });
      Particles.ring(pk.x + 5, pk.y + 5, 2, 16, 0.28, CONFIG.COLORS.success, 1.4);
      Fx.dmg(pk.x + 5, pk.y, '+1', CONFIG.COLORS.success);
      Sound.play('heal');
    }

    // temporary kill-drop heart orbs
    for (let i = drops.length - 1; i >= 0; i--) {
      const dr = drops[i];
      dr.t += dt;
      dr.ttl -= dt;
      dr.vy = Math.min(dr.vy + 320 * dt, 160);
      dr.y += dr.vy * dt;
      for (const s of world.solids) {
        if (s.wall) continue;
        if (dr.x + 8 > s.x && dr.x < s.x + s.w && dr.y + 8 >= s.y && dr.y <= s.y + 10 && dr.vy > 0) {
          dr.y = s.y - 8;
          dr.vy = 0;
        }
      }
      if (dr.ttl <= 0) { drops.splice(i, 1); continue; }
      if (Physics.overlap(player, { x: dr.x, y: dr.y, w: 9, h: 9 }) && player.hp < player.maxHp) {
        player.hp = Math.min(player.maxHp, player.hp + 1);
        Particles.burst(dr.x + 4, dr.y + 4, 8, CONFIG.COLORS.success, { speed: 68 });
        Fx.dmg(dr.x + 4, dr.y, '+1', CONFIG.COLORS.success);
        Sound.play('heal');
        drops.splice(i, 1);
      }
    }

    if (Input.cancel()) {
      Sound.play('pause');
      Game.switchTo('pause');
    }
  }

  function drawPlatform(ctx, s, T, tilePat) {
    const ground = s.h >= 20;
    const r = ground ? 2 : 2.5;

    // Soft floating-platform drop shadow
    if (!ground) {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(s.x + 1, s.y + 3, s.w, s.h, r);
      else ctx.rect(s.x + 1, s.y + 3, s.w, s.h);
      ctx.fill();
    }

    ctx.save();
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(s.x, s.y, s.w, s.h, r);
    else ctx.rect(s.x, s.y, s.w, s.h);
    ctx.clip();

    if (tilePat) {
      ctx.save();
      ctx.scale(0.18, 0.18);
      ctx.fillStyle = tilePat;
      ctx.fillRect(s.x / 0.18, s.y / 0.18, s.w / 0.18, s.h / 0.18);
      ctx.restore();
      // Vertical depth shade for solid grounding
      const sh = ctx.createLinearGradient(0, s.y, 0, s.y + s.h);
      sh.addColorStop(0, 'rgba(255,255,255,0.08)');
      sh.addColorStop(1, 'rgba(0,0,0,0.44)');
      ctx.fillStyle = sh;
      ctx.fillRect(s.x, s.y, s.w, s.h);
    } else {
      ctx.fillStyle = ground ? T.ground : T.plat;
      ctx.fillRect(s.x, s.y, s.w, s.h);
    }

    // Lit surface top rim cap + underside architectural bevel
    ctx.fillStyle = ground ? T.groundTop : T.platTop;
    ctx.fillRect(s.x, s.y, s.w, ground ? 3.2 : 2.3);
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    ctx.fillRect(s.x, s.y, s.w, 0.9);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(s.x, s.y + (ground ? 3.2 : 2.3), s.w, 1.1);
    if (!ground && s.h >= 6) {
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.fillRect(s.x, s.y + s.h - 2, s.w, 2);
    }
    ctx.restore();

    // Crisp rim outline
    Render.roundBox(s.x, s.y, s.w, s.h, r, {
      border: 'rgba(10,14,24,0.76)', borderW: 0.75,
    });
  }

  function drawLightPool(ctx, lx, ly, r, color, alpha) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(lx, ly, 1, lx, ly, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(lx, ly, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawFrame(alpha = 1, showHint = true) {
    const T = LevelLoader.THEMES[level.theme] ?? LevelLoader.THEMES.grass;
    const C = CONFIG.COLORS;
    const tNow = performance.now() / 1000;
    const ctx = Render.ctx;
    const camX = Camera.prevX + (Camera.x - Camera.prevX) * alpha;
    const camY = Camera.prevY + (Camera.y - Camera.prevY) * alpha;

    Render.clear(T.bg);
    Backdrop.draw(level.theme, camX, camY, tNow);

    ctx.save();
    Camera.apply(ctx, alpha);

    // Painted HD platforms & ground (frustum culled)
    const tilePat = typeof Assets !== 'undefined' ? Assets.pattern('tile_' + level.theme, ctx) : null;
    for (const s of world.baseSolids ?? world.solids) {
      if (s.wall) continue;
      if (s.x + s.w < camX - 24 || s.x > camX + Render.w + 24) continue;
      drawPlatform(ctx, s, T, tilePat);
    }
    if (typeof Hazards !== 'undefined' && Hazards.draw) Hazards.draw(ctx, alpha);

    // Checkpoints
    for (const cp of level.checkpoints ?? []) {
      const on = activated.has(cp);
      const wave = on ? Math.sin(tNow * 6) * 1.4 : 0;
      if (on) {
        drawLightPool(ctx, cp.x + 4, cp.y - 6, 26, C.success, 0.22);
        const beam = ctx.createLinearGradient(0, cp.y - 48, 0, cp.y + 14);
        beam.addColorStop(0, 'rgba(92,224,133,0)');
        beam.addColorStop(1, 'rgba(92,224,133,0.16)');
        ctx.fillStyle = beam;
        ctx.fillRect(cp.x - 1, cp.y - 48, 9, 62);
      }
      Render.roundBox(cp.x + 2, cp.y - 12, 2.5, 28, 1, { fill: on ? '#d8ffe4' : '#424a62' });
      ctx.fillStyle = on ? C.primary : '#2f3548';
      ctx.beginPath();
      ctx.moveTo(cp.x + 4.5, cp.y - 10);
      ctx.lineTo(cp.x + 14, cp.y - 7.5 + wave);
      ctx.lineTo(cp.x + 4.5, cp.y - 4);
      ctx.closePath();
      ctx.fill();
    }

    // Key pickup
    if (level.key && !hasKey) {
      const bob = Math.sin(tNow * 4) * 2.2;
      const kx = level.key.x + 4, ky = level.key.y + 4 + bob;
      drawLightPool(ctx, kx, ky, 18, C.primary, 0.28);
      const kImg = typeof Assets !== 'undefined' ? Assets.get('key') : null;
      if (kImg) {
        Render.sprite(kImg, kx, ky, 14, 6.3, { anchorX: 0.5, anchorY: 0.5, rotate: Math.sin(tNow * 2.5) * 0.1 });
      } else {
        Render.circle(kx - 2, ky, 2.2, { border: C.primary, borderW: 1 });
        Render.line(kx, ky, kx + 4, ky, { color: C.primary, w: 1.2 });
      }
    }

    // Data Core diamonds (glowing rotating collectible crystals)
    for (const c of level.cores ?? []) {
      if (coresSet.has(c)) continue;
      const bob = Math.sin(tNow * 4.2 + c.x * 0.05) * 2.4;
      const cx = c.x + 4, cy = c.y + 4 + bob;
      drawLightPool(ctx, cx, cy, 18, C.secondary, 0.30);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.globalCompositeOperation = 'lighter';
      // Orbiting ring
      ctx.strokeStyle = 'rgba(255,210,63,0.65)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.ellipse(0, 0, 6.2, 2.4, tNow * 1.8, 0, Math.PI * 2);
      ctx.stroke();
      // Diamond crystal body
      const wScale = 0.65 + 0.35 * Math.abs(Math.cos(tNow * 3.2 + c.x));
      ctx.fillStyle = '#8ff0f6';
      ctx.beginPath();
      ctx.moveTo(0, -5.2);
      ctx.lineTo(4.0 * wScale, 0);
      ctx.lineTo(0, 5.2);
      ctx.lineTo(-4.0 * wScale, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -2.8);
      ctx.lineTo(1.8 * wScale, 0);
      ctx.lineTo(0, 2.8);
      ctx.lineTo(-1.8 * wScale, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Health pickups
    const hImg = typeof Assets !== 'undefined' ? Assets.get('heart') : null;
    for (const pk of level.pickups ?? []) {
      if (collected.has(pk)) continue;
      const bob = Math.sin(tNow * 3.4 + pk.x) * 2.0;
      const px = pk.x + 4, py = pk.y + 4 + bob;
      drawLightPool(ctx, px, py, 14, C.danger, 0.24);
      if (hImg) {
        Render.sprite(hImg, px, py, 10.5, 10.0, { anchorX: 0.5, anchorY: 0.5 });
      } else {
        Render.circle(px - 2, py - 1, 2.3, { fill: C.danger });
        Render.circle(px + 2, py - 1, 2.3, { fill: C.danger });
      }
    }

    // temporary kill-drop heart orbs
    for (const dr of drops) {
      if (dr.ttl < 2.0 && Math.floor(dr.t * 14) % 2 === 0) continue;
      const bob = Math.sin(tNow * 5 + dr.x) * 1.4;
      drawLightPool(ctx, dr.x + 4, dr.y + 4 + bob, 12, C.success, 0.25);
      if (hImg) Render.sprite(hImg, dr.x + 4, dr.y + 4 + bob, 8.8, 8.4, { anchorX: 0.5, anchorY: 0.5 });
      else Render.circle(dr.x + 4, dr.y + 4 + bob, 3, { fill: C.danger });
    }

    // Exit portal
    const locked = doorLocked();
    const d = doorRect();
    const portalCol = locked ? C.danger : C.success;
    drawLightPool(ctx, d.x + d.w / 2, d.y + d.h / 2, locked ? 20 : 34, portalCol, locked ? 0.16 : 0.28);
    Render.roundBox(d.x - 1, d.y, d.w + 2, d.h, 4, {
      fill: locked ? 'rgba(42,16,28,0.92)' : 'rgba(12,34,42,0.9)',
      border: portalCol,
      borderW: 1.3,
    });
    if (locked) {
      for (let r = 0; r < 3; r++) {
        Render.roundBox(d.x + 2, d.y + 7 + r * 8, d.w - 4, 2.5, 1, { fill: 'rgba(255,93,108,0.68)' });
      }
    } else {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(d.x + d.w / 2, d.y + d.h / 2);
      ctx.strokeStyle = 'rgba(92,224,133,0.75)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.5 + Math.sin(tNow * 4) * 1, 11, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(180,255,220,0.4)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 3, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Soft ambient hero light around player
    drawLightPool(ctx, player.x + player.w / 2, player.y + player.h / 2, 26, C.secondary, 0.12);

    player.draw(ctx, alpha, world.solids);
    Enemies.draw(ctx, alpha);
    Boss.draw(ctx, world.boss, alpha);
    Bullets.draw(ctx, alpha, world.solids);
    Particles.draw(ctx, alpha);
    Fx.drawWorld(ctx);
    ctx.restore();

    // Boss phase-reactive arena edge glaze + subtle non-blocking intro framing
    if (world.boss && world.boss.hp > 0) {
      const ph = world.boss.phase;
      if (ph >= 2) {
        const pulse = 0.5 + 0.5 * Math.sin(tNow * (ph === 3 ? 6.5 : 3.2));
        const g = ctx.createRadialGradient(
          Render.w / 2, Render.h / 2, Render.h * 0.36,
          Render.w / 2, Render.h / 2, Render.w * 0.68
        );
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(1, ph === 3
          ? 'rgba(255,60,82,' + (0.14 + pulse * 0.12).toFixed(3) + ')'
          : 'rgba(255,159,69,' + (0.08 + pulse * 0.06).toFixed(3) + ')');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, Render.w, Render.h);
      }
      if (introT > 0.45) {
        const bar = Math.min(1, (introT - 0.45) / 0.55) * 10;
        ctx.fillStyle = 'rgba(6,8,16,0.78)';
        ctx.fillRect(0, 0, Render.w, bar);
        ctx.fillRect(0, Render.h - bar, Render.w, bar);
      }
    }

    // Subtle peripheral danger heartbeat when player is 1 hit away from death (all difficulties)
    const oneHitHp = (CONFIG.DIFFICULTY[Settings.data.difficulty]?.damage ?? 1) + 0.01;
    if (player && !player.dead && player.hp <= oneHitHp) {
      const beat = 0.5 + 0.5 * Math.sin(tNow * 8.5);
      const g = ctx.createRadialGradient(
        Render.w / 2, Render.h / 2, Render.h * 0.34,
        Render.w / 2, Render.h / 2, Render.w * 0.66
      );
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(255,48,72,' + (0.12 + beat * 0.14).toFixed(3) + ')');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, Render.w, Render.h);
    }

    HUD.draw({
      player, world, level, levelIndex, hasKey, showHint, streak,
      runTime, coresCollected: coresSet ? coresSet.size : 0,
      coresTotal: (level && level.cores) ? level.cores.length : 0,
    });
    HUD.weaponBar(player);
    Fx.draw();
  }

  function draw(alpha = 1) {
    drawFrame(alpha);
    const C = CONFIG.COLORS;
    const cx = Render.w / 2;

    if (victory) {
      const bs = world.boss;
      const btns = victoryButtons();
      const rank = lastRank || 'A';
      const rankCol = rank === 'S' ? C.primary : (rank === 'A' ? C.secondary : (rank === 'B' ? C.success : C.textDim));
      const tStr = typeof Records !== 'undefined' ? Records.formatTime(runTime) : runTime.toFixed(1) + 's';
      Render.box(0, 0, Render.w, Render.h, { fill: 'rgba(6,8,18,0.72)' });
      UI.panel(cx - 150, 56, 300, 152, {
        r: 12, fill: 'rgba(12,16,30,0.94)', border: C.primary, borderW: 1.2,
        glow: C.primary, blur: 16, bracket: true, bracketColor: 'rgba(255,210,63,0.52)',
      });
      Render.glowText('YOU BEAT THE ' + (bs?.short ?? 'BOSS') + '!', cx, 78, {
        size: 15.5, color: C.primary, align: 'center', glow: C.primary, blur: 10,
      });
      Render.text(bs?.victoryLine ?? 'THE GATE IS OPEN', cx, 104, {
        size: 7.8, color: C.text, align: 'center', shadow: true,
      });

      // Run stats + glowing Rank Stamp
      UI.roundBadge ? null : null;
      Render.roundBox(cx - 122, 118, 244, 28, 6, {
        fill: 'rgba(22,28,48,0.84)',
        border: 'rgba(130,152,200,0.28)',
        borderW: 0.7,
      });
      Render.text('TIME  ' + tStr + '   ·   DEATHS  ' + player.deaths + (!tookDamage && player.deaths === 0 ? '   ·   HITLESS!' : ''),
        cx - 112, 132, { size: 6.4, mono: true, color: C.secondary, baseline: 'middle' });
      Render.roundBox(cx + 88, 121, 28, 22, 5, {
        fill: 'rgba(10,14,24,0.92)', border: rankCol, borderW: 1.2, glow: rankCol, blur: 8,
      });
      Render.glowText(rank, cx + 102, 132.5, {
        size: 13, color: rankCol, align: 'center', baseline: 'middle', glow: rankCol, blur: 8, weight: '800',
      });

      btns.forEach((b, i) => {
        UI.button(b.rect, b.label, {
          active: i === 0,
          hovered: UI.hit(b.rect),
          primary: i === 0,
          chevron: i === 0,
          primaryText: b.accent === C.success ? '#061a0e' : '#0a0c16',
          accent: b.accent,
          size: 7.4,
        });
      });
      Render.text(
        btns.length > 1 ? 'ENTER NEXT LEVEL   ESC MENU   OR CLICK' : 'ENTER / ESC / CLICK TO RETURN TO MENU',
        cx, 190, { size: 5.8, mono: true, color: C.textDim, align: 'center' }
      );
    }
  }

  return { enter, update, draw, drawFrame, onEnemyKill, onPlayerHurt };
})();
window.ScreenGame = ScreenGame;
