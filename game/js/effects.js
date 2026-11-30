// game/js/effects.js — EMBER FIST v5: particles, damage numbers, screen shake.
// One job: the juice. The engine reports events (hit, block, clash, ko,
// ember, wallbounce); this file turns them into sparks, flames, trails,
// damage numbers and shake, and steps them every frame. Nothing here touches
// the match state — it only reads events and draws.

export function createEffects() {
  return {
    particles: [],
    numbers: [],
    shake: 0,
    flash: 0,
  };
}

function burst(fx, x, y, colour, n, speed, life, size, gravity = 0.12) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.4 + Math.random() * 0.8);
    fx.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.5,
      life: life * (0.6 + Math.random() * 0.7), maxLife: life,
      size: size * (0.6 + Math.random() * 0.8), colour, gravity,
    });
  }
}

/** Feed engine events in; spawn the matching juice. */
export function pushEvents(fx, events) {
  for (const e of events) {
    if (e.type === 'hit') {
      burst(fx, e.x, 300, '#ffe08a', 10, 4, 26, 4);
      burst(fx, e.x, 300, '#ff5a2e', 6, 3, 20, 3);
      fx.numbers.push({ x: e.x, y: 250, text: String(e.dmg), life: 40, colour: '#fff' });
      fx.shake = Math.max(fx.shake, 5);
    } else if (e.type === 'block') {
      burst(fx, e.x, 300, '#9fd8ff', 6, 2.5, 16, 3);
    } else if (e.type === 'clash') {
      burst(fx, e.x, 305, '#b78cff', 14, 5, 30, 4);
      fx.flash = Math.max(fx.flash, 6);
    } else if (e.type === 'ko') {
      burst(fx, e.x, 300, '#ffd76a', 26, 6, 50, 5);
      burst(fx, e.x, 300, '#ff2e56', 16, 4, 40, 4);
      fx.shake = 12;
      fx.flash = 10;
    } else if (e.type === 'ember') {
      burst(fx, e.x, 280, '#ff7a1a', 18, 3.5, 44, 4, -0.05); // flames rise
      fx.flash = Math.max(fx.flash, 8);
    } else if (e.type === 'wallbounce') {
      burst(fx, e.x, 320, '#9fd8ff', 8, 3, 20, 3);
    } else if (e.type === 'armour' || e.type === 'armour-hit') {
      burst(fx, e.x, 300, '#c8c8c8', 5, 2, 14, 3);
    } else if (e.type === 'fireball') {
      burst(fx, e.x, 305, '#ffffff', 3, 1.5, 10, 2);
    }
  }
}

/** Step particles, numbers, shake and flash one frame. */
export function stepEffects(fx) {
  for (const p of fx.particles) {
    p.x += p.vx;
    p.y += p.vy;
    p.vy += p.gravity;
    p.life--;
  }
  fx.particles = fx.particles.filter((p) => p.life > 0);
  for (const n of fx.numbers) {
    n.y -= 1.2;
    n.life--;
  }
  fx.numbers = fx.numbers.filter((n) => n.life > 0);
  if (fx.shake > 0) fx.shake *= 0.86;
  if (fx.flash > 0) fx.flash--;
}

/** Draw everything. Call after the fighters, before the HUD. */
export function drawEffects(ctx, fx) {
  if (fx.flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${fx.flash * 0.03})`;
    ctx.fillRect(0, 0, 1280, 480);
  }
  for (const p of fx.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.colour;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  for (const n of fx.numbers) {
    ctx.globalAlpha = Math.min(1, n.life / 20);
    ctx.font = 'bold 22px Arial';
    ctx.fillStyle = n.colour;
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 3;
    ctx.strokeText(n.text, n.x, n.y);
    ctx.fillText(n.text, n.x, n.y);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

/** Where the camera sits this frame (shake offset). */
export function shakeOffset(fx) {
  const s = fx.shake;
  if (s < 0.5) return { x: 0, y: 0 };
  return { x: (Math.random() - 0.5) * s, y: (Math.random() - 0.5) * s };
}
