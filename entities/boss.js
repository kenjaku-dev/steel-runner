/* =============================================================
 * entities/boss.js — thin modular Boss Engine & Registry.
 * Reads boss definitions from BOSS_DEFS (bosses/guardian.js,
 * bosses/wraith.js, ...), manages lifecycle, synchronous phase
 * shifts inside hurt(), defeat explosion cascade, fair contact
 * rules, and retry resets.
 * ============================================================= */
const Boss = (() => {
  function getDef(kind = 1) {
    const list = typeof BOSS_DEFS !== 'undefined' ? BOSS_DEFS : [];
    return list.find((d) => d.kind === kind) ?? list[0] ?? null;
  }

  function announcePhase(b) {
    const label = b.phase === 3 ? 'OVERDRIVE' : 'PHASE 2';
    const col = b.phase === 3 ? CONFIG.COLORS.danger : CONFIG.COLORS.warning;
    if (typeof Fx !== 'undefined') {
      Fx.toast(b.name + ' — ' + label, b.phase === 3 ? 'MAXIMUM THREAT' : 'ATTACK PATTERN SHIFT', col, 1.5);
      Fx.hitstop(0.065);
      Fx.flash(0.22);
    }
    Camera.shake(3.8, 0.35);
    Camera.punchZoom(0.036);
    Particles.ring(b.x + b.w / 2, b.y + b.h / 2, 8, 56, 0.45, col, 2.5);
    Particles.burst(b.x + b.w / 2, b.y + b.h / 2, 16, col, { speed: 120 });
    Sound.play('phaseShift');
  }

  function create(spawn, kind = 1) {
    const def = getDef(kind);
    const b = {
      type: 'boss',
      id: -1,
      kind: def ? def.kind : kind,
      def,
      x: spawn.x, y: spawn.y,
      prevX: spawn.x, prevY: spawn.y,
      w: def ? def.w : 48,
      h: def ? def.h : 44,
      vx: 0, vy: 0,
      hp: def ? def.hp : 45,
      maxHp: def ? def.hp : 45,
      hpTrail: def ? def.hp : 45,
      dmg: def ? def.dmg : 2,
      phase: 1,
      lastPhase: 1,
      state: def ? def.initialState : 'walk',
      stateT: 0,
      dir: -1,
      t: 0,
      hitFlash: 0,
      dyingT: 0,
      dyingBurstT: 0,
      tacticalLabel: '',
      hoverBase: def ? def.hoverBase : 118,
      name: def ? def.name : 'BOSS',
      short: def ? def.short : 'BOSS',
      notches: def ? [...def.notches] : [],
      victoryLine: def ? def.victoryLine : 'THE GATE IS OPEN',
      spawnX: spawn.x,
      spawnY: spawn.y,
      lastDeaths: 0,

      hurt(dmg) {
        if (this.hp <= 0) return;
        this.hp = Math.max(0, this.hp - dmg);
        this.hitFlash = 0.12;
        Sound.play('bossHit');

        if (this.hp <= 0) {
          this.dyingT = 0.65;
          this.dyingBurstT = 0.08;
          this.tacticalLabel = '';
          Particles.burst(this.x + this.w / 2, this.y + this.h / 2, 28,
            CONFIG.COLORS.primary,
            { colors: [CONFIG.COLORS.primary, CONFIG.COLORS.danger, '#ffffff'], speed: 155, life: 0.85 });
          Particles.ring(this.x + this.w / 2, this.y + this.h / 2, 6, 76, 0.52, '#ffd23f', 3.0);
          Sound.play('bossDie');
          Camera.shake(5.2, 0.55);
          Camera.punchZoom(0.048);
          Fx.flash(0.45);
          Fx.hitstop(0.075);
          Fx.toast(this.short + ' DEFEATED', 'EXIT PORTAL UNLOCKED', CONFIG.COLORS.success, 2.0);
          return;
        }

        const nextPhase = this.def ? this.def.phaseFor(this.hp) : 1;
        if (nextPhase !== this.phase) {
          this.phase = nextPhase;
          this.lastPhase = nextPhase;
          if (typeof Sound !== 'undefined' && Sound.setIntensity) Sound.setIntensity(nextPhase);
          if (this.def && this.def.onPhaseShift) this.def.onPhaseShift(this);
          announcePhase(this);
        }
      },
    };
    if (def && def.init) def.init(b);
    return b;
  }

  function resetBoss(b) {
    b.hp = b.maxHp;
    b.hpTrail = b.maxHp;
    b.phase = 1;
    b.lastPhase = 1;
    if (typeof Sound !== 'undefined' && Sound.setIntensity) Sound.setIntensity(1);
    b.state = b.def ? b.def.initialState : 'walk';
    b.stateT = 0;
    b.dyingT = 0;
    b.tacticalLabel = '';
    b.x = b.spawnX;
    b.y = b.spawnY;
    b.prevX = b.spawnX;
    b.prevY = b.spawnY;
    if (b.def && b.def.init) b.def.init(b);
  }

  function update(dt, world) {
    const b = world.boss;
    if (!b) return;

    // Cinematic secondary explosion cascade briefly after defeat
    if (b.hp <= 0) {
      if (b.dyingT > 0) {
        b.dyingT -= dt;
        b.dyingBurstT -= dt;
        if (b.dyingBurstT <= 0) {
          b.dyingBurstT = 0.12;
          const ex = b.x + Math.random() * b.w;
          const ey = b.y + Math.random() * b.h;
          Particles.burst(ex, ey, 8, '#ffd23f', {
            colors: ['#ffd23f', '#ff9f45', '#ff5d6c', '#ffffff'], speed: 110, life: 0.45,
          });
          Particles.ring(ex, ey, 3, 28, 0.26, '#ffd23f', 1.8);
        }
      }
      return;
    }

    const p = world.player;
    b.prevX = b.x;
    b.prevY = b.y;
    b.t += dt;
    b.hitFlash = Math.max(0, b.hitFlash - dt);

    if (b.hpTrail > b.hp) b.hpTrail = Math.max(b.hp, b.hpTrail - dt * 18);
    else b.hpTrail = b.hp;

    // Player died -> full fair reset
    if (p.deaths !== b.lastDeaths) {
      b.lastDeaths = p.deaths;
      resetBoss(b);
    }

    if (b.def && b.def.update) {
      b.def.update(dt, world, b);
    }
    b.tacticalLabel = (b.def && b.def.tacticalLabel) ? b.def.tacticalLabel(b) : '';

    // Fair contact rule: during 'recover' (stun/overheat punish window),
    // bosses do not deal cheap passive contact damage so melee combos shine!
    if (b.state !== 'recover' && Physics.overlap(b, p)) {
      const pushDir = (p.x + p.w / 2) < (b.x + b.w / 2) ? -1 : 1;
      p.hurt(b.dmg, pushDir);
    }
  }

  function draw(ctx, b, alpha = 1) {
    if (!b || b.hp <= 0) return;
    const x = b.prevX + (b.x - b.prevX) * alpha;
    const y = b.prevY + (b.y - b.prevY) * alpha;
    if (b.def && b.def.draw) b.def.draw(ctx, b, x, y);
  }

  return { create, update, draw, getDef };
})();
window.Boss = Boss;
