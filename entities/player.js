/* =============================================================
 * entities/player.js — player physics, kinesthetic feel,
 * 3-hit Sword Combo + lunge, per-weapon attack choreography,
 * 360° double-jump spin, turn-flip squash, stride dust puffs,
 * ghost afterimages, dynamic physics scarf, unarmed HD Nano
 * Banana sprite + active weapon overlay.
 * ============================================================= */
const Player = (() => {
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
    const breeze = -p.facing * (12 + Math.min(30, Math.abs(p.vx) * 0.24));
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
      if (s.y + s.h > p.y + 1.5) continue;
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
      recoilKind: 'pistol',
      aimUp: false,
      lastAimUp: false,
      slashAnimT: 0,
      slashAnimDur: 0.16,
      swapPop: 0,
      hitFlash: 0,
      comboStep: 0,     // 0 idle, 1 SLASH, 2 CROSS, 3 FINISHER
      comboT: 0,        // window left to chain next sword hit
      lungeT: 0,        // brief speed-cap lift during sword lunge
      dashT: 0,         // active dodge-dash timer
      dashCd: 0,        // cooldown until next dash
      dashDir: 1,       // locked dash direction
      airDashReady: true,
      springT: 0,       // spring launch grace (prevents jump-cut clamp)
      spinT: 0,         // double-jump 360° flip remaining
      turnT: 0,         // snappy facing-flip squash timer
      stepT: 0,         // running footstep dust timer
      runTimer: 0,      // frame cadence accumulator
      runPhase: 0,      // index into ['run1','run2','run3','run2']
      ghostT: 0,
      ghosts: [],
      maxHp, hp: maxHp, hpTrail: maxHp,
      invincibleT: 0,
      deaths: 0,
      dead: false,
      landT: 0,
      turnDustT: 0,
      spawnX: x, spawnY: y,
      checkpoint: null,
      scarf: makeScarf(x + P.w / 2, y + 6),

      animState() {
        if (this.hitFlash > 0) return 'hurt';
        if (this.slashAnimT > 0 || this.lungeT > 0 || this.recoilT > 0.08) return 'attack';
        if (!this.grounded) return this.vy < 0 ? 'jump' : 'fall';
        if (Math.abs(this.vx) > 8) {
          const seq = ['run1', 'run2', 'run3', 'run2'];
          return seq[this.runPhase % seq.length];
        }
        return 'idle';
      },

      pushGhost(color = '#4fd6e0') {
        if (this.ghosts.length >= 6) this.ghosts.shift();
        const st = this.animState();
        const frameKey = st === 'idle' ? 'player' : 'player_' + st;
        this.ghosts.push({ x: this.x, y: this.y, facing: this.facing, frameKey, life: 0.18, life0: 0.18, color });
      },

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
        this.turnT = Math.max(0, this.turnT - dt);
        this.spinT = Math.max(0, this.spinT - dt);
        this.lungeT = Math.max(0, this.lungeT - dt);
        this.dashCd = Math.max(0, this.dashCd - dt);
        this.springT = Math.max(0, this.springT - dt);
        this.stepT = Math.max(0, this.stepT - dt);
        this.ghostT = Math.max(0, this.ghostT - dt);
        this.aimUp = Input.up();
        if (this.grounded) this.airDashReady = true;

        if (this.comboT > 0) {
          this.comboT -= dt;
          if (this.comboT <= 0) this.comboStep = 0;
        }

        for (let i = this.ghosts.length - 1; i >= 0; i--) {
          this.ghosts[i].life -= dt;
          if (this.ghosts[i].life <= 0) this.ghosts.splice(i, 1);
        }

        if (this.hpTrail > this.hp) {
          this.hpTrail = Math.max(this.hp, this.hpTrail - dt * 2.8);
        } else {
          this.hpTrail = this.hp;
        }

        const runDir = (Input.right() ? 1 : 0) - (Input.left() ? 1 : 0);

        // Dash / Dodge Roll (Shift or C) with brief dodge i-frames & zero gravity
        if (Input.justPressed('Shift', 'c') && this.dashCd <= 0 && this.dashT <= 0 && (this.grounded || this.airDashReady)) {
          this.dashDir = runDir !== 0 ? runDir : this.facing;
          this.facing = this.dashDir;
          this.dashT = P.dashDur;
          this.dashCd = P.dashCd;
          this.invincibleT = Math.max(this.invincibleT, P.dashDur + 0.03);
          this.vx = this.dashDir * P.dashSpeed;
          this.vy = 0;
          if (!this.grounded) this.airDashReady = false;
          this.pushGhost('#8ff0f6');
          Particles.ring(this.x + this.w / 2, this.y + this.h / 2, 3, 18, 0.22, '#8ff0f6', 1.6);
          Particles.puff(this.x + this.w / 2, this.y + this.h, 'rgba(143,240,246,0.75)');
          Camera.shake(1.1, 0.10);
          Sound.play('dash');
        }

        if (this.dashT > 0) {
          this.dashT = Math.max(0, this.dashT - dt);
          this.vx = this.dashDir * P.dashSpeed;
          this.vy = 0;
          if (this.ghostT <= 0) {
            this.ghostT = 0.028;
            this.pushGhost('#8ff0f6');
          }
          Physics.moveAndCollide(this, world.solids, dt);
          this.animT += dt;
          updateScarf(this, dt);
          if (this.dashT === 0) {
            this.vx = this.dashDir * P.speed * 0.72;
          }
          return;
        }

        const gMod = (typeof Hazards !== 'undefined' && Hazards.groundMod)
          ? Hazards.groundMod(this)
          : { frictionScale: 1, accelScale: 1, pushVx: 0 };
        if (runDir !== 0) {
          if (runDir !== this.facing) {
            this.turnT = 0.085;
            this.facing = runDir;
          }
          const reversing = this.grounded && Math.sign(this.vx) !== 0 && Math.sign(this.vx) !== runDir;
          const baseAccel = this.grounded ? P.accel * gMod.accelScale : (P.airAccel ?? P.accel * 0.85);
          this.vx += runDir * baseAccel * (reversing ? F.turnAccelMult : 1) * dt;
          if (reversing && Math.abs(this.vx) > 45 && this.turnDustT <= 0) {
            Particles.puff(this.x + this.w / 2, this.y + this.h);
            this.turnDustT = 0.14;
          }
        } else {
          const f = P.friction * gMod.frictionScale * dt;
          this.vx = Math.abs(this.vx) <= f ? 0 : this.vx - Math.sign(this.vx) * f;
        }
        const maxVx = this.lungeT > 0 ? Math.max(P.speed, 165) : P.speed;
        if (this.vx > maxVx) this.vx = maxVx;
        if (this.vx < -maxVx) this.vx = -maxVx;
        if (gMod.pushVx) this.x = Math.max(0, Math.min(this.x + gMod.pushVx * dt, (world.w || 9999) - this.w));

        // Frame-synced run cycle (run1 -> run2 -> run3 -> run2) + contact dust
        if (this.grounded && Math.abs(this.vx) > 8) {
          const prevPhase = this.runPhase;
          const rate = 6.5 + (Math.abs(this.vx) / P.speed) * 5.0;
          this.runTimer += dt * rate;
          this.runPhase = Math.floor(this.runTimer) % 4;
          if (this.runPhase !== prevPhase && this.runPhase === 0 && Math.abs(this.vx) > 50) {
            Particles.smoke(this.x + this.w / 2 - this.facing * 3, this.y + this.h - 0.5,
              -this.facing * 12, -8, 0.22, 'rgba(195,205,225,0.65)', 1.8, 10);
          }
        } else {
          this.runTimer = 0;
          this.runPhase = 0;
        }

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

        // coyote time + jump buffering (W/ArrowUp dedicated to aim-up unless upToJump is ON)
        const upJump = Boolean(Settings.data.upToJump);
        const wantJump = upJump ? Input.justPressed(' ', 'ArrowUp', 'w') : Input.justPressed(' ');
        this.coyote = this.grounded ? P.coyoteTime : this.coyote - dt;
        this.jumpBuffer = wantJump ? P.jumpBuffer : this.jumpBuffer - dt;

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
            this.spinT = 0.28; // crisp 360° air-jump flip
            this.pushGhost('#4fd6e0');
            Sound.play('jump2');
            Particles.puff(this.x + this.w / 2, this.y + this.h, 'rgba(143,240,246,0.7)');
            Particles.ring(this.x + this.w / 2, this.y + this.h, 2, 13, 0.24, '#4fd6e0', 1.4);
          }
        }

        // variable jump height + apex hang-time (never cut spring-pad launches)
        const jumpHeld = upJump ? Input.down(' ', 'ArrowUp', 'w') : Input.down(' ');
        if (!jumpHeld && this.springT <= 0 && this.vy < -P.jumpCut) this.vy = -P.jumpCut;
        const gravScale = (!this.grounded && jumpHeld && Math.abs(this.vy) < F.apexVy)
          ? F.apexGravScale : 1;
        this.vy = Math.min(this.vy + P.gravity * gravScale * dt, P.maxFall);

        // Ghost afterimage trails during air-jump spin, fast fall, or sword lunge
        if ((this.spinT > 0 || this.lungeT > 0 || this.vy > 215) && this.ghostT <= 0) {
          this.ghostT = 0.045;
          this.pushGhost(this.comboStep === 3 ? '#ffd23f' : '#4fd6e0');
        }

        cornerCorrect(this, world.solids, dt);

        const wasGrounded = this.grounded;
        const vyBefore = this.vy;
        Physics.moveAndCollide(this, world.solids, dt);
        this.animT += dt;
        updateScarf(this, dt);

        if (!wasGrounded && this.grounded && vyBefore > 180) {
          this.landT = 0.14;
          this.spinT = 0;
          Particles.puff(this.x + this.w / 2, this.y + this.h);
          Sound.play('land');
        }
      },

      switchWeapon(i) {
        const n = Weapons.count();
        const next = ((i % n) + n) % n;
        if (next === this.weapon) return;
        this.weapon = next;
        // Cap residual heavy-weapon cooldown so swapping to sword/pistol feels snappy
        this.cooldown = Math.max(Math.min(this.cooldown, 0.12), 0.08);
        this.swapPop = 0.14;
        if (!Weapons.get(next).melee) {
          this.comboStep = 0;
          this.comboT = 0;
        }
        Sound.play('swap');
      },

      cycleWeapon(dir) {
        this.switchWeapon(this.weapon + dir);
      },

      fire() {
        const wKey = Weapons.order[this.weapon];
        const def = Weapons.get(this.weapon);
        const up = Input.up();
        this.aimUp = up;
        this.lastAimUp = up;

        if (def.melee) {
          const combo = def.combo || [{ dmg: def.dmg, reach: def.reach, fireRate: def.fireRate, ttl: 0.14, lunge: 50, color: def.color }];
          const nextStep = this.comboT > 0 ? ((this.comboStep % combo.length) + 1) : 1;
          Sound.play(wKey, { combo: nextStep });
          const stepDef = combo[nextStep - 1];
          this.comboStep = nextStep;
          this.comboT = nextStep === combo.length ? 0.35 : (def.comboWindow ?? 0.62);
          this.cooldown = stepDef.fireRate;
          this.slashAnimDur = stepDef.ttl;
          this.slashAnimT = stepDef.ttl;
          if (!up) {
            this.lungeT = nextStep === combo.length ? 0.16 : 0.09;
            this.vx = this.facing * Math.max(Math.abs(this.vx) * 0.5, stepDef.lunge);
          }
          if (nextStep === combo.length) {
            this.pushGhost('#ffd23f');
            Particles.ring(this.x + this.w / 2, up ? this.y - 6 : this.y + this.h / 2, 4, 24, 0.25, '#ffd23f', 1.8);
          }
          Bullets.slash(def, this.x + this.w / 2, this.y + this.h / 2, this.facing, nextStep, stepDef, up);
          return;
        }

        this.cooldown = def.fireRate;
        Sound.play(wKey);
        this.recoilKind = wKey;
        this.recoilT = wKey === 'shotgun' ? 0.18 : (wKey === 'grenade' ? 0.20 : (wKey === 'laser' ? 0.16 : 0.10));
        const mx = up ? this.x + this.w / 2 - def.h / 2 : (this.facing > 0 ? this.x + this.w + 3 : this.x - 3);
        const my = up ? this.y - 3 : this.y + 7.5;
        Bullets.fire(def, mx, my, this.facing, up);
        Bullets.flash(mx, my, def.color);
        if (!up) this.vx -= this.facing * def.kick;

        // Per-weapon firing juice
        if (wKey === 'pistol') {
          Particles.casing(this.x + this.w / 2, this.y + 6, this.facing, '#ffd23f');
        } else if (wKey === 'shotgun') {
          Particles.casing(this.x + this.w / 2, this.y + 6, this.facing, '#ff5d6c');
          Particles.smoke(mx, my, up ? 0 : this.facing * 26, up ? -26 : -12, 0.34, 'rgba(235,230,220,0.72)', 3.8, -10);
          Particles.ring(mx, my, 2, 12, 0.18, '#ff9f45', 1.3);
        } else if (wKey === 'laser') {
          Particles.ring(mx, my, 2, 14, 0.20, '#4fd6e0', 1.4);
          Particles.spark(mx, my, '#8ff0f6');
        } else if (wKey === 'seeker') {
          Particles.smoke(up ? this.x + this.w / 2 : this.x + this.w / 2 - this.facing * 5,
            up ? this.y + 10 : my, up ? 0 : -this.facing * 35, up ? 28 : -6,
            0.35, 'rgba(200,190,230,0.68)', 3.2, -8);
        }
      },

      hurt(dmgBase, fromDir) {
        if (this.dead || this.invincibleT > 0) return;
        const mult = CONFIG.DIFFICULTY[Settings.data.difficulty]?.damage ?? 1;
        this.hp -= dmgBase * mult;
        this.invincibleT = 1.2;
        this.hitFlash = 0.12;
        this.vx = (fromDir || 1) * 45;
        this.vy = -40;
        if (typeof window !== 'undefined' && window.ScreenGame && ScreenGame.onPlayerHurt) {
          ScreenGame.onPlayerHurt();
        }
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
        this.comboStep = 0;
        this.comboT = 0;
        this.spinT = 0;
        this.lungeT = 0;
        this.dashT = 0;
        this.dashCd = 0;
        this.airDashReady = true;
        this.ghosts.length = 0;
        this.scarf = makeScarf(cp.x + this.w / 2, cp.y + 6);
      },

      drawScarf(ctx) {
        const s = this.scarf;
        if (!s || s.length < 2) return;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(20, 10, 18, 0.72)';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(s[0].x, s[0].y);
        for (let i = 1; i < s.length; i++) ctx.lineTo(s[i].x, s[i].y);
        ctx.stroke();
        ctx.strokeStyle = CONFIG.COLORS.danger;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(s[0].x, s[0].y);
        for (let i = 1; i < s.length; i++) ctx.lineTo(s[i].x, s[i].y);
        ctx.stroke();
        ctx.strokeStyle = '#ff98a4';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(s[0].x, s[0].y - 0.5);
        ctx.lineTo(s[2].x, s[2].y - 0.5);
        ctx.stroke();
        ctx.restore();
      },

      drawHeldWeapon(ctx, wKey, wdef, handAnchor = null) {
        const anc = (typeof Assets !== 'undefined' && Assets.WEAPON_ANCHORS[wKey]) || {
          w: 10, h: 5, gripX: 0.25, gripY: 0.5, handX: 10, handY: 7.8, melee: false,
        };
        const hx = handAnchor ? handAnchor.hx : anc.handX;
        const hy = handAnchor ? handAnchor.hy : anc.handY;
        const img = typeof Assets !== 'undefined' ? Assets.get('weapon_' + wKey) : null;
        let recoilX = 0, recoilY = 0, rot = 0;
        const popScale = this.swapPop > 0 ? 1 + (this.swapPop / 0.14) * 0.22 : 1;

        if (anc.melee) {
          if (this.slashAnimT > 0) {
            const p = 1 - this.slashAnimT / Math.max(0.05, this.slashAnimDur);
            if (this.comboStep === 2) rot = 1.25 - p * 2.5;
            else if (this.comboStep === 3) rot = -1.7 + p * 3.4;
            else rot = -1.25 + p * 2.35;
          } else {
            rot = this.comboStep === 1 ? 0.65 : (this.comboStep === 2 ? -0.9 : -0.35);
          }
        } else if (this.recoilT > 0) {
          if (this.recoilKind === 'grenade') {
            const p = this.recoilT / 0.20;
            recoilX = -p * 2.5;
            recoilY = -Math.sin(p * Math.PI) * 5.2;
            rot = -p * 1.1;
          } else if (this.recoilKind === 'shotgun') {
            const p = this.recoilT / 0.18;
            recoilX = -p * 3.4;
            rot = -p * 0.34;
          } else if (this.recoilKind === 'laser') {
            const p = this.recoilT / 0.16;
            recoilX = -p * 2.4;
            rot = -p * 0.12;
          } else {
            const p = this.recoilT / 0.10;
            recoilX = -p * 2.0;
            rot = -p * 0.24;
          }
        }

        ctx.save();
        const aimingUp = this.aimUp || ((this.recoilT > 0 || this.slashAnimT > 0) && this.lastAimUp);
        if (aimingUp) {
          ctx.translate(this.w / 2 + 1.5, 4.2 - recoilX * 0.65);
          ctx.rotate(-Math.PI / 2 + rot * 0.65);
        } else {
          ctx.translate(hx + recoilX, hy + recoilY);
          ctx.rotate(rot);
        }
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
        const state = this.animState();
        const frameKey = state === 'idle' ? 'player' : 'player_' + state;
        const isAlignedCanvas = frameKey !== 'player';
        const frameImg = typeof Assets !== 'undefined' ? (Assets.get(frameKey) || Assets.get('player')) : null;
        const actualKey = (typeof Assets !== 'undefined' && Assets.get(frameKey)) ? frameKey : 'player';
        const hdFlash = (this.hitFlash > 0 && typeof Assets !== 'undefined') ? Assets.flash(actualKey) : null;
        const handAnchor = (typeof Assets !== 'undefined' && Assets.PLAYER_HANDS) ? Assets.PLAYER_HANDS[actualKey] : null;

        // Ghost afterimages behind player (exact pose frame!)
        if (frameImg && this.ghosts.length > 0) {
          for (const g of this.ghosts) {
            const gt = Math.max(0, g.life / g.life0);
            const gi = (typeof Assets !== 'undefined' && Assets.get(g.frameKey)) || frameImg;
            const aligned = gi && g.frameKey !== 'player' && Assets.get(g.frameKey);
            const dw = aligned ? 24.4 : 13.6;
            const dh = aligned ? 22.9 : 19.6;
            const dy = aligned ? 1.0 : 0;
            ctx.save();
            ctx.globalAlpha = gt * 0.28;
            ctx.globalCompositeOperation = 'lighter';
            Render.sprite(gi, g.x + this.w / 2, g.y + this.h + dy, dw, dh, {
              flipX: g.facing < 0, anchorX: 0.5, anchorY: 1,
            });
            ctx.restore();
          }
        }

        // Grounded contact shadow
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

        const invAlpha = this.invincibleT > 0 ? (0.58 + 0.36 * Math.sin(this.animT * 28)) : 1;
        ctx.save();
        ctx.globalAlpha = invAlpha;
        this.drawScarf(ctx);

        // With dedicated Nano Banana pose frames, keep subtle micro-motion only (no cartoonish over-tilt!)
        const useFrames = Boolean(isAlignedCanvas && Assets.get(frameKey));
        const moving = this.grounded && Math.abs(this.vx) > 6;
        const bob = useFrames
          ? (state === 'idle' ? Math.sin(this.animT * 3) * 0.3 : 0)
          : (moving ? Math.abs(Math.sin(this.animT * 14)) * -1.4 : Math.sin(this.animT * 3) * 0.35);
        let tilt = useFrames ? 0 : (moving ? 0.08 : (!this.grounded ? (this.vy < 0 ? -0.08 : 0.08) : 0));
        if (this.recoilT > 0 && this.recoilKind === 'shotgun') tilt -= 0.09;
        else if (this.recoilT > 0 && this.recoilKind === 'laser') tilt -= 0.05;

        let sx = 1, sy = 1;
        if (this.landT > 0) {
          const lp = this.landT / 0.14;
          sx = 1 + lp * 0.22;
          sy = 1 - lp * 0.18;
        } else if (!useFrames && !this.grounded && this.vy < -80) {
          sx = 0.90; sy = 1.10;
        }
        if (this.turnT > 0) {
          sx *= 0.66 + (1 - this.turnT / 0.085) * 0.34;
        }

        const spinAngle = this.spinT > 0 ? (1 - this.spinT / 0.28) * Math.PI * 2 : 0;
        const wKey = Weapons.order[this.weapon];
        const wdef = Weapons.get(this.weapon);

        ctx.translate(x + this.w / 2, y + this.h / 2);
        if (spinAngle !== 0) ctx.rotate(spinAngle * this.facing);
        ctx.translate(0, this.h / 2);
        if (this.facing < 0) ctx.scale(-1, 1);
        ctx.scale(sx, sy);
        ctx.rotate(tilt);
        ctx.translate(-this.w / 2, -this.h + bob);

        if (frameImg) {
          if (actualKey === 'player') {
            const drawH = 19.6;
            const drawW = drawH * (111 / 160);
            ctx.drawImage(hdFlash || frameImg, (this.w - drawW) / 2, this.h - drawH, drawW, drawH);
          } else {
            // Aligned 192x180 canvas with BASELINE_Y=172 -> feet lock subpixel-flush to y+h
            const drawW = 24.4;
            const drawH = 22.9;
            ctx.drawImage(hdFlash || frameImg, (this.w - drawW) / 2, this.h - drawH + 1.0, drawW, drawH);
          }
          this.drawHeldWeapon(ctx, wKey, wdef, handAnchor);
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

        // Compact diegetic sword combo pips above head while chain window is active
        if (this.comboStep > 0 && this.comboT > 0 && Weapons.get(this.weapon).melee) {
          for (let i = 0; i < 3; i++) {
            const px = x + this.w / 2 - 5 + i * 5;
            const py = y - 6;
            Render.circle(px, py, 1.5, {
              fill: i < this.comboStep ? (this.comboStep === 3 ? '#ffd23f' : '#8ff0f6') : 'rgba(130,152,200,0.3)',
            });
          }
        }
      },
    };
  }

  return { create };
})();
window.Player = Player;
