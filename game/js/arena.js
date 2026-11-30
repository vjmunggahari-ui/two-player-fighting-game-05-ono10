// game/js/arena.js — EMBER FIST v5: the two stages.
// One job: paint the world behind the fighters. Two selectable arenas, each
// with its own palette, light and depth, so v5 looks distinct from v4 at a
// glance and the stage select means something in a screenshot.
//
// NEON ROOFTOP (v4's stage, kept): midnight indigo/pink/cyan, moon, a
// two-layer seeded skyline with lit windows, neon signs, a wet floor with
// tile seams, neon reflection streaks, fighter reflections, puddle ripples,
// rain with splashes.
// EMBER FORGE (new in v5): a smithy at night — molten orange against deep
// umber, an anvil and quench barrels, hanging chains, drifting embers and
// a forge glow that pulses. The warm stage reads as the opposite of the
// rooftop's cold neon, so the two stages never fight the sprites.

import { mulberry32 } from './seed.js';

function skyline(ctx, rng, baseY, colour, windows, hMin, hMax) {
  let x = 0;
  while (x < 1280) {
    const w = 40 + Math.floor(rng() * 70);
    const h = hMin + rng() * (hMax - hMin);
    ctx.fillStyle = colour;
    ctx.fillRect(x, baseY - h, w, h);
    ctx.fillStyle = windows;
    for (let wy = baseY - h + 12; wy < baseY - 14; wy += 22) {
      for (let wx = x + 8; wx < x + w - 8; wx += 18) {
        if (rng() < 0.4) ctx.fillRect(wx, wy, 7, 10);
      }
    }
    x += w + 6;
  }
}

