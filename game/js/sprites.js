// game/js/sprites.js — EMBER FIST v5: the fighters, drawn as vectors.
// One job: turn a fighter's state into shapes on a canvas. Three silhouettes
// that read at a glance: KAIRO slim and crimson with a headband tail,
// SENKA tall in a teal robe with long hair, ROKU wide and amber with a
// heavy belt and bracers. Poses: idle, walk (4-frame), jump, hit, block,
// knockdown, launched, KO, win, and the attack poses (jab, sweep, launcher,
// fireball cast, grab reach, charge lean). Ember adds a flame aura.

function limb(ctx, x1, y1, x2, y2, w, colour) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function drawKairo(ctx, f, t) {
  const c = f.kit.colour, d = f.kit.dark;
  const bob = f.state === 'walk' ? Math.sin(t * 0.35) * 3 : Math.sin(t * 0.06) * 1.5;
  const x = f.x, y = f.y + bob * 0.3;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(f.facing, 1);
  // legs: gi pants, wide stance
  const step = f.state === 'walk' ? Math.sin(t * 0.35) * 14 : 0;
  limb(ctx, -6, -78, -16 - step, 0, 11, d);
  limb(ctx, 6, -78, 16 + step, 0, 11, d);
  // torso: crimson gi, belt
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.moveTo(-16, -128); ctx.lineTo(16, -128); ctx.lineTo(12, -76); ctx.lineTo(-12, -76);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = f.kit.accent;
  ctx.fillRect(-14, -88, 28, 7);
  // head + headband (tail flutters)
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath(); ctx.arc(2, -142, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = c;
  ctx.fillRect(-11, -154, 26, 6);
  const flutter = Math.sin(t * 0.25) * 6;
  ctx.strokeStyle = c; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-11, -151); ctx.quadraticCurveTo(-26, -148 + flutter, -34, -138 + flutter); ctx.stroke();
  // arms depend on pose
  poseArms(ctx, f, t, c, d);
  ctx.restore();
}

