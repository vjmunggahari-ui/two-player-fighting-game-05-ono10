// game/js/boot.js — EMBER FIST v5: the game shell.
// One job: own the loop, the screens and the input, and wire the engine to
// the canvas. Title screen (fighter select, stage select, mode select) →
// match (1P vs CPU, 2P local, CPU demo, Training Dummy) → rematch/title.
// The engine (combat.js) stays pure: this file translates keys into inputs,
// drains match events into sound and particles, and draws stage, fighters,
// effects and HUD in that order. `?shot=<kind>&seed=<n>` renders one scripted
// screenshot moment instead (tools/shots.mjs drives it), and sets
// window.__shotReady when the frame is painted.

import { createMatch, stepMatch, matchWinner, STAGE_W, STAGE_H, GROUND_Y } from './combat.js';
import { KIT_IDS, kitById } from './kits.js';
import { makeCpu, makeIdleCpu } from './cpu.js';
import { drawFighter } from './sprites.js';
import { drawStage } from './arena.js';
import { createEffects, pushEvents, stepEffects, drawEffects, shakeOffset } from './effects.js';
import { drawHud, drawAnnouncement } from './hud.js';
import { createSound, playEvent, startMusic, stopMusic, toggleMute } from './sound.js';
import { buildShot } from './poses.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);

const sound = createSound();
const fx = createEffects();
const ghosts = { A: 100, B: 100 };

let screen = 'title'; // title | match
let mode = '1p'; // 1p | 2p | demo | training
let stage = 'rooftop';
let pickA = 'KAIRO';
let pickB = 'SENKA';
let match = null;
let cpus = null;
let frame = 0;
let showHitboxes = false;
let shotMode = null;

// --- input -------------------------------------------------------------------