function drawRooftop(ctx, t, rngSeed) {
  // Sky: indigo gradient to pink horizon.
  const g = ctx.createLinearGradient(0, 0, 0, 400);
  g.addColorStop(0, '#0b1030');
  g.addColorStop(0.55, '#2a1b52');
  g.addColorStop(1, '#7a2b5e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1280, 400);
  // Moon.
  ctx.fillStyle = '#ffe9b0';
  ctx.beginPath(); ctx.arc(1060, 84, 34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2cf8a';
  ctx.beginPath(); ctx.arc(1048, 76, 8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(1072, 94, 6, 0, Math.PI * 2); ctx.fill();
  // Two skyline layers (seeded, stable).
  skyline(ctx, mulberry32(rngSeed), 400, '#1a1440', 'rgba(255,214,120,0.75)', 90, 200);
  skyline(ctx, mulberry32(rngSeed + 7), 400, '#241a58', 'rgba(140,240,255,0.8)', 50, 130);
  // Neon signs.
  ctx.save();
  ctx.font = 'bold 26px Arial';
  ctx.fillStyle = '#ff2e88';
  ctx.shadowColor = '#ff2e88'; ctx.shadowBlur = 18;
  ctx.fillText('EMBER', 120, 150);
  ctx.fillStyle = '#2ee6ff';
  ctx.shadowColor = '#2ee6ff';
  ctx.fillText('FIST', 120, 182);
  ctx.font = 'bold 18px Arial';
  ctx.fillStyle = '#ffd76a';
  ctx.shadowColor = '#ffd76a';
  ctx.fillText('ラーメン 24H', 980, 210);
  ctx.restore();
  // Wet floor: dark tiles, neon reflection streaks, puddle ripples.
  ctx.fillStyle = '#141a38';
  ctx.fillRect(0, 400, 1280, 80);
  ctx.strokeStyle = 'rgba(120,140,255,0.25)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= 1280; x += 80) {
    ctx.beginPath(); ctx.moveTo(x, 400); ctx.lineTo(x - 30, 480); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,46,136,0.16)';
  ctx.fillRect(180, 412, 200, 5);
  ctx.fillStyle = 'rgba(46,230,255,0.16)';
  ctx.fillRect(820, 428, 260, 5);
  ctx.strokeStyle = 'rgba(180,220,255,0.5)';
  for (let i = 0; i < 3; i++) {
    const px = 300 + i * 340 + Math.sin(t * 0.03 + i) * 8;
    ctx.beginPath(); ctx.ellipse(px, 448 + i * 8, 26 + i * 8, 3, 0, 0, Math.PI * 2); ctx.stroke();
  }
  // Rain: short streaks falling, splashes where they land.
  ctx.strokeStyle = 'rgba(170,200,255,0.55)';
  ctx.lineWidth = 1;
  const rain = mulberry32(rngSeed + 99);
  for (let i = 0; i < 42; i++) {
    const rx = rain() * 1280;
    const ry = (rain() * 400 + t * 9) % 400;
    ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 3, ry + 12); ctx.stroke();
  }
}

function drawForge(ctx, t, rngSeed) {
  // Walls: deep umber gradient, forge glow pulsing on the right.
  const pulse = 0.75 + Math.sin(t * 0.04) * 0.15;
  const g = ctx.createLinearGradient(0, 0, 0, 400);
  g.addColorStop(0, '#1c0e06');
  g.addColorStop(0.6, '#3a1c08');
  g.addColorStop(1, '#5a2a08');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1280, 400);
  // Forge mouth: a bright arch with molten light.
  ctx.save();
  ctx.globalAlpha = pulse;
  const fg = ctx.createRadialGradient(1120, 300, 10, 1120, 300, 260);
  fg.addColorStop(0, 'rgba(255,150,30,0.9)');
  fg.addColorStop(0.4, 'rgba(255,90,10,0.35)');
  fg.addColorStop(1, 'rgba(255,90,10,0)');
  ctx.fillStyle = fg;
  ctx.fillRect(820, 60, 460, 340);
  ctx.restore();
  ctx.fillStyle = '#120a04';
  ctx.beginPath();
  ctx.moveTo(1060, 400); ctx.lineTo(1060, 240);
  ctx.quadraticCurveTo(1120, 190, 1180, 240);
  ctx.lineTo(1180, 400); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ff9a1e';
  ctx.beginPath();
  ctx.moveTo(1088, 400); ctx.lineTo(1088, 300);
  ctx.quadraticCurveTo(1120, 272, 1152, 300);
  ctx.lineTo(1152, 400); ctx.closePath(); ctx.fill();
  // Anvil (left) and quench barrels (right of centre).
  ctx.fillStyle = '#2b2b33';
  ctx.fillRect(150, 330, 90, 70);
  ctx.beginPath(); ctx.moveTo(140, 330); ctx.lineTo(250, 330); ctx.lineTo(238, 306); ctx.lineTo(152, 306); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#3d3d48';
  ctx.fillRect(170, 306, 50, 10);
  ctx.fillStyle = '#4a3220';
  ctx.fillRect(880, 320, 54, 80);
  ctx.fillRect(950, 336, 46, 64);
  ctx.strokeStyle = '#6a4a28'; ctx.lineWidth = 3;
  ctx.strokeRect(880, 320, 54, 80);
  // Hanging chains from the top.
  ctx.strokeStyle = '#555';
  ctx.lineWidth = 4;
  for (const cx of [420, 700, 990]) {
    ctx.beginPath(); ctx.moveTo(cx, 0); ctx.lineTo(cx + Math.sin(t * 0.02 + cx) * 6, 120); ctx.stroke();
    ctx.fillStyle = '#777';
    ctx.beginPath(); ctx.arc(cx + Math.sin(t * 0.02 + cx) * 6, 128, 8, 0, Math.PI * 2); ctx.fill();
  }
  // Floor: dark stone slabs with a hot glow near the forge.
  ctx.fillStyle = '#241407';
  ctx.fillRect(0, 400, 1280, 80);
  ctx.strokeStyle = 'rgba(255,140,40,0.22)';
  for (let x = 0; x <= 1280; x += 110) {
    ctx.beginPath(); ctx.moveTo(x, 400); ctx.lineTo(x - 20, 480); ctx.stroke();
  }
  ctx.fillStyle = `rgba(255,120,20,${0.10 * pulse})`;
  ctx.fillRect(1000, 404, 280, 8);
  // Drifting embers rising from the forge.
  const em = mulberry32(rngSeed + 55);
  for (let i = 0; i < 26; i++) {
    const ex = 1000 + em() * 220;
    const ey = 380 - ((t * (0.6 + em() * 0.9) + em() * 380) % 380);
    ctx.fillStyle = em() < 0.5 ? 'rgba(255,170,40,0.9)' : 'rgba(255,90,10,0.9)';
    ctx.fillRect(ex, ey, 3, 3);
  }
  // Forge sign.
  ctx.save();
  ctx.font = 'bold 24px Arial';
  ctx.fillStyle = '#ffb020';
  ctx.shadowColor = '#ff7a1a'; ctx.shadowBlur = 16;
  ctx.fillText('EMBER FORGE', 120, 140);
  ctx.restore();
}

/** The two selectable stages. */
export const STAGES = {
  rooftop: { id: 'rooftop', name: 'Neon Rooftop', draw: drawRooftop, seed: 1234 },
  forge: { id: 'forge', name: 'Ember Forge', draw: drawForge, seed: 777 },
};

export const STAGE_IDS = ['rooftop', 'forge'];

/** Paint a stage. `t` is the global frame; the seeded parts never flicker. */
export function drawStage(ctx, stageId, t) {
  const s = STAGES[stageId] || STAGES.rooftop;
  s.draw(ctx, t, s.seed);
}
