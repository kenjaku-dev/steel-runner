/* =============================================================
 * systems/hazards.js — modular interactive biome mechanics:
 *   crumble   (L2 desert)  — crumbling sandstone platforms
 *   mover     (L3 mine)    — moving rail platforms carrying player
 *   conveyor  (L4 factory) — directional industrial belts
 *   laserGate (L4 factory) — timed telegraphed laser beams
 *   spring    (L6 jungle)  — bioluminescent spore bounce pads
 *   ice       (L7 ice)     — low-friction glacier floor zones
 *   icicle    (L7 ice)     — proximity-triggered falling icicles
 *   updraft   (L8 sky)     — rising wind lift columns
 *   geyser    (L9 volcano) — timed molten magma eruptions
 * ============================================================= */
const Hazards = (() => {
  let items = [];

  function init(defs) {
    items = (defs ?? []).map((d, idx) => ({
      id: idx + 1,
      type: d.type,
      x: d.x, y: d.y,
      x0: d.x, y0: d.y,
      prevX: d.x, prevY: d.y,
      w: d.w ?? (d.type === 'laserGate' ? 6 : (d.type === 'icicle' ? 8 : (d.type === 'spring' ? 22 : 48))),
      h: d.h ?? (d.type === 'spring' ? 8 : (d.type === 'icicle' ? 16 : 10)),
      dx: d.dx ?? 0,
      dy: d.dy ?? 0,
      speed: d.speed ?? 1.6,
      push: d.push ?? 46,
      phase: d.phase ?? 0,
      t: d.phase ?? 0,
      vx: 0, vy: 0,
      state: d.type === 'crumble' ? 'solid' : 'idle',
      stateT: 0,
      bounceT: 0,
      warnPinged: false,
    }));
  }

  function clear() {
    items = [];
  }

  function standingOn(p, r) {
    if (!p || !p.grounded) return false;
    return (p.x + p.w > r.x + 1 && p.x < r.x + r.w - 1 &&
      Math.abs((p.y + p.h) - r.y) <= 3.5);
  }

  function activeSolids() {
    const out = [];
    for (const h of items) {
      if (h.type === 'crumble' && h.state !== 'gone') out.push(h);
      else if (h.type === 'mover' || h.type === 'conveyor') out.push(h);
    }
    return out;
  }

  function groundMod(p) {
    let frictionScale = 1;
    let accelScale = 1;
    let pushVx = 0;
    if (!p || !p.grounded) return { frictionScale, accelScale, pushVx };
    for (const h of items) {
      if (h.type === 'conveyor' && standingOn(p, h)) {
        pushVx += h.push;
      } else if (h.type === 'ice' && standingOn(p, h)) {
        frictionScale = Math.min(frictionScale, 0.18);
        accelScale = Math.min(accelScale, 0.48);
      }
    }
    return { frictionScale, accelScale, pushVx };
  }

  function update(dt, world) {
    const p = world ? world.player : null;
    for (const h of items) {
      h.prevX = h.x;
      h.prevY = h.y;
      h.t += dt;
      h.bounceT = Math.max(0, h.bounceT - dt);

      if (h.type === 'crumble') {
        if (h.state === 'solid') {
          if (standingOn(p, h)) {
            h.state = 'shake';
            h.stateT = 0.48;
            Sound.play('crumble');
          }
        } else if (h.state === 'shake') {
          h.stateT -= dt;
          if (Math.random() < 0.35) {
            Particles.smoke(h.x + Math.random() * h.w, h.y + h.h, (Math.random() - 0.5) * 16, 18, 0.3, '#c8a55a', 2.4, 80);
          }
          if (h.stateT <= 0) {
            h.state = 'gone';
            h.stateT = 3.2;
            Particles.burst(h.x + h.w / 2, h.y + h.h / 2, 10, '#c8a55a', { speed: 70, life: 0.4 });
          }
        } else if (h.state === 'gone') {
          h.stateT -= dt;
          if (h.stateT <= 0) h.state = 'solid';
        }
      } else if (h.type === 'mover') {
        const nx = h.x0 + Math.sin(h.t * h.speed) * h.dx;
        const ny = h.y0 + Math.sin(h.t * h.speed) * h.dy;
        const stepX = nx - h.x;
        const stepY = ny - h.y;
        const wasOn = standingOn(p, h);
        h.x = nx;
        h.y = ny;
        h.vx = dt > 0 ? stepX / dt : 0;
        h.vy = dt > 0 ? stepY / dt : 0;
        if (wasOn && p && !p.dead) {
          p.x = Math.max(0, Math.min(p.x + stepX, (world.w || 9999) - p.w));
          p.y += stepY;
        }
      } else if (h.type === 'spring') {
        if (p && !p.dead && Physics.overlap(p, h) && p.vy >= -40) {
          p.vy = -345;
          p.springT = 0.55; // full apex grace so variable jump-cut never clips spring launches!
          p.grounded = false;
          p.jumpsLeft = Math.max(p.jumpsLeft ?? 0, 1);
          p.airDashReady = true;
          h.bounceT = 0.28;
          Particles.ring(h.x + h.w / 2, h.y + 2, 3, 22, 0.28, '#5ce085', 1.8);
          Particles.burst(h.x + h.w / 2, h.y + 2, 8, '#ffd23f', { speed: 85, life: 0.32 });
          Sound.play('spring');
        }
      } else if (h.type === 'updraft') {
        if (p && !p.dead && Physics.overlap(p, h)) {
          p.vy = Math.max(-160, p.vy - 920 * dt);
          p.grounded = false;
        }
      } else if (h.type === 'laserGate') {
        // Cycle: 0..1.65 off -> 1.65..2.20 warn -> 2.20..3.25 on (total 3.25s)
        const cyc = h.t % 3.25;
        const prev = h.state;
        h.state = cyc < 1.65 ? 'off' : (cyc < 2.20 ? 'warn' : 'on');
        if (h.state === 'warn' && prev !== 'warn') Sound.play('tell');
        if (h.state === 'on' && p && !p.dead && Physics.overlap(p, { x: h.x - 1, y: h.y, w: h.w + 2, h: h.h })) {
          p.hurt(1, (p.x + p.w / 2) < h.x + h.w / 2 ? -1 : 1);
        }
      } else if (h.type === 'geyser') {
        // Cycle: 0..1.85 idle -> 1.85..2.50 warn -> 2.50..3.60 erupt (total 3.60s)
        const cyc = h.t % 3.60;
        const prev = h.state;
        h.state = cyc < 1.85 ? 'idle' : (cyc < 2.50 ? 'warn' : 'erupt');
        if (h.state === 'warn' && prev !== 'warn') Sound.play('tell');
        if (h.state === 'warn' && Math.random() < 0.3) {
          Particles.glow(h.x + Math.random() * h.w, h.y + h.h - 2, (Math.random() - 0.5) * 18, -32, 0.25, '#ff9f45', 1.8, 0);
        }
        if (h.state === 'erupt' && p && !p.dead && Physics.overlap(p, h)) {
          p.hurt(1, (p.x + p.w / 2) < h.x + h.w / 2 ? -1 : 1);
        }
      } else if (h.type === 'icicle') {
        if (h.state === 'idle') {
          if (p && !p.dead && Math.abs((p.x + p.w / 2) - (h.x + h.w / 2)) < 44 && p.y > h.y) {
            h.state = 'shake';
            h.stateT = 0.36;
            Sound.play('tell');
          }
        } else if (h.state === 'shake') {
          h.stateT -= dt;
          if (h.stateT <= 0) {
            h.state = 'fall';
            h.vy = 25;
          }
        } else if (h.state === 'fall') {
          h.vy = Math.min(340, h.vy + 460 * dt);
          h.y += h.vy * dt;
          let hit = false;
          if (p && !p.dead && Physics.overlap(p, h)) {
            p.hurt(1, (p.x + p.w / 2) < h.x + h.w / 2 ? -1 : 1);
            hit = true;
          }
          if (!hit && world && world.solids) {
            for (const s of world.solids) {
              if (s.wall) continue;
              if (Physics.overlap(h, s)) { hit = true; break; }
            }
          }
          if (hit || h.y > (world.h || 270) + 12) {
            Particles.burst(h.x + h.w / 2, h.y + h.h, 8, '#9be2f8', { speed: 75, life: 0.32 });
            h.state = 'respawn';
            h.stateT = 4.2;
          }
        } else if (h.state === 'respawn') {
          h.stateT -= dt;
          if (h.stateT <= 0) {
            h.y = h.y0;
            h.vy = 0;
            h.state = 'idle';
          }
        }
      }
    }
  }

  function draw(ctx, alpha = 1) {
    if (!ctx || items.length === 0) return;
    const tNow = performance.now() / 1000;
    const camX = (typeof Camera !== 'undefined' ? Camera.x : 0) - 48;
    const camMax = camX + Render.w + 96;

    for (const h of items) {
      const x = h.prevX + (h.x - h.prevX) * alpha;
      const y = h.prevY + (h.y - h.prevY) * alpha;
      if (x + h.w < camX && h.x0 + h.dx + h.w < camX) continue;
      if (x > camMax && h.x0 - h.dx > camMax) continue;

      if (h.type === 'crumble') {
        if (h.state === 'gone') {
          // Subtle ghost outline showing where it will reform
          Render.roundBox(x, y, h.w, h.h, 2.5, {
            border: 'rgba(216,174,88,0.25)', borderW: 0.8,
          });
          continue;
        }
        const jx = h.state === 'shake' ? Math.sin(tNow * 65) * 1.6 : 0;
        Render.roundBox(x + jx, y, h.w, h.h, 2.5, {
          fill: '#6e5226', border: '#d8ae58', borderW: 1.0,
        });
        ctx.fillStyle = '#c89b44';
        ctx.fillRect(x + jx + 2, y + 1, h.w - 4, 2.2);
        // Crack lines
        ctx.strokeStyle = 'rgba(20,12,4,0.75)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(x + jx + h.w * 0.35, y + 1);
        ctx.lineTo(x + jx + h.w * 0.42, y + h.h - 2);
        ctx.moveTo(x + jx + h.w * 0.68, y + 2);
        ctx.lineTo(x + jx + h.w * 0.62, y + h.h - 1);
        ctx.stroke();
      } else if (h.type === 'mover') {
        // Dashed steel rail track behind moving deck
        ctx.save();
        ctx.strokeStyle = 'rgba(143,240,246,0.28)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(h.x0 - h.dx + h.w / 2, h.y0 - h.dy + h.h / 2);
        ctx.lineTo(h.x0 + h.dx + h.w / 2, h.y0 + h.dy + h.h / 2);
        ctx.stroke();
        ctx.restore();

        Render.roundBox(x, y, h.w, h.h, 3, {
          fill: '#2b2546', border: '#8ff0f6', borderW: 1.1,
        });
        ctx.fillStyle = '#4fd6e0';
        ctx.fillRect(x + 4, y + 1.5, h.w - 8, 2.0);
      } else if (h.type === 'conveyor') {
        Render.roundBox(x, y, h.w, h.h, 2.5, {
          fill: '#232530', border: '#ff9f45', borderW: 1.0,
        });
        const dir = Math.sign(h.push) || 1;
        const off = ((tNow * Math.abs(h.push) * 0.65) % 10) * dir;
        ctx.save();
        ctx.beginPath();
        ctx.rect(x + 2, y + 1, h.w - 4, h.h - 2);
        ctx.clip();
        ctx.strokeStyle = '#ffd23f';
        ctx.lineWidth = 1.1;
        for (let cx = x - 10 + off; cx < x + h.w + 10; cx += 10) {
          ctx.beginPath();
          ctx.moveTo(cx - dir * 2.5, y + 2.5);
          ctx.lineTo(cx + dir * 2.0, y + h.h / 2);
          ctx.lineTo(cx - dir * 2.5, y + h.h - 2.5);
          ctx.stroke();
        }
        ctx.restore();
      } else if (h.type === 'laserGate') {
        const cx = x + h.w / 2;
        // Top & bottom metal emitters
        Render.roundBox(cx - 5, y - 3, 10, 5, 1.5, { fill: '#2a2c38', border: '#ff5d6c', borderW: 0.8 });
        Render.roundBox(cx - 5, y + h.h - 2, 10, 5, 1.5, { fill: '#2a2c38', border: '#ff5d6c', borderW: 0.8 });
        if (h.state === 'warn') {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = 'rgba(255,93,108,' + (0.4 + 0.45 * Math.abs(Math.sin(tNow * 24))).toFixed(2) + ')';
          ctx.lineWidth = 1.1;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(cx, y + 2); ctx.lineTo(cx, y + h.h - 2);
          ctx.stroke();
          ctx.restore();
        } else if (h.state === 'on') {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = 'rgba(255,93,108,0.45)';
          ctx.lineWidth = 7.5;
          ctx.beginPath();
          ctx.moveTo(cx, y + 2); ctx.lineTo(cx, y + h.h - 2);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.moveTo(cx, y + 2); ctx.lineTo(cx, y + h.h - 2);
          ctx.stroke();
          ctx.restore();
        }
      } else if (h.type === 'spring') {
        const stretch = h.bounceT > 0 ? Math.sin((h.bounceT / 0.28) * Math.PI) * 5.5 : 0;
        const topY = y - stretch;
        // Coiled stem
        ctx.strokeStyle = '#ffd23f';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x + 5, y + h.h);
        ctx.lineTo(x + h.w - 5, topY + 3.5);
        ctx.moveTo(x + h.w - 5, y + h.h);
        ctx.lineTo(x + 5, topY + 3.5);
        ctx.stroke();
        // Glowing spore cap
        Render.roundBox(x, topY, h.w, 4.5, 2.5, {
          fill: '#236e3b', border: '#5ce085', borderW: 1.1, glow: '#5ce085', blur: 6,
        });
      } else if (h.type === 'ice') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(155,226,248,0.28)';
        ctx.fillRect(x, y - 0.5, h.w, 3.0);
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.fillRect(x + 2, y - 0.5, h.w - 4, 1.0);
        ctx.restore();
      } else if (h.type === 'icicle') {
        if (h.state === 'respawn') continue;
        const jx = h.state === 'shake' ? Math.sin(tNow * 70) * 1.4 : 0;
        ctx.save();
        ctx.fillStyle = '#9be2f8';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(x + jx, y);
        ctx.lineTo(x + jx + h.w, y);
        ctx.lineTo(x + jx + h.w / 2, y + h.h);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (h.type === 'updraft') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createLinearGradient(0, y + h.h, 0, y);
        g.addColorStop(0, 'rgba(143,240,246,0.16)');
        g.addColorStop(1, 'rgba(255,255,255,0.03)');
        ctx.fillStyle = g;
        ctx.fillRect(x, y, h.w, h.h);
        ctx.strokeStyle = 'rgba(200,248,255,0.45)';
        ctx.lineWidth = 1.0;
        for (let k = 0; k < 4; k++) {
          const ly = y + h.h - ((tNow * 85 + k * (h.h / 4)) % h.h);
          const lx = x + 6 + (k * 9) % Math.max(8, h.w - 12);
          ctx.beginPath();
          ctx.moveTo(lx, ly);
          ctx.lineTo(lx, Math.max(y, ly - 14));
          ctx.stroke();
        }
        ctx.restore();
      } else if (h.type === 'geyser') {
        // Volcanic vent nozzle at bottom
        Render.roundBox(x - 2, y + h.h - 4, h.w + 4, 5, 2, { fill: '#3a1610', border: '#ff7b3a', borderW: 0.9 });
        if (h.state === 'warn') {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = 'rgba(255,159,69,' + (0.3 + 0.4 * Math.abs(Math.sin(tNow * 20))).toFixed(2) + ')';
          ctx.beginPath();
          ctx.ellipse(x + h.w / 2, y + h.h - 4, h.w * 0.55, 4.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (h.state === 'erupt') {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const g = ctx.createLinearGradient(0, y + h.h, 0, y);
          g.addColorStop(0, '#ffd23f');
          g.addColorStop(0.5, '#ff7b3a');
          g.addColorStop(1, 'rgba(255,70,50,0.65)');
          ctx.fillStyle = g;
          ctx.fillRect(x + 2, y, h.w - 4, h.h - 2);
          ctx.fillStyle = '#fff5c0';
          ctx.fillRect(x + h.w * 0.35, y + 4, h.w * 0.3, h.h - 6);
          ctx.restore();
        }
      }
    }
  }

  return {
    init, clear, update, draw, activeSolids, groundMod,
    list: () => items,
  };
})();
window.Hazards = Hazards;
