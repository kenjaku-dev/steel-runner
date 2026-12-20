/* =============================================================
 * systems/hud.js — modern HD HUD in two layers:
 *   CANVAS: frosted HP card (hearts + delayed trail bar + air-jump
 *     pips + key pill), cinematic boss bar with phase notches,
 *     compact level-progress rail, dynamic 1-N controls hint.
 *   DOM (#weaponbar): sleek clickable weapon dock with Nano Banana
 *     icons and live cooldown sweep bar.
 * ============================================================= */
const HUD = (() => {
  function drawProgressRail(player, world, level, hasKey) {
    const C = CONFIG.COLORS;
    const railW = 92;
    const rightPad = Settings.data.showFps ? 52 : 8;
    const rx = Render.w - rightPad - railW;
    const ry = 8;

    Render.roundBox(rx - 4, ry - 3, railW + 8, 12, 6, {
      fill: 'rgba(10, 14, 26, 0.72)',
      border: 'rgba(130,152,200,0.22)',
      borderW: 0.6,
    });
    const exitX = (level.exit && level.exit.x) ? level.exit.x : world.w;
    const prog = Math.max(0, Math.min(1, player.x / Math.max(1, exitX)));
    const trackY = ry + 3;
    Render.roundBox(rx, trackY, railW, 2.2, 1, { fill: 'rgba(130,152,200,0.24)' });
    Render.roundBox(rx, trackY, Math.max(2, railW * prog), 2.2, 1, { fill: C.secondary });

    // Checkpoint ticks
    for (const cp of level.checkpoints ?? []) {
      const cx = rx + Math.max(0, Math.min(1, cp.x / Math.max(1, exitX))) * railW;
      Render.box(cx - 0.5, trackY - 1.4, 1.2, 5, { fill: 'rgba(92,224,133,0.75)' });
    }
    // Key diamond pip
    if (level.key && !hasKey) {
      const kx = rx + Math.max(0, Math.min(1, level.key.x / Math.max(1, exitX))) * railW;
      Render.circle(kx, trackY + 1.1, 2.0, { fill: C.primary });
    }
    // Exit portal pip
    Render.circle(rx + railW, trackY + 1.1, 2.4, {
      fill: (level.key && !hasKey) || (world.boss && world.boss.hp > 0) ? C.danger : C.success,
    });
    // Player marker
    Render.circle(rx + railW * prog, trackY + 1.1, 2.5, { fill: '#ffffff', border: C.secondary, borderW: 0.9 });
  }

  function draw({ player, world, level, levelIndex, hasKey, showHint = true, streak = 0, runTime = 0, coresCollected = 0, coresTotal = 0 }) {
    const C = CONFIG.COLORS;
    const isBoss = Boolean(world.boss && world.boss.hp > 0);

    // ---- Top-left: Status Card (Level label + HP bar + Hearts + Divider + DSH/2J) ----
    const cardW = 126;
    const cardH = level.key ? 40 : 30;
    UI.panel(6, 5, cardW, cardH, { r: 7, fill: 'rgba(10,14,26,0.80)' });

    Render.text('L' + (levelIndex + 1) + ' · ' + (level.name || ''), 12, 8.2, {
      size: 5.6,
      mono: true,
      color: C.textDim,
    });

    // Smooth HP bar with delayed damage trail (danger red when 1 hit away on any difficulty)
    const oneHitHp = (CONFIG.DIFFICULTY[Settings.data.difficulty]?.damage ?? 1) + 0.01;
    const hpColor = player.hp <= Math.max(oneHitHp, player.maxHp * 0.3) ? C.danger
      : player.hp <= player.maxHp * 0.55 ? C.warning : C.success;
    UI.progressBar(12, 16.5, 82, 5.2, player.hp, player.maxHp, player.hpTrail ?? player.hp, {
      color: hpColor,
      trailColor: 'rgba(255,214,120,0.85)',
    });

    // Numeric HP pill
    Render.text(Math.ceil(Math.max(0, player.hp)) + '/' + player.maxHp, 125, 16.0, {
      size: 5.9,
      mono: true,
      color: C.text,
      align: 'right',
    });

    // Mini heart row + vertical tech divider + DSH/2J pips
    const maxHearts = Math.min(8, player.maxHp);
    for (let i = 0; i < maxHearts; i++) {
      UI.heartIcon(12 + i * 7.8, 24.4, 5.9, i < Math.ceil(player.hp));
    }
    Render.box(74.5, 24.2, 0.7, 7.2, { fill: 'rgba(148,172,220,0.22)' });
    const airReady = player.grounded || (player.jumpsLeft ?? 0) > 0;
    const dashReady = (player.dashCd ?? 0) <= 0 && (player.grounded || player.airDashReady !== false);
    Render.text('DSH', 79.5, 25.0, { size: 4.5, mono: true, color: dashReady ? '#8ff0f6' : C.textDim });
    Render.circle(94.5, 27.6, 2.0, {
      fill: dashReady ? '#8ff0f6' : 'rgba(100,115,150,0.35)',
      border: dashReady ? '#ffffff' : 'rgba(130,152,200,0.22)',
      borderW: 0.5,
    });
    Render.text('2J', 102.5, 25.0, { size: 4.8, mono: true, color: airReady ? C.secondary : C.textDim });
    Render.circle(114.5, 27.6, 2.0, {
      fill: airReady ? C.secondary : 'rgba(100,115,150,0.35)',
      border: airReady ? '#c8fbff' : 'rgba(130,152,200,0.22)',
      borderW: 0.5,
    });

    // Key badge row (only on keyed levels)
    if (level.key) {
      UI.pill(12, 33, 52, 8.5, hasKey ? 'KEY READY' : 'FIND KEY', {
        fill: hasKey ? 'rgba(30,68,40,0.85)' : 'rgba(42,36,20,0.82)',
        border: hasKey ? C.success : C.primary,
        color: hasKey ? C.success : C.primary,
        size: 5.0,
      });
    }

    // ---- Top-center: Boss Health Bar ----
    if (isBoss) {
      const b = world.boss;
      const bw = 186;
      const bx = Render.w / 2 - bw / 2;
      const by = 16;
      const phaseCol = b.phase === 3 ? C.danger : b.phase === 2 ? C.warning : C.secondary;

      UI.panel(bx - 6, 4, bw + 12, 22, {
        r: 7,
        fill: 'rgba(16, 10, 22, 0.88)',
        border: b.phase === 3 ? C.danger : 'rgba(180,120,160,0.40)',
        glow: b.phase === 3 ? C.danger : undefined,
        blur: 10,
      });
      // Phase pips (left of title)
      for (let pi = 1; pi <= 3; pi++) {
        Render.circle(bx + (pi - 1) * 5.2, 9.6, 1.6, {
          fill: pi <= b.phase ? phaseCol : 'rgba(120,130,160,0.28)',
        });
      }
      Render.text((b.name ?? 'BOSS') + (b.phase === 3 ? ' · OVERDRIVE' : b.phase === 2 ? ' · PHASE 2' : ''),
        Render.w / 2, 7.0, {
          size: 6.0,
          mono: true,
          color: phaseCol,
          align: 'center',
          shadow: true,
        });
      UI.progressBar(bx, by, bw, 6.2, b.hp, b.maxHp, b.hpTrail ?? b.hp, {
        color: phaseCol,
        trailColor: 'rgba(255,255,255,0.72)',
      });
      for (const n of b.notches ?? []) {
        const nx = bx + (bw * n) / b.maxHp;
        Render.box(nx, by + 0.6, 1, 5, { fill: 'rgba(10,12,20,0.88)' });
      }
      // Live tactical state badge (CHARGING / VULNERABLE) for crisp combat readability
      if (b.tacticalLabel) {
        const vuln = b.tacticalLabel === 'VULNERABLE';
        const pillCol = vuln ? C.success : C.warning;
        UI.pill(Render.w / 2 - 26, by + 11.5, 52, 8.2, b.tacticalLabel, {
          fill: vuln ? 'rgba(16,46,30,0.88)' : 'rgba(54,28,14,0.88)',
          border: pillCol,
          color: pillCol,
          size: 4.8,
        });
      }
    }

    // ---- Top-right: Level Progress Rail + Live Speedrun Timer & Cores ----
    drawProgressRail(player, world, level, hasKey);
    const rightPad = Settings.data.showFps ? 52 : 8;
    const tStr = typeof Records !== 'undefined' ? Records.formatTime(runTime) : '00:00.0';
    const metaW = coresTotal > 0 ? 74 : 42;
    const metaLabel = coresTotal > 0 ? (tStr + ' · ◆' + coresCollected + '/' + coresTotal) : tStr;
    UI.pill(Render.w - rightPad - metaW, 20.5, metaW, 9.2, metaLabel, {
      fill: 'rgba(10, 14, 26, 0.78)',
      border: coresTotal > 0 && coresCollected >= coresTotal ? C.primary : 'rgba(130,152,200,0.26)',
      color: coresTotal > 0 && coresCollected >= coresTotal ? C.primary : C.text,
      size: 4.8,
    });

    // Kill streak pill (appears subtly when chaining defeats without damage)
    if (streak >= 2) {
      UI.pill(Render.w - rightPad - 46, 32, 46, 9.5, 'STREAK ×' + streak, {
        fill: 'rgba(48, 36, 14, 0.85)',
        border: C.primary,
        color: C.primary,
        size: 4.8,
      });
    }

    // ---- Bottom: Dynamic controls hint (hidden behind pause/gameover overlays) ----
    if (showHint) {
      const wCount = Weapons.count();
      UI.hintBar('A/D MOVE   SPACE JUMP(×2)   SHIFT DASH   X FIRE   W+X UP   1-' + wCount + ' SWAP   ESC PAUSE');
    }
  }

  /* ---- DOM weapon dock (below the canvas, clickable, live cooldown) ---- */
  let barEl = null;
  let builtSig = '';
  let lastActive = -1;
  let clickBound = false;

  function el() {
    if (!barEl) barEl = document.getElementById('weaponbar');
    return barEl;
  }

  function bindClick(e) {
    if (clickBound || !e || typeof e.addEventListener !== 'function') return;
    clickBound = true;
    e.addEventListener('click', (ev) => {
      const slot = ev.target && ev.target.closest ? ev.target.closest('.wslot') : null;
      if (!slot) return;
      const idx = Number(slot.getAttribute('data-i'));
      const g = window.__game;
      if (g && g.player && !Number.isNaN(idx)) {
        g.player.switchWeapon(idx);
      }
    });
  }

  function showWeaponBar(on) {
    const e = el();
    if (e) {
      bindClick(e);
      e.classList.toggle('on', on);
    }
    if (typeof Touch !== 'undefined' && Touch.setVisible) Touch.setVisible(on);
    if (typeof Render !== 'undefined' && Render.resize) Render.resize();
  }

  function weaponBar(player) {
    const e = el();
    if (!e || !e.classList.contains('on')) return;
    bindClick(e);
    const names = Weapons.names();
    const sig = names.join(',');
    const root = (typeof window !== 'undefined' && window.__ASSET_ROOT) ? window.__ASSET_ROOT : '';

    if (sig !== builtSig || !e.innerHTML) {
      builtSig = sig;
      lastActive = -1;
      e.innerHTML = names.map((n, i) => {
        const key = Weapons.order[i];
        const def = Weapons.get(i);
        const iconSrc = root + 'assets/weapons/' + key + '.png';
        return '<div class="wslot" data-i="' + i + '" style="--wcol:' + def.color + '" title="' + n + ' (' + (i + 1) + ')">' +
          '<span class="wkey">' + (i + 1) + '</span>' +
          '<img class="wicon-img" src="' + iconSrc + '" alt="" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'inline-block\'">' +
          '<span class="wicon" style="display:none;background:' + def.color + '"></span>' +
          '<span class="wname">' + n + '</span>' +
          '<span class="wcd"></span>' +
          '</div>';
      }).join('');
    }

    const slots = e.querySelectorAll('.wslot');
    if (player && player.weapon !== lastActive) {
      lastActive = player.weapon;
      for (let i = 0; i < slots.length; i++) {
        if (slots[i].classList) slots[i].classList.toggle('active', i === lastActive);
      }
    }

    // Update live cooldown sweep bar on the active slot
    if (player && slots.length > 0) {
      const def = Weapons.get(player.weapon);
      const pct = (def && def.fireRate > 0 && player.cooldown > 0)
        ? Math.min(100, Math.round((player.cooldown / def.fireRate) * 100))
        : 0;
      for (let i = 0; i < slots.length; i++) {
        const cdEl = slots[i].querySelector ? slots[i].querySelector('.wcd') : null;
        if (cdEl && cdEl.style) cdEl.style.width = (i === player.weapon ? pct : 0) + '%';
      }
    }
  }

  return { draw, weaponBar, showWeaponBar };
})();
window.HUD = HUD;