const keys = new Set();
const P1_KEYS = { left: 'KeyA', right: 'KeyD', jump: 'KeyW', jab: 'KeyF', sweep: 'KeyG', launcher: 'KeyH', special: 'KeyT' };
const P2_KEYS = { left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', jab: 'KeyK', sweep: 'KeyL', launcher: 'Comma', special: 'KeyP' };

function readInput(map) {
  const inp = { left: false, right: false, jump: false, jab: false, sweep: false, launcher: false, special: false };
  for (const [name, code] of Object.entries(map)) inp[name] = keys.has(code);
  return inp;
}

window.addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'KeyM') {
    const muted = toggleMute(sound);
    if (!muted && match && match.phase === 'fight') startMusic(sound);
  }
  if (screen === 'title') {
    if (e.code === 'Enter' || e.code === 'Digit1') startMatch('1p');
    else if (e.code === 'Digit2') startMatch('2p');
    else if (e.code === 'Digit3') startMatch('training');
    else if (e.code === 'Digit0') startMatch('demo');
    else if (e.code === 'KeyS') stage = stage === 'rooftop' ? 'forge' : 'rooftop';
  } else if (screen === 'match') {
    if (e.code === 'Enter' && match && match.phase === 'matchEnd') startMatch(mode);
    if (e.code === 'Escape') { screen = 'title'; stopMusic(sound); }
    if (e.code === 'KeyH' && mode === 'training') showHitboxes = !showHitboxes;
    if (e.code === 'KeyR' && mode === 'training') startMatch('training');
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

canvas.addEventListener('click', (e) => {
  if (screen !== 'title') return;
  const r = canvas.getBoundingClientRect();
  const mx = ((e.clientX - r.left) / r.width) * STAGE_W;
  const my = ((e.clientY - r.top) / r.height) * STAGE_H;
  // Fighter cards: P1 picks on the left row, P2 on the right row.
  KIT_IDS.forEach((id, i) => {
    if (mx >= 120 + i * 190 && mx <= 290 + i * 190 && my >= 190 && my <= 280) pickA = id;
    if (mx >= 700 + i * 190 && mx <= 870 + i * 190 && my >= 190 && my <= 280) pickB = id;
  });
  // Stage toggle + mode buttons.
  if (mx >= 540 && mx <= 740 && my >= 300 && my <= 336) stage = stage === 'rooftop' ? 'forge' : 'rooftop';
  if (mx >= 340 && mx <= 500 && my >= 360 && my <= 400) startMatch('1p');
  if (mx >= 520 && mx <= 680 && my >= 360 && my <= 400) startMatch('2p');
  if (mx >= 700 && mx <= 860 && my >= 360 && my <= 400) startMatch('training');
  if (mx >= 880 && mx <= 1040 && my >= 360 && my <= 400) startMatch('demo');
});

// --- match setup ---------------------------------------------------------------

function startMatch(nextMode, p1 = pickA, p2 = pickB, nextStage = stage) {
  mode = nextMode;
  stage = nextStage;
  const seed = (Date.now() % 100000) | 0;
  match = createMatch(p1, p2, { seed, wallBounce: true });
  const cpuA = makeCpu(kitById(p1).style, seed + 11);
  const cpuB = mode === 'training' ? makeCpu('dummy', seed + 23) : makeCpu(kitById(p2).style, seed + 29);
  cpus = { A: cpuA, B: cpuB };
  ghosts.A = 100;
  ghosts.B = 100;
  screen = 'match';
  showHitboxes = mode === 'training';
  startMusic(sound);
}

function matchInputs() {
  if (mode === '2p') return { A: readInput(P1_KEYS), B: readInput(P2_KEYS) };
  if (mode === 'demo') return { A: cpus.A(match, match.a, match.b), B: cpus.B(match, match.b, match.a) };
  if (mode === 'training') return { A: readInput(P1_KEYS), B: cpus.B(match, match.b, match.a) };
  return { A: readInput(P1_KEYS), B: cpus.B(match, match.b, match.a) };
}

// --- drawing -------------------------------------------------------------------

function drawHitboxes() {
  if (!showHitboxes || !match) return;
  for (const f of [match.a, match.b]) {
    ctx.save();
    ctx.strokeStyle = '#39ff6a';
    ctx.lineWidth = 2;
    ctx.strokeRect(f.x - f.kit.width / 2, f.y - f.kit.height, f.kit.width, f.kit.height);
    if (f.attack) {
      ctx.strokeStyle = '#ff3b30';
      const reach = f.attack.name === 'grab' ? (f.kit.grab ? f.kit.grab.range : 90) : (f.attack.move.range || 60);
      ctx.strokeRect(
        f.facing === 1 ? f.x : f.x - reach,
        f.y - f.kit.height + 30, reach, 60);
    }
    ctx.restore();
  }
  // Lab readout: last move's frame data, live.
  ctx.font = '13px monospace';
  ctx.fillStyle = '#7dff9a';
  const la = match.a.lastMove, lb = match.b.lastMove;
  ctx.fillText(`P1 ${match.a.kit.id} last: ${la ? `${la.name} ${la.startup}/${la.active}/${la.recovery} dmg ${la.dmg}` : '—'}`, 40, 440);
  ctx.fillText(`P2 ${match.b.kit.id} last: ${lb ? `${lb.name} ${lb.startup}/${lb.active}/${lb.recovery} dmg ${lb.dmg}` : '—'}`, 40, 460);
  ctx.fillText('H: hitboxes   R: reset dummy', 1060, 460);
}

function drawProjectiles() {
  for (const p of match.projectiles) {
    const grad = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 16);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.4, p.colour);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTitle() {
  drawStage(ctx, stage, frame);
  ctx.textAlign = 'center';
  ctx.font = 'bold 64px Arial';
  ctx.fillStyle = '#ffd76a';
  ctx.shadowColor = '#ff7a1a'; ctx.shadowBlur = 24;
  ctx.fillText('EMBER FIST', 640, 110);
  ctx.shadowBlur = 0;
  ctx.font = 'bold 22px Arial';
  ctx.fillStyle = '#fff';
  ctx.fillText('v5 — three fighters · best-of-3 · training dummy · two stages', 640, 148);
  // Fighter cards.
  ctx.font = 'bold 16px Arial';
  KIT_IDS.forEach((id, i) => {
    const k = kitById(id);
    const x = 120 + i * 190;
    ctx.fillStyle = pickA === id ? 'rgba(255,215,106,0.35)' : 'rgba(0,0,0,0.5)';
    ctx.fillRect(x, 190, 170, 90);
    ctx.strokeStyle = k.colour; ctx.lineWidth = 3;
    ctx.strokeRect(x, 190, 170, 90);
    ctx.fillStyle = k.colour;
    ctx.fillText(k.name, x + 85, 220);
    ctx.fillStyle = '#fff';
    ctx.font = '13px Arial';
    ctx.fillText(k.tag, x + 85, 242);
    ctx.fillText(k.blurb.slice(0, 26), x + 85, 262);
    ctx.font = 'bold 16px Arial';
  });
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 15px Arial';
  ctx.fillText('P1 picks (click) — KAIRO · SENKA · ROKU', 400, 176);
  KIT_IDS.forEach((id, i) => {
    const k = kitById(id);
    const x = 700 + i * 190;
    ctx.fillStyle = pickB === id ? 'rgba(255,215,106,0.35)' : 'rgba(0,0,0,0.5)';
    ctx.fillRect(x, 190, 170, 90);
    ctx.strokeStyle = k.colour; ctx.lineWidth = 3;
    ctx.strokeRect(x, 190, 170, 90);
    ctx.fillStyle = k.colour;
    ctx.font = 'bold 16px Arial';
    ctx.fillText(k.name, x + 85, 220);
    ctx.fillStyle = '#fff';
    ctx.font = '13px Arial';
    ctx.fillText(k.tag, x + 85, 242);
  });
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 15px Arial';
  ctx.fillText('P2 / CPU picks (click)', 980, 176);
  // Stage + mode buttons.
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(540, 300, 200, 36);
  ctx.strokeStyle = '#ffb020'; ctx.lineWidth = 2;
  ctx.strokeRect(540, 300, 200, 36);
  ctx.fillStyle = '#ffb020';
  ctx.font = 'bold 15px Arial';
  ctx.fillText(`Stage: ${stage === 'rooftop' ? 'Neon Rooftop' : 'Ember Forge'} (S)`, 640, 323);
  const buttons = [['1P vs CPU (1)', 340], ['2P local (2)', 520], ['Training (3)', 700], ['CPU demo (0)', 880]];
  for (const [label, x] of buttons) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x, 360, 160, 40);
    ctx.strokeStyle = '#fff';
    ctx.strokeRect(x, 360, 160, 40);
    ctx.fillStyle = '#fff';
    ctx.fillText(label, x + 80, 385);
  }
  ctx.font = '13px Arial';
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fillText('P1: A/D move · W jump · F jab · G sweep · H launcher · T special (fireball / grab / charge)', 640, 432);
  ctx.fillText('P2: arrows · K jab · L sweep · , launcher · P special', 640, 452);
  ctx.textAlign = 'left';
}

