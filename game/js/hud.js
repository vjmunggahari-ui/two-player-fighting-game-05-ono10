// game/js/hud.js — EMBER FIST v5: health bars, meter, timer, round pips.
// One job: draw everything that is interface, never world. Mirrored health
// bars with white damage ghosts, kit tags, a ROUND label under the timer,
// best-of-3 round pips (new in v5 — the pips are how the screenshots show
// the match format), meter bars with an Ember glow, and the announcements
// (ROUND n, FIGHT!, K.O.!, TIME UP, the winner's name). The K.O.! banner is
// the only reliable KO signal for playtests: it sits in zone
// 560,170,160,90 and its red channel reads above 40 while it shows.

function drawHealthBar(ctx, x, y, w, hp, ghost, mirror, colour) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x - 2, y - 2, w + 4, 18);
  // White ghost: the damage taken this round, draining slowly behind the red.
  ctx.fillStyle = '#ffffff';
  const gw = (ghost / 100) * w;
  if (mirror) ctx.fillRect(x + w - gw, y, gw, 14);
  else ctx.fillRect(x, y, gw, 14);
  // The live bar.
  ctx.fillStyle = colour;
  const bw = (hp / 100) * w;
  if (mirror) ctx.fillRect(x + w - bw, y, bw, 14);
  else ctx.fillRect(x, y, bw, 14);
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 2;
  ctx.strokeRect(x - 2, y - 2, w + 4, 18);
}

function drawMeter(ctx, x, y, w, meter, ember, mirror, colour) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x - 2, y - 2, w + 4, 12);
  ctx.fillStyle = ember > 0 ? '#ff7a1a' : colour;
  const mw = (meter / 100) * w;
  if (mirror) ctx.fillRect(x + w - mw, y, mw, 8);
  else ctx.fillRect(x, y, mw, 8);
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 1;
  ctx.strokeRect(x - 2, y - 2, w + 4, 12);
  if (ember > 0) {
    ctx.fillStyle = '#ffb020';
    ctx.font = 'bold 13px Arial';
    ctx.textAlign = mirror ? 'right' : 'left';
    ctx.fillText('EMBER!', mirror ? x + w : x, y + 26);
    ctx.textAlign = 'left';
  }
}

function drawPips(ctx, cx, y, won, total) {
  for (let i = 0; i < total; i++) {
    ctx.beginPath();
    ctx.arc(cx + (i - (total - 1) / 2) * 18, y, 6, 0, Math.PI * 2);
    ctx.fillStyle = i < won ? '#ffd76a' : 'rgba(255,255,255,0.25)';
    ctx.fill();
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

/** Draw the full HUD for a match. `ghosts` holds the slow-draining damage ghosts per side. */
export function drawHud(ctx, m, ghosts, mode) {
  const a = m.a, b = m.b;
  // Health bars (P1 left, P2 right, mirrored).
  drawHealthBar(ctx, 40, 22, 480, a.hp, ghosts.A, false, a.kit.colour);
  drawHealthBar(ctx, 760, 22, 480, b.hp, ghosts.B, true, b.kit.colour);
  // Names + kit tags + one-line move specs under each name. A dark shadow
  // keeps the white text readable over the bright moon on the rooftop.
  ctx.font = 'bold 17px Arial';
  ctx.fillStyle = '#fff';
  ctx.shadowColor = 'rgba(0,0,0,0.9)';
  ctx.shadowBlur = 6;
  ctx.fillText(`${a.kit.name}  ·  ${a.kit.tag}`, 40, 64);
  ctx.textAlign = 'right';
  ctx.fillText(`${b.kit.name}  ·  ${b.kit.tag}`, 1240, 64);
  ctx.textAlign = 'left';
  ctx.font = '12px Arial';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText(moveSpec(a), 40, 82);
  ctx.textAlign = 'right';
  ctx.fillText(moveSpec(b), 1240, 82);
  ctx.textAlign = 'left';
  ctx.shadowBlur = 0;
  // Round pips (best-of-3) under each health bar.
  drawPips(ctx, 280, 100, a.roundsWon, m.bestOf);
  drawPips(ctx, 1000, 100, b.roundsWon, m.bestOf);
  // Meter bars.
  drawMeter(ctx, 40, 108, 300, a.meter, a.ember, false, a.kit.colour);
  drawMeter(ctx, 940, 108, 300, b.meter, b.ember, true, b.kit.colour);
  // Timer + ROUND label.
  ctx.font = 'bold 34px Arial';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.fillText(String(Math.max(0, Math.ceil(m.timer / 60))), 640, 56);
  ctx.font = 'bold 13px Arial';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText(`ROUND ${m.round}  ·  FIRST TO ${m.bestOf}`, 640, 76);
  ctx.font = '11px Arial';
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillText(mode === 'training' ? 'TRAINING — H: hitboxes' : '1: 1P CPU   2: 2P   0: demo   M: mute', 640, 96);
  ctx.textAlign = 'left';
}

function moveSpec(f) {
  const k = f.kit;
  if (k.id === 'ROKU') return 'Jab 9 · Grab 10 (unblockable) · Charge (armour) · Sweep KD';
  if (k.id === 'SENKA') return 'Jab 6f · Sweep 12f/9dmg · Fireball 15 (full screen) · Launcher';
  return 'Jab 8 · Sweep 80 · Fireball 9 (450px) · Launcher';
}

/** Big centre announcements. The K.O.! banner is the playtest KO signal. */
export function drawAnnouncement(ctx, m) {
  ctx.textAlign = 'center';
  if (m.phase === 'intro') {
    ctx.font = 'bold 44px Arial';
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#000'; ctx.lineWidth = 6;
    ctx.strokeText(`ROUND ${m.round}`, 640, 200);
    ctx.fillText(`ROUND ${m.round}`, 640, 200);
    if (m.phaseT > 30) {
      ctx.font = 'bold 56px Arial';
      ctx.fillStyle = '#ffd76a';
      ctx.strokeText('FIGHT!', 640, 270);
      ctx.fillText('FIGHT!', 640, 270);
    }
  } else if (m.phase === 'ko' || m.phase === 'roundEnd') {
    ctx.font = 'bold 72px Arial';
    ctx.fillStyle = '#ff2e56';
    ctx.strokeStyle = '#000'; ctx.lineWidth = 8;
    ctx.strokeText('K.O.!', 640, 240);
    ctx.fillText('K.O.!', 640, 240);
  } else if (m.phase === 'matchEnd') {
    const w = m.winner === 'A' ? m.a : m.b;
    ctx.font = 'bold 52px Arial';
    ctx.fillStyle = '#ffd76a';
    ctx.strokeStyle = '#000'; ctx.lineWidth = 7;
    ctx.strokeText(`${w.kit.name} WINS`, 640, 220);
    ctx.fillText(`${w.kit.name} WINS`, 640, 220);
    ctx.font = '20px Arial';
    ctx.fillStyle = '#fff';
    ctx.fillText('Enter: rematch    Esc: title', 640, 260);
  }
  ctx.textAlign = 'left';
}
