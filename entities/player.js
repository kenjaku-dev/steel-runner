/* =============================================================
 * entities/player.js — player physics, kinesthetic feel, dynamic
 * physics scarf, unarmed HD Nano Banana sprite, active weapon
 * overlay (assets/weapons/*.png), and fallback pixel sprite.
 * ============================================================= */
const Player = (() => {
  // Fallback pixel sprite palette (includes 'G' visor mid-tone fix)
  const PAL = {
    O: '#0e0e1c',
    H: CONFIG.COLORS.secondary,
    M: '#2fa8b2',
    V: '#101024',
    G: '#345870',
    E: '#8ff0f6',
    W: '#e8f6ff',
    B: CONFIG.COLORS.primary,
    D: '#c9931f',
    L: '#3a3a66',
  };

  const FRAMES = {
    idle: [
      '............',
      '...OOOOOO...',
      '..OHHHHHHO..',
      '..OHMHHHHO..',
      '..OVVVVVVO..',
      '..OVGVEVVO..',
      '...OHHHHO...',
      '..OBBBBBBO..',
      '.OBWBBBBWBO.',
      '.OBDBBBBDBO.',
      '..ODBBBBDO..',
      '..OLL..LLO..',
      '..OLL..LLO..',
      '..OLL..LLO..',
      '.OLL....LLO.',
      '.OOO....OOO.',
    ],
    run1: [
      '............',
      '...OOOOOO...',
      '..OHHHHHHO..',
      '..OHMHHHHO..',
      '..OVVVVVVO..',
      '..OVGVEVVO..',
      '...OHHHHO...',
      '..OBBBBBBO..',
      '.OBWBBBBWBO.',
      '.OBDBBBBDBO.',
      '..ODBBBBDO..',
      '..OLL..LLO..',
      '..OLL..LLO..',
      '.OLL....LLO.',
      '.OO......OO.',
      '............',
    ],
    run2: [
      '............',
      '...OOOOOO...',
      '..OHHHHHHO..',
      '..OHMHHHHO..',
      '..OVVVVVVO..',
      '..OVGVEVVO..',
      '...OHHHHO...',
      '..OBBBBBBO..',
      '.OBWBBBBWBO.',
      '.OBDBBBBDBO.',
      '..ODBBBBDO..',
      '...OLLLO....',
      '...OLLLO....',
      '....OLLO....',
      '....OOOO....',
      '............',
    ],
    jump: [
      '............',
      '...OOOOOO...',
      '..OHHHHHHO..',
      '..OHMHHHHO..',
      '..OVVVVVVO..',
      '..OVGVEVVO..',
      '...OHHHHO...',
      '..OBBBBBBO..',
      '.OBWBBBBWBO.',
      '.OBDBBBBDBO.',
      '..ODBBBBDO..',
      '..OLL.LLO...',
      '..OLL.LLO...',
      '..OO...OO...',
      '............',
      '............',
    ],
  };

  function makeScarf(x, y) {
    const nodes = [];
    for (let i = 0; i < 6; i++) nodes.push({ x: x - i * 2.2, y: y + i * 0.4 });
    return nodes;
  }

  function updateScarf(p, dt) {
    const ax = p.x + p.w / 2 - p.facing * 2.2;
    const ay = p.y + 5.4;
    const s = p.scarf;
    s[0].x = ax;
    s[0].y = ay;
    const segLen = 2.6;
    const breeze = -p.facing * (12 + Math.min(26, Math.abs(p.vx) * 0.22));
    for (let i = 1; i < s.length; i++) {
      const prev = s[i - 1];
      const cur = s[i];
      cur.x += (breeze + Math.sin(p.animT * 8 + i * 0.9) * 14) * dt;
      cur.y += (18 - p.vy * 0.08 + Math.cos(p.animT * 6.5 + i * 1.1) * 12) * dt;
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      const d = Math.hypot(dx, dy) || 0.001;
      cur.x = prev.x + (dx / d) * segLen;
      cur.y = prev.y + (dy / d) * segLen;
    }
  }

  function isClear(box, solids) {
    for (const s of solids) if (Physics.overlap(box, s)) return false;
    return true;
  }

  function cornerCorrect(p, solids, dt) {
    if (p.vy >= 0 || !solids || solids.length === 0) return;
    const maxNudge = (CONFIG.FEEL && CONFIG.FEEL.cornerCorrectPx) || 4;
    const nextBox = { x: p.x, y: p.y + p.vy * dt, w: p.w, h: p.h };
    for (const s of solids) {
      if (!Physics.overlap(nextBox, s)) continue;
      if (s.y + s.h > p.y + 1.5) continue; // not hitting underside of ceiling
      const rightPen = (p.x + p.w) - s.x;
      const leftPen = (s.x + s.w) - p.x;
      if (rightPen > 0 && rightPen <= maxNudge) {
        const tryBox = { x: s.x - p.w - 0.01, y: nextBox.y, w: p.w, h: p.h };
        if (isClear(tryBox, solids)) { p.x = tryBox.x; return; }
      }
      if (leftPen > 0 && leftPen <= maxNudge) {
        const tryBox = { x: s.x + s.w + 0.01, y: nextBox.y, w: p.w, h: p.h };
        if (isClear(tryBox, solids)) { p.x = tryBox.x; return; }
      }
    }
  }

  function shadowY(x, yBottom, solids) {
    let best = null;
    for (const s of solids ?? []) {
      if (s.wall) continue;
      if (x >= s.x - 1 && x <= s.x + s.w + 1 && s.y >= yBottom - 1) {
        if (best === null || s.y < best) best = s.y;
      }
    }
    return best;
  }

  function create(x, y) {
    const P = CONFIG.PLAYER;
    const F = CONFIG.FEEL || { apexVy: 32, apexGravScale: 0.68, turnAccelMult: 1.45 };
    const diff = CONFIG.DIFFICULTY[Settings.data.difficulty] ?? CONFIG.DIFFICULTY.normal;
    const maxHp = diff.playerHealth;
    return {
      x, y,
      prevX: x, prevY: y,
      w: P.w, h: P.h,
      vx: 0, vy: 0,
      facing: 1,
      grounded: false,
      coyote: 0,
      jumpBuffer: 0,
      jumpsLeft: 0,
      animT: 0,
      weapon: 0,
      cooldown: 0,
      recoilT: 0,
      slashAnimT: 0,
      swapPop: 0,
      hitFlash: 0,
      maxHp, hp: maxHp, hpTrail: maxHp,
      invincibleT: 0,
      deaths: 0,
      dead: false,
      landT: 0,
      turnDustT: 0,
      spawnX: x, spawnY: y,
      checkpoint: null,
      scarf: makeScarf(x + P.w / 2, y + 6),

      update(dt, world) {
        if (this.dead) return;
        this.prevX = this.x;
        this.prevY = this.y;

        this.invincibleT = Math.max(0, this.invincibleT - dt);
        this.landT = Math.max(0, this.landT - dt);
        this.recoilT = Math.max(0, this.recoilT - dt);
        this.slashAnimT = Math.max(0, this.slashAnimT - dt);
        this.swapPop = Math.max(0, this.swapPop - dt);
        this.hitFlash = Math.max(0, this.hitFlash - dt);
        this.turnDustT = Math.max(0, this.turnDustT - dt);

        // Smooth delayed damage trail for HUD bar
        if (this.hpTrail > this.hp) {
          this.hpTrail = Math.max(this.hp, this.hpTrail - dt * 2.8);
        } else {
          this.hpTrail = this.hp;
        }

        const runDir = (Input.right() ? 1 : 0) - (Input.left() ? 1 : 0);
        if (runDir !== 0) {
          const reversing = this.grounded && Math.sign(this.vx) !== 0 && Math.sign(this.vx) !== runDir;
          this.vx += runDir * P.accel * (reversing ? F.turnAccelMult : 1) * dt;
          if (reversing && Math.abs(this.vx) > 45 && this.turnDustT <= 0) {
            Particles.puff(this.x + this.w / 2, this.y + this.h);
            this.turnDustT = 0.14;
          }
          this.facing = runDir;
        } else {
          const f = P.friction * dt;
          this.vx = Math.abs(this.vx) <= f ? 0 : this.vx - Math.sign(this.vx) * f;
        }
        if (this.vx > P.speed) this.vx = P.speed;
        if (this.vx < -P.speed) this.vx = -P.speed;

        // weapons: select (1..N, Q/E, wheel) + fire
        this.cooldown = Math.max(0, this.cooldown - dt);
        for (let k = 0; k < Weapons.count(); k++) {
          if (Input.justPressed(String(k + 1))) this.switchWeapon(k);
        }
        if (Input.justPressed('q')) this.cycleWeapon(-1);
        if (Input.justPressed('e')) this.cycleWeapon(1);
        if (Input.wheel) this.cycleWeapon(Input.wheel > 0 ? 1 : -1);
        if ((Input.justPressed('x', 'f') || Input.down('x', 'f')) && this.cooldown <= 0) {
          this.fire();
        }

        // coyote time + jump buffering
        this.coyote = this.grounded ? P.coyoteTime : this.coyote - dt;
        this.jumpBuffer = Input.justPressed(' ', 'ArrowUp', 'w')
          ? P.jumpBuffer : this.jumpBuffer - dt;

        if (this.grounded) this.jumpsLeft = P.maxJumps - 1;

        if (this.jumpBuffer > 0) {
          if (this.coyote > 0) {
            this.vy = -P.jumpVel;
            this.coyote = 0;
            this.jumpBuffer = 0;
            Sound.play('jump');
            Particles.puff(this.x + this.w / 2, this.y + this.h);
          } else if (this.jumpsLeft > 0) {
            this.jumpsLeft--;
            this.vy = -P.jumpVel * P.airJump;
            this.jumpBuffer = 0;
            Sound.play('jump2');
            Particles.puff(this.x + this.w / 2, this.y + this.h, 'rgba(143,240,246,0.7)');
            Particles.ring(this.x + this.w / 2, this.y + this.h, 2, 13, 0.24, '#4fd6e0', 1.4);
          }
        }

        // variable jump height + subtle apex hang-time
        const jumpHeld = Input.down(' ', 'ArrowUp', 'w');
        if (!jumpHeld && this.vy < -P.jumpCut) this.vy = -P.jumpCut;
        const gravScale = (!this.grounded && jumpHeld && Math.abs(this.vy) < F.apexVy)
          ? F.apexGravScale : 1;

        this.vy = Math.min(this.vy + P.gravity * gravScale * dt, P.maxFall);

        // ceiling corner correction preserves upward jump momentum
        cornerCorrect(this, world.solids, dt);

        const wasGrounded = this.grounded;
        const vyBefore = this.vy;
        Physics.moveAndCollide(this, world.solids, dt);
        this.animT += dt;
        updateScarf(this, dt);

        // landing juice
        if (!wasGrounded && this.grounded && vyBefore > 180) {
          this.landT = 0.14;
          Particles.puff(this.x + this.w / 2, this.y + this.h);
          Sound.play('land');
        }
      },

      switchWeapon(i) {
        const n = Weapons.count();
        const next = ((i % n) + n) % n;
        if (next === this.weapon) return;
        this.weapon = next;
        this.cooldown = Math.max(this.cooldown, 0.08);
        this.swapPop = 0.14;
        Sound.play('swap');
      },

      cycleWeapon(dir) {
        this.switchWeapon(this.weapon + dir);
      },

      fire() {
        const def = Weapons.get(this.weapon);
        Sound.play(Weapons.order[this.weapon]);
        this.cooldown = def.fireRate;
        if (def.melee) {
          this.slashAnimT = 0.16;
          Bullets.slash(def, this.x + this.w / 2, this.y + this.h / 2, this.facing);
          return;
        }
        this.recoilT = 0.10;
        const mx = this.facing > 0 ? this.x + this.w + 3 : this.x - 3;
        const my = this.y + 7.5;
        Bullets.fire(def, mx, my, this.facing);
        Bullets.flash(mx, my, def.color);
        this.vx -= this.facing * def.kick;
      },

      hurt(dmgBase, fromDir) {
        if (this.dead || this.invincibleT > 0) return;
        const mult = CONFIG.DIFFICULTY[Settings.data.difficulty]?.damage ?? 1;
        this.hp -= dmgBase * mult;
        this.invincibleT = 1.2;
        this.hitFlash = 0.12;
        this.vx = (fromDir || 1) * 45;
        this.vy = -40;
        Sound.play('hurt');
        Camera.shake(2.6, 0.22);
        Fx.hit();
        Fx.hitstop(0.045);
        if (this.hp <= 0) this.die();
      },

      die() {
        if (this.dead) return;
        this.dead = true;
        this.deaths++;
        Bullets.clear();
        Sound.play('playerDie');
        Fx.flash(0.3);
      },

      respawn() {
        const cp = this.checkpoint ?? { x: this.spawnX, y: this.spawnY };
        this.x = cp.x;
        this.y = cp.y;
        this.prevX = cp.x;
        this.prevY = cp.y;
        this.vx = 0;
        this.vy = 0;
        this.hp = this.maxHp;
        this.hpTrail = this.maxHp;
        this.invincibleT = 2.0;
        this.dead = false;
        this.scarf = makeScarf(cp.x + this.w / 2, cp.y + 6);
      },

      drawScarf(ctx) {
        const s = this.scarf;
        if (!s || s.length < 2) return;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        // dark outline
        ctx.strokeStyle = 'rgba(20, 10, 18, 0.72)';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(s[0].x, s[0].y);
        for (let i = 1; i < s.length; i++) ctx.lineTo(s[i].x, s[i].y);
        ctx.stroke();
        // crimson flowing silk
        ctx.strokeStyle = CONFIG.COLORS.danger;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(s[0].x, s[0].y);
        for (let i = 1; i < s.length; i++) ctx.lineTo(s[i].x, s[i].y);
        ctx.stroke();
        // bright upper highlight near collar
        ctx.strokeStyle = '#ff98a4';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(s[0].x, s[0].y - 0.5);
        ctx.lineTo(s[2].x, s[2].y - 0.5);
        ctx.stroke();
        ctx.restore();
      },

      drawHeldWeapon(ctx, wKey, wdef) {
        const anc = (typeof Assets !== 'undefined' && Assets.WEAPON_ANCHORS[wKey]) || {
          w: 10, h: 5, gripX: 0.25, gripY: 0.5, handX: 10, handY: 7.8, melee: false,
        };
        const img = typeof Assets !== 'undefined' ? Assets.get('weapon_' + wKey) : null;
        const recoilX = this.recoilT > 0 ? -(this.recoilT / 0.10) * 2.2 : 0;
        const popScale = this.swapPop > 0 ? 1 + (this.swapPop / 0.14) * 0.22 : 1;
        let rot = 0;
        if (anc.melee) {
          if (this.slashAnimT > 0) {
            const p = 1 - this.slashAnimT / 0.16;
            rot = -1.2 + p * 2.3;
          } else {
            rot = -0.35;
          }
        } else if (this.recoilT > 0) {
          rot = -(this.recoilT / 0.10) * 0.18;
        }

        ctx.save();
        ctx.translate(anc.handX + recoilX, anc.handY);
        ctx.rotate(rot);
        ctx.scale(popScale, popScale);
        if (img) {
          ctx.drawImage(img, -anc.w * anc.gripX, -anc.h * anc.gripY, anc.w, anc.h);
        } else {
          ctx.fillStyle = wdef.color;
          if (wdef.melee) ctx.fillRect(0, -1, 10, 2);
          else ctx.fillRect(-1, -1, 6, 2.5);
        }
        ctx.restore();
      },

      draw(ctx, alpha = 1, solids = null) {
        const x = this.prevX + (this.x - this.prevX) * alpha;
        const y = this.prevY + (this.y - this.prevY) * alpha;

        // Grounded contact shadow projected onto nearest solid below
        if (solids) {
          const sy = shadowY(x + this.w / 2, y + this.h, solids);
          if (sy !== null && sy - (y + this.h) < 56) {
            const dist = Math.max(0, sy - (y + this.h));
            const sScale = Math.max(0.35, 1 - dist / 56);
            ctx.save();
            ctx.fillStyle = 'rgba(0,0,0,' + (0.34 * sScale).toFixed(3) + ')';
            ctx.beginPath();
            ctx.ellipse(x + this.w / 2, sy + 0.6, 6.8 * sScale, 1.8 * sScale, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }

        // Dynamic physics scarf trails behind the character
        const invAlpha = this.invincibleT > 0
          ? (0.58 + 0.36 * Math.sin(this.animT * 28))
          : 1;
        ctx.save();
        ctx.globalAlpha = invAlpha;
        this.drawScarf(ctx);

        const moving = this.grounded && Math.abs(this.vx) > 6;
        const speedFrac = Math.min(1, Math.abs(this.vx) / CONFIG.PLAYER.speed);
        const bob = moving ? Math.abs(Math.sin(this.animT * 14)) * -1.4 * speedFrac : Math.sin(this.animT * 3) * 0.35;
        const tilt = moving ? (0.09 * speedFrac) : (!this.grounded ? (this.vy < 0 ? -0.08 : 0.08) : 0);

        let sx = 1, sy = 1;
        if (this.landT > 0) {
          const lp = this.landT / 0.14;
          sx = 1 + lp * 0.22;
          sy = 1 - lp * 0.20;
        } else if (!this.grounded && this.vy < -80) {
          sx = 0.91;
          sy = 1.09;
        } else if (!this.grounded && this.vy > 110) {
          sx = 0.94;
          sy = 1.06;
        }

        const wKey = Weapons.order[this.weapon];
        const wdef = Weapons.get(this.weapon);
        const hd = typeof Assets !== 'undefined' ? Assets.get('player') : null;
        const hdFlash = (this.hitFlash > 0 && typeof Assets !== 'undefined') ? Assets.flash('player') : null;

        ctx.translate(x + this.w / 2, y + this.h);
        if (this.facing < 0) ctx.scale(-1, 1);
        ctx.scale(sx, sy);
        ctx.rotate(tilt);
        ctx.translate(-this.w / 2, -this.h + bob);

        if (hd) {
          // Aspect-accurate draw (111x160 = 0.694) anchored cleanly at feet
          const drawH = 19.6;
          const drawW = drawH * (111 / 160);
          ctx.drawImage(hdFlash || hd, (this.w - drawW) / 2, this.h - drawH, drawW, drawH);
          this.drawHeldWeapon(ctx, wKey, wdef);
        } else {
          let frame;
          if (!this.grounded) frame = FRAMES.jump;
          else if (Math.abs(this.vx) > 5) {
            frame = Math.floor(this.animT * 10) % 2 === 0 ? FRAMES.run1 : FRAMES.run2;
          } else frame = FRAMES.idle;
          for (let r = 0; r < frame.length; r++) {
            const row = frame[r];
            for (let c = 0; c < row.length; c++) {
              const ch = row[c];
              if (ch === '.') continue;
              ctx.fillStyle = this.hitFlash > 0 ? '#ffffff' : PAL[ch];
              ctx.fillRect(c, r, 1, 1);
            }
          }
          ctx.fillStyle = wdef.color;
          if (wdef.melee) ctx.fillRect(11, 1, 3, 8);
          else ctx.fillRect(11, 7, 4, 2);
        }
        ctx.restore();
      },
    };
  }

  return { create };
})();
window.Player = Player;