function drawSenka(ctx, f, t) {
  const c = f.kit.colour, d = f.kit.dark;
  const x = f.x, y = f.y;
  const sway = Math.sin(t * 0.05) * 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(f.facing, 1);
  // robe: long, flowing, wider at the hem
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.moveTo(-13, -132); ctx.lineTo(13, -132); ctx.lineTo(20 + sway, -2); ctx.lineTo(-20 + sway, -2);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = d;
  ctx.fillRect(-14, -92, 28, 5);
  // sash
  ctx.fillStyle = f.kit.accent;
  ctx.fillRect(-14, -104, 28, 4);
  // head + long hair
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath(); ctx.arc(2, -146, 12, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1d2b4a';
  ctx.beginPath(); ctx.arc(0, -148, 13, Math.PI * 0.9, Math.PI * 2.05); ctx.fill();
  ctx.fillRect(-12, -146, 5, 42 + sway); // hair down the back
  poseArms(ctx, f, t, c, d);
  ctx.restore();
}

function drawRoku(ctx, f, t) {
  const c = f.kit.colour, d = f.kit.dark;
  const x = f.x, y = f.y;
  const breathe = Math.sin(t * 0.05) * 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(f.facing, 1);
  // legs: thick, planted wide
  limb(ctx, -10, -80, -26, 0, 16, d);
  limb(ctx, 10, -80, 26, 0, 16, d);
  // torso: broad, bare chest with a heavy belt
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.moveTo(-24, -132 + breathe); ctx.lineTo(24, -132 + breathe);
  ctx.lineTo(20, -78); ctx.lineTo(-20, -78);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#3a2405';
  ctx.fillRect(-22, -86, 44, 10); // belt
  ctx.fillStyle = f.kit.accent;
  ctx.fillRect(-6, -86, 12, 10); // buckle
  // bracers on the forearms are drawn by poseArms (thick limbs)
  // head: shaved, with a topknot
  ctx.fillStyle = '#e8b88a';
  ctx.beginPath(); ctx.arc(2, -146, 14, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2a1a05';
  ctx.beginPath(); ctx.arc(2, -160, 5, 0, Math.PI * 2); ctx.fill();
  poseArms(ctx, f, t, c, d, true);
  ctx.restore();
}

function poseArms(ctx, f, t, c, d, bulky = false) {
  const w = bulky ? 12 : 8;
  const atk = f.attack ? f.attack.name : null;
  const a = f.attack;
  const ext = a ? Math.min(1, a.t / Math.max(1, a.move.startup)) : 0;
  if (f.state === 'block') {
    limb(ctx, -8, -118, 22, -128, w, d);
    limb(ctx, 8, -118, 24, -110, w, d);
  } else if (atk === 'jab' || atk === 'airJab') {
    limb(ctx, 0, -118, 20 + ext * 42, -122, w, c);
    limb(ctx, 0, -112, -14, -96, w, d);
  } else if (atk === 'sweep') {
    limb(ctx, 0, -116, 30, -88, w, c); // arm sweeps low with the leg
    limb(ctx, -22, -78, 34, 0, 10, d);
  } else if (atk === 'launcher') {
    limb(ctx, 0, -118, 14, -158, w, c);
    limb(ctx, 0, -112, -18, -92, w, d);
  } else if (atk === 'fireball') {
    const glow = ext < 1 ? 1 : 0;
    limb(ctx, 0, -118, 26, -126, w, c);
    limb(ctx, 0, -112, -16, -100, w, d);
    if (glow) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(30, -126, 7 + ext * 5, 0, Math.PI * 2); ctx.fill(); }
  } else if (atk === 'grab') {
    limb(ctx, 0, -118, 24 + ext * 46, -124, w + 3, c);
    limb(ctx, 0, -112, 22 + ext * 40, -106, w + 3, c);
  } else if (atk === 'charge') {
    // Leaning tackle: both arms back, shoulder forward.
    limb(ctx, 0, -118, -22, -104, w, d);
    limb(ctx, 0, -112, -24, -92, w, d);
  } else if (f.state === 'hitstun' || f.state === 'launched') {
    limb(ctx, 0, -118, -20, -140, w, d);
    limb(ctx, 0, -112, 18, -138, w, d);
  } else if (f.state === 'knockdown' || f.state === 'ko') {
    // Lying down: the body is drawn rotated by the caller; arms slack.
    limb(ctx, -10, -118, -30, -104, w, d);
    limb(ctx, 10, -112, 30, -100, w, d);
  } else if (f.state === 'win') {
    limb(ctx, 0, -118, 12, -164, w, c);
    limb(ctx, 0, -112, -16, -150, w, d);
  } else {
    // Idle guard.
    const sw = Math.sin(t * 0.07) * 3;
    limb(ctx, -6, -116, 14 + sw, -124, w, c);
    limb(ctx, 6, -112, -12 + sw, -100, w, d);
  }
}

/** Draw one fighter. `t` is the global frame (for idle/walk cycles). */
export function drawFighter(ctx, f, t) {
  const ember = f.ember > 0;
  ctx.save();
  if (f.state === 'knockdown' || f.state === 'ko') {
    // Lie flat on the ground, feet toward the rival.
    ctx.translate(f.x, f.y - 14);
    ctx.rotate(f.facing * Math.PI * 0.5 * 0.94);
    ctx.translate(-f.x, -(f.y - 14));
  }
  if (ember) {
    // Ember aura: a flickering flame ring at the feet.
    const fl = 0.6 + Math.sin(t * 0.5) * 0.25;
    ctx.globalAlpha = 0.35 * fl;
    ctx.fillStyle = '#ff7a1a';
    ctx.beginPath();
    ctx.ellipse(f.x, f.y - 6, 46, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (f.state === 'hitstun') {
    ctx.globalAlpha = 0.75; // flashing white on hit
    ctx.fillStyle = '#ffffff';
  }
  if (f.kit.id === 'KAIRO') drawKairo(ctx, f, t);
  else if (f.kit.id === 'SENKA') drawSenka(ctx, f, t);
  else drawRoku(ctx, f, t);
  ctx.restore();
  if (f.blocking) {
    // Block reads: a small hexagonal guard flash in front of the fighter.
    ctx.save();
    ctx.globalAlpha = 0.8;
    ctx.strokeStyle = '#9fd8ff';
    ctx.lineWidth = 3;
    const bx = f.x + f.facing * 44;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI / 3) * i - Math.PI / 6;
      const px = bx + Math.cos(ang) * 22;
      const py = f.y - 100 + Math.sin(ang) * 30;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.stroke();
    ctx.restore();
  }
}