function drawFrame() {
  ctx.clearRect(0, 0, STAGE_W, STAGE_H);
  if (screen === 'title' || !match) { drawTitle(); return; }
  const off = shakeOffset(fx);
  ctx.save();
  ctx.translate(off.x, off.y);
  drawStage(ctx, stage, frame);
  drawProjectiles();
  drawFighter(ctx, match.a, frame);
  drawFighter(ctx, match.b, frame);
  drawEffects(ctx, fx);
  ctx.restore();
  drawHud(ctx, match, ghosts, mode);
  drawAnnouncement(ctx, match);
  drawHitboxes();
}

// --- the loop -------------------------------------------------------------------

function loop() {
  frame++;
  if (screen === 'match' && match) {
    const ins = matchInputs();
    const before = match.phase;
    stepMatch(match, ins.A, ins.B);
    pushEvents(fx, match.events);
    for (const e of match.events) playEvent(sound, e.type);
    if (before === 'intro' && match.phase === 'fight') playEvent(sound, 'fight');
    if (match.phase === 'matchEnd') stopMusic(sound);
    // Damage ghosts drain toward live HP.
    ghosts.A += (match.a.hp - ghosts.A) * 0.03;
    ghosts.B += (match.b.hp - ghosts.B) * 0.03;
    stepEffects(fx);
    // Training: a KO'd dummy refills and the drill restarts.
    if (mode === 'training' && match.phase === 'matchEnd') startMatch('training');
  }
  drawFrame();
  requestAnimationFrame(loop);
}

// --- shot mode ------------------------------------------------------------------

function runShot() {
  const kind = params.get('shot');
  const seed = parseInt(params.get('seed') || '1', 10);
  const built = buildShot(kind, seed);
  match = built.match;
  cpus = built.cpus;
  stage = built.stage;
  mode = built.mode;
  screen = 'match';
  showHitboxes = !!built.showHitboxes;
  ghosts.A = match.a.hp;
  ghosts.B = match.b.hp;
  // Let the particles from the moment settle for a few frames, then paint.
  for (let i = 0; i < 6; i++) {
    pushEvents(fx, match.events);
    stepEffects(fx);
    stepMatch(match, cpus.A(match, match.a, match.b), cpus.B(match, match.b, match.a));
  }
  drawFrame();
  window.__shotReady = true;
  window.__shotLabel = built.label;
}

if (params.get('shot')) {
  runShot();
} else {
  requestAnimationFrame(loop);
}
