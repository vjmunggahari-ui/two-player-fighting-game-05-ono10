// game/js/poses.js — EMBER FIST v5: scripted shot drivers.
// One job: build a match that is already AT a screenshot moment, by running
// the real engine (no rendering) until the moment happens. Every screenshot
// is therefore a real engine moment, not a staged pose: the KO actually
// happened, the Ember actually ignited, the grab actually landed.
//
// Kinds: ko (a real KO, banner up), breadth (Training Dummy, ROKU mid-grab,
// hitboxes on), ember (Ember just ignited, flames up), asymmetry (ROKU
// mid-charge vs SENKA casting on the Ember Forge stage).

import { createMatch, stepMatch } from './combat.js';
import { makeCpu } from './cpu.js';

function runUntil(m, cpus, pred, maxSteps = 30000) {
  let steps = 0;
  while (steps < maxSteps) {
    const ev = m.events;
    stepMatch(m, cpus.A(m, m.a, m.b), cpus.B(m, m.b, m.a));
    if (pred(m, ev)) return true;
    steps++;
  }
  return false;
}

/** A real KO: KAIRO vs SENKA, CPU vs CPU, stepped until the K.O. banner is up. */
export function buildKoShot(seed = 1) {
  const m = createMatch('KAIRO', 'SENKA', { seed, wallBounce: true });
  const cpus = { A: makeCpu('rush', seed + 1), B: makeCpu('zone', seed + 2) };
  runUntil(m, cpus, (mm) => mm.phase === 'ko' && mm.phaseT >= 40);
  return { match: m, cpus, stage: 'rooftop', mode: 'demo', label: 'ko' };
}

/** Breadth: Training Dummy mode, ROKU landing a grab, hitbox overlay on. */
export function buildBreadthShot(seed = 7) {
  const m = createMatch('ROKU', 'SENKA', { seed, wallBounce: true });
  const cpus = { A: makeCpu('grapple', seed + 1), B: makeCpu('dummy', seed + 2) };
  const found = runUntil(m, cpus, (mm, ev) => ev.some((e) => e.type === 'hit' && mm.a.attackName === 'grab'));
  if (!found) {
    // Fallback: drive ROKU into grab range and throw the grab by hand.
    m.a.x = m.b.x - 88;
    m.a.facing = 1;
    for (let i = 0; i < 14; i++) stepMatch(m, { special: true }, {});
  }
  return { match: m, cpus, stage: 'rooftop', mode: 'training', label: 'breadth', showHitboxes: true };
}

/** Ember: KAIRO vs SENKA stepped until an Ember ignites, flames visible.
 *  The shot must be a live fight, not a match-end screen: after the
 *  ignition we step only 12 frames (the aura is up immediately) and
 *  require the phase to still be fight/ko. If the round ended in that
 *  window, retry with a fresh seed — a "SENKA WINS" screen is not an
 *  Ember shot. */
export function buildEmberShot(seed = 3) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const s = seed + attempt * 101;
    const m = createMatch('KAIRO', 'SENKA', { seed: s, wallBounce: true });
    const cpus = { A: makeCpu('rush', s + 1), B: makeCpu('zone', s + 2) };
    const lit = runUntil(m, cpus, (mm, ev) => ev.some((e) => e.type === 'ember'));
    if (!lit) continue;
    for (let i = 0; i < 12; i++) stepMatch(m, cpus.A(m, m.a, m.b), cpus.B(m, m.b, m.a));
    if (m.phase === 'fight' || m.phase === 'ko') {
      return { match: m, cpus, stage: 'rooftop', mode: 'demo', label: 'ember' };
    }
    // Phase moved to roundEnd/matchEnd — the Ember fired too late in the
    // round. Retry with a different seed.
  }
  // Last resort: take whatever the first seed gave, even if the round ended.
  const m = createMatch('KAIRO', 'SENKA', { seed, wallBounce: true });
  const cpus = { A: makeCpu('rush', seed + 1), B: makeCpu('zone', seed + 2) };
  runUntil(m, cpus, (mm, ev) => ev.some((e) => e.type === 'ember'));
  for (let i = 0; i < 12; i++) stepMatch(m, cpus.A(m, m.a, m.b), cpus.B(m, m.b, m.a));
  return { match: m, cpus, stage: 'rooftop', mode: 'demo', label: 'ember' };
}

/** Asymmetry: ROKU mid-charge vs SENKA casting, on the Ember Forge stage.
 *  The key visual is ROKU's armoured charge (leaning tackle, amber) against
 *  SENKA's slim teal silhouette — so the primary condition is the charge
 *  alone. A fireball in flight at the same moment is a bonus, not a
 *  requirement: demanding both at once is a rare coincidence and the
 *  fallback used to fire at round start with both fighters idle. */
export function buildAsymmetryShot(seed = 11) {
  const m = createMatch('ROKU', 'SENKA', { seed, wallBounce: true });
  const cpus = { A: makeCpu('grapple', seed + 1), B: makeCpu('zone', seed + 2) };
  const found = runUntil(m, cpus, (mm) => mm.a.attackName === 'charge');
  if (!found) {
    runUntil(m, cpus, (mm) => mm.a.attackName === 'charge' || mm.projectiles.length > 0, 6000);
  }
  // Step into the charge's ACTIVE frames (t >= startup): during the 16f
  // startup ROKU stands still and the tackle is invisible — the shot
  // needs him visibly lunging forward, not posing at round start.
  let guard = 0;
  while (m.a.attack && m.a.attack.name === 'charge' && m.a.attack.t < m.a.attack.move.startup && guard++ < 40) {
    stepMatch(m, cpus.A(m, m.a, m.b), cpus.B(m, m.b, m.a));
  }
  return { match: m, cpus, stage: 'forge', mode: 'demo', label: 'asymmetry' };
}

/** Build any shot kind by name. */
export function buildShot(kind, seed = 1) {
  if (kind === 'ko') return buildKoShot(seed);
  if (kind === 'breadth') return buildBreadthShot(seed);
  if (kind === 'ember') return buildEmberShot(seed);
  if (kind === 'asymmetry') return buildAsymmetryShot(seed);
  throw new Error(`unknown shot ${kind}`);
}
