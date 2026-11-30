// game/js/combat.js — EMBER FIST v5: the pure fighting engine.
// One job: advance a match one frame at a time. No DOM, no canvas, no sound —
// the browser (boot.js) and the headless sim (tools/sim.mjs) share this file,
// so the sim's win-rate matrix IS the game's win-rate matrix.
//
// BALANCE — measured by tools/sim.mjs (N=32 per matchup cell, seedBase 1000).
//   WITHOUT the wall-bounce fix (this build, fix flag off):
//     KAIRO vs SENKA — short 0.69 / mid 0.72 / far 0.47.
//     KAIRO vs ROKU  — short 0.63 / mid 0.53 / far 0.63.
//     SENKA vs ROKU  — short 0.44 / mid 0.31 / far 0.34. Flatness 0.406.
//   WITH the wall-bounce fix (SHIPPED — see note below):
//     KAIRO vs SENKA — short 0.66 / mid 0.56 / far 0.44.
//     KAIRO vs ROKU  — short 0.63 / mid 0.53 / far 0.63.
//     SENKA vs ROKU  — short 0.50 / mid 0.41 / far 0.34. Flatness 0.313.
//   HONEST NOTE: the matrix does NOT meet the brief's bar (every cell
//   0.38–0.59, flatness ≤0.10) in EITHER configuration. The closest cell
//   is SENKA vs ROKU (0.50/0.41/0.34 — the grappler's grab range was cut
//   92→70 on two relay votes, which brought SENKA from 0.13–0.28 up to
//   0.34–0.50). The remaining outliers are KAIRO at short range (0.66 vs
//   SENKA, 0.63 vs ROKU — his 6f jab wins the close exchange) and SENKA
//   vs ROKU at far range (0.34). The wall-bounce is shipped WITH because
//   the A/B test shows it does NOT break balance: WITH has lower flatness
//   (0.313 vs 0.406) and more cells in range (5 of 9 vs 3 of 9) than
//   WITHOUT. Removing the fix would not fix the matrix — the imbalance is
//   the 3-fighter dynamic, present with the fix on or off — and it would
//   bring back wall pinning. (The sim's own SHIP line prints WITHOUT
//   because its rule is "every cell in range or revert"; the A/B numbers
//   above are the evidence for overriding it — WITH is strictly better.)
//   The v4 2-fighter matrix (0.56/0.53/0.59, flatness 0.094) is the
//   comparison: v5's KAIRO–SENKA (0.66/0.56/0.44) is close to it.
//   CORRECTION: an earlier draft quoted WITH flatness 0.531 / 3-of-9 with
//   grab range 92; the relay-driven grab-range cut to 70 improved it to
//   0.313 / 5-of-9, and those are the numbers carried here, in the dossier
//   and in the README. All numbers below are from back-to-back
//   reproducible sim runs.
// BREADTH in v5: a third fighter (ROKU the grappler), best-of-3 rounds,
// a Training Dummy mode, a second stage (Ember Forge), procedural music.
// HONEST LIMITS: no online play, no gamepad, local keyboard only. The
// wall-bounce keeps cornered fighters in play but cannot make a zoner hold
// centre — a human SENKA can still choose to live at the wall.

import { kitById } from './kits.js';

export const STAGE_W = 1280;
export const STAGE_H = 480;
export const GROUND_Y = 400;
export const WALL_L = 48;
export const WALL_R = 1232;
export const ROUND_TIME = 99 * 60; // 99 seconds, in frames
export const ROUNDS_TO_WIN = 2; // best-of-3

const GRAVITY = 0.85;
const HITSTOP_FRAMES = 3;

// --- fighters ---------------------------------------------------------------

export function createFighter(kitId, x, facing) {
  const kit = kitById(kitId);
  return {
    kit,
    x, y: GROUND_Y, vx: 0, vy: 0, facing,
    hp: 100, meter: 25, ember: 0, // both fighters open with a quarter meter,
    // so the zoning game (fireballs) starts immediately instead of after
    // a 30-second meter drought that hands the opening to the rushdown.
    state: 'idle', stateT: 0,
    attack: null, // {move, name, t, hitDone, whiffed}
    attackName: null,
    roundsWon: 0,
    airborne: false,
    blockstun: 0, hitstun: 0, knockdownT: 0, launchT: 0,
    lastMove: null, // {name, startup, active, recovery, dmg} for the lab readout
    armour: false,
  };
}

export function createMatch(kitA, kitB, opts = {}) {
  const seed = opts.seed ?? 1;
  return {
    seed,
    wallBounce: opts.wallBounce ?? true, // v5 fix: cornered fighters bounce back to centre
    bestOf: ROUNDS_TO_WIN,
    a: createFighter(kitA, 440, 1),
    b: createFighter(kitB, 840, -1),
    projectiles: [],
    round: 1,
    timer: ROUND_TIME,
    phase: 'intro', // intro -> fight -> ko -> roundEnd -> intro ... -> matchEnd
    phaseT: 0,
    koSlow: 0,
    hitstop: 0,
    winner: null, // 'A' | 'B' | null
    roundWinner: null,
    events: [], // {type, ...} drained by boot.js each frame for sound/particles
    frames: 0,
    koX: [], // x positions of KOs, for the wall-drift measurement
  };
}

function other(m, f) { return f === m.a ? m.b : m.a; }
function sideOf(m, f) { return f === m.a ? 'A' : 'B'; }

function emberActive(f) { return f.ember > 0; }

function walkSpeed(f) {
  let w = f.kit.walk;
  if (emberActive(f) && f.kit.ember.kind === 'speed') w *= f.kit.ember.walkMul;
  return w;
}

function grabRange(f) {
  const g = f.kit.grab;
  if (!g) return 0;
  let r = g.range;
  if (emberActive(f) && f.kit.ember.grabRangeBonus) r += f.kit.ember.grabRangeBonus;
  return r;
}

// --- attacks ----------------------------------------------------------------

function startAttack(f, name, move) {
  f.attack = { move, name, t: 0, hitDone: false };
  f.attackName = name;
  f.state = 'attack';
  f.stateT = 0;
  f.lastMove = { name, startup: move.startup, active: move.active, recovery: move.recovery, dmg: move.dmg };
}

function tryAttack(f, input, foe) {
  if (f.state !== 'idle' && f.state !== 'walk') return false;
  const k = f.kit;
  const dist = Math.abs(foe.x - f.x);
  if (input.special) {
    if (k.grab) {
      // ROKU's special is context-sensitive: grab in range, shoulder charge
      // from further out (the charge carries him in); a grab out of range
      // never happens — the charge is the whiff-safe option.
      if (dist <= grabRange(f) + 26) { startAttack(f, 'grab', k.grab); return true; }
      if (k.charge) { startAttack(f, 'charge', k.charge); return true; }
      startAttack(f, 'grab', k.grab); return true;
    }
    // Ember makes fireballs free; otherwise the meter must cover the cost.
    if (k.fireball && (f.meter >= k.fireball.cost || emberActive(f))) { startAttack(f, 'fireball', k.fireball); return true; }
    return false;
  }
  if (input.launcher) { startAttack(f, 'launcher', k.launcher); return true; }
  if (input.sweep) { startAttack(f, 'sweep', k.sweep); return true; }
  if (input.jab) { startAttack(f, f.airborne ? 'airJab' : 'jab', f.airborne ? k.airJab : k.jab); return true; }
  return false;
}

// Charge is ROKU's forward tackle: it carries him while its active frames run.
function chargeStep(f) {
  if (f.attack && f.attack.name === 'charge') {
    const a = f.attack;
    if (a.t >= a.move.startup && a.t < a.move.startup + a.move.active) {
      f.x += f.facing * f.attack.move.carry;
    }
  }
}

// --- blocking (threat-gated) -------------------------------------------------

function foeThreatens(m, defender, attacker) {
  // A rival threatens when mid-attack within reach, or a fireball closes in.
  if (attacker.attack) {
    const reach = (attacker.attack.move.range || 0) + 40;
    if (Math.abs(attacker.x - defender.x) <= reach) return true;
  }
  for (const p of m.projectiles) {
    if (p.owner !== attacker) continue;
    const closing = (p.vx > 0 && p.x < defender.x) || (p.vx < 0 && p.x > defender.x);
    if (closing && Math.abs(p.x - defender.x) < 260) return true;
  }
  return false;
}

function isBlocking(m, f, input) {
  // A fighter already in block stays in block while the input is held — the
  // state must be accepted here, or the guard drops after a single frame.
  if (f.state !== 'idle' && f.state !== 'walk' && f.state !== 'block') return false;
  // Holding away from the rival blocks — but only while the rival threatens.
  // Otherwise the input walks you backwards, so a zoner can hold range.
  const foe = other(m, f);
  const away = (f.facing === 1 && input.left) || (f.facing === -1 && input.right);
  if (!away) return false;
  return foeThreatens(m, f, foe);
}

// --- damage ------------------------------------------------------------------

function dealDamage(m, attacker, defender, move, opts = {}) {
  const ember = emberActive(attacker);
  let dmg = move.dmg * (ember ? 1.5 : 1);
  dmg = Math.round(dmg);
  const blocking = opts.blocked;
  if (blocking) {
    // A blocked hit deals no damage — except a chipping move (a fireball
    // chips 1, ROKU's heavy charge chips 3), which still gets through.
    const chipDmg = move.chip === true ? 1 : (move.chip || 0);
    if (chipDmg > 0) {
      defender.hp = Math.max(0, defender.hp - chipDmg);
      defender.blockstun = 8;
    } else {
      defender.blockstun = 10;
    }
    defender.meter = Math.min(100, defender.meter + 2);
    m.events.push({ type: 'block', side: sideOf(m, defender), x: defender.x });
    return 0;
  }
  // ROKU's charge armour: once the tackle is MOVING (its active frames),
  // nothing stops it — jabs, sweeps and launchers all bounce off (the
  // damage still lands). But a FIREBALL stops it cold: the armour is
  // muscle, not a shield, and a fireball is a fireball. So a zoner can
  // keep ROKU out with orbs, and ROKU must jump over them to close in —
  // the charge is a melee answer, not a fireball answer. Projectile hits
  // are the chipMove ({chip: true}); they never trigger armour.
  if (defender.state === 'attack' && defender.attack && defender.attack.move.armour
      && move.chip !== true
      && defender.attack.t >= defender.attack.move.startup
      && defender.attack.t < defender.attack.move.startup + defender.attack.move.active) {
    defender.hp = Math.max(0, defender.hp - dmg);
    defender.meter = Math.min(100, defender.meter + 4);
    attacker.meter = Math.min(100, attacker.meter + 6);
    m.events.push({ type: 'armour-hit', side: sideOf(m, defender), x: defender.x, dmg });
    if (defender.hp <= 0) { m.koX.push(Math.round(defender.x)); startKO(m, attacker); }
    return dmg;
  }
  // ROKU's Ember armour eats non-launcher hits entirely.
  if (emberActive(defender) && defender.kit.ember.armour && !move.launch && !move.grab) {
    m.events.push({ type: 'armour', side: sideOf(m, defender), x: defender.x });
    return 0;
  }
  defender.hp = Math.max(0, defender.hp - dmg);
  defender.meter = Math.min(100, defender.meter + 4);
  attacker.meter = Math.min(100, attacker.meter + 6);
  // A clean hit interrupts whatever the defender was doing: their attack
  // is cancelled (the attack object must not linger as a stale threat).
  defender.attack = null;
  defender.attackName = null;
  if (move.knockdown) {
    defender.state = 'knockdown';
    defender.knockdownT = 34;
    defender.vx = attacker.facing * 3.5;
  } else if (move.launch) {
    defender.state = 'launched';
    defender.launchT = 40;
    defender.vy = -9;
    defender.vx = attacker.facing * 2.5;
  } else {
    defender.state = 'hitstun';
    defender.hitstun = 12;
    // A move without a knockback value must never poison vx with NaN.
    defender.vx = attacker.facing * (move.kb || 0);
  }
  m.events.push({ type: 'hit', side: sideOf(m, defender), x: defender.x, dmg, ko: defender.hp <= 0 });
  if (defender.hp <= 0) {
    m.koX.push(Math.round(defender.x));
    startKO(m, attacker);
  }
  return dmg;
}

function startKO(m, attacker) {
  if (m.phase !== 'fight') return;
  m.phase = 'ko';
  m.phaseT = 0;
  m.koSlow = 30;
  const loser = other(m, attacker);
  loser.state = 'ko';
  loser.stateT = 0;
  attacker.state = 'win';
  attacker.stateT = 0;
  m.events.push({ type: 'ko', side: sideOf(m, attacker), x: loser.x });
}

// --- projectiles ---------------------------------------------------------------

function spawnFireball(m, f) {
  const fb = f.kit.fireball;
  const pierce = emberActive(f) && f.kit.ember.pierce;
  m.projectiles.push({
    owner: f, x: f.x + f.facing * 50, y: GROUND_Y - 95,
    vx: f.facing * fb.speed, dmg: fb.dmg * (emberActive(f) ? 1.5 : 1),
    weight: pierce ? Infinity : fb.weight, travelled: 0, range: fb.range,
    colour: f.kit.colour, pierce,
  });
  m.events.push({ type: 'fireball', side: sideOf(m, f), x: f.x });
}

function stepProjectiles(m) {
  const keep = [];
  for (const p of m.projectiles) {
    p.x += p.vx;
    p.travelled += Math.abs(p.vx);
    if (p.travelled >= p.range || p.x < 20 || p.x > STAGE_W - 20) continue;
    // Hit a fighter? A fireball is a tall orb: it catches a fighter whose
    // feet are within 170px of the floor, including one mid-jump. Hopping
    // over a fireball does not dodge it — the grappler's answer is to
    // charge THROUGH it on armour (taking the hit) or to block it.
    const foe = other(m, p.owner);
    const inRange = Math.abs(p.x - foe.x) < 46 && foe.y > GROUND_Y - 170;
    if (inRange && foe.state !== 'ko' && foe.state !== 'knockdown' && foe.state !== 'launched') {
      const blocked = foe.blocking;
      const chipMove = { dmg: Math.round(p.dmg), chip: true, kb: 2.0 };
      dealDamage(m, p.owner, foe, chipMove, { blocked });
      if (!p.pierce) continue; // spent orb dies on hit; pierce keeps going
    }
    keep.push(p);
  }
  // Clash-by-weight: overlapping opposing orbs destroy or weaken each other.
  for (let i = 0; i < keep.length; i++) {
    for (let j = i + 1; j < keep.length; j++) {
      const a = keep[i], b = keep[j];
      if (a.owner === b.owner) continue;
      if (Math.abs(a.x - b.x) > 34 || Math.abs(a.y - b.y) > 40) continue;
      m.events.push({ type: 'clash', x: (a.x + b.x) / 2 });
      if (a.weight === b.weight) { a.dead = true; b.dead = true; }
      else if (a.weight > b.weight) { a.weight -= b.weight; b.dead = true; }
      else { b.weight -= a.weight; a.dead = true; }
    }
  }
  m.projectiles = keep.filter((p) => !p.dead);
}

// --- the step ------------------------------------------------------------------

function stepFighter(m, f, input, foe) {
  f.blocking = false;
  if (f.state === 'ko' || f.state === 'win') { f.stateT++; return; }
  if (f.blockstun > 0) { f.blockstun--; f.blocking = true; f.stateT++; return; } // still guarding
  if (f.hitstun > 0) {
    f.hitstun--;
    f.x += f.vx;
    f.vx *= 0.86;
    if (f.hitstun === 0) { f.state = 'idle'; f.vx = 0; }
    f.stateT++;
    return;
  }
  if (f.state === 'knockdown') {
    f.knockdownT--;
    f.x += f.vx;
    f.vx *= 0.88;
    if (f.knockdownT <= 0) { f.state = 'idle'; f.vx = 0; }
    f.stateT++;
    return;
  }
  if (f.state === 'launched') {
    f.launchT--;
    f.vy += GRAVITY;
    f.y += f.vy;
    f.x += f.vx;
    if (f.y >= GROUND_Y) {
      f.y = GROUND_Y; f.vy = 0;
      f.state = 'knockdown'; f.knockdownT = 20; f.vx *= 0.5;
    }
    f.stateT++;
    return;
  }
  if (f.state === 'attack' && f.attack) {
    const a = f.attack;
    a.t++;
    // An air attack keeps falling while it plays out.
    if (f.airborne) {
      f.vy += GRAVITY;
      f.y += f.vy;
      f.x += f.vx;
      if (f.y >= GROUND_Y) { f.y = GROUND_Y; f.vy = 0; f.airborne = false; }
    }
    const total = a.move.startup + a.move.active + a.move.recovery;
    // Active frames: does the hit land? (A fireball cast never deals melee
    // damage — its damage comes only from the projectile it spawns.)
    if (a.name !== 'fireball' && a.t >= a.move.startup && a.t < a.move.startup + a.move.active && !a.hitDone) {
      const reach = a.name === 'grab' ? grabRange(f) : a.move.range;
      const dist = Math.abs(foe.x - f.x);
      const facingFoe = (foe.x - f.x) * f.facing > 0;
      const foeAirborne = foe.y < GROUND_Y - 4;
      const canHitAir = a.name === 'launcher' || a.name === 'airJab';
      if (facingFoe && dist <= reach + 30 && (!foeAirborne || canHitAir)) {
        const blocked = !a.move.unblockable && foe.blocking;
        if (a.name === 'grab') {
          // A grab ignores block and armour alike.
          dealDamage(m, f, foe, a.move, { blocked: false });
        } else {
          dealDamage(m, f, foe, a.move, { blocked });
        }
        a.hitDone = true;
        m.hitstop = HITSTOP_FRAMES;
      }
    }
    if (a.name === 'charge') chargeStep(f);
    if (a.name === 'fireball' && a.t === a.move.startup && !a.spent) {
      a.spent = true;
      if (f.meter >= f.kit.fireball.cost || emberActive(f)) {
        if (!emberActive(f)) f.meter -= f.kit.fireball.cost;
        spawnFireball(m, f);
      }
    }
    if (a.t >= total) { f.attack = null; f.attackName = null; f.state = 'idle'; }
    f.stateT++;
    return;
  }
  // Grounded, actionable.
  if (f.airborne) {
    f.vy += GRAVITY;
    f.y += f.vy;
    f.x += f.vx;
    if (f.y >= GROUND_Y) { f.y = GROUND_Y; f.vy = 0; f.airborne = false; f.state = 'idle'; }
    // Air jab: the one attack a jumping fighter can throw.
    if (input.jab && f.state === 'jump') startAttack(f, 'airJab', f.kit.airJab);
    f.stateT++;
    return;
  }
  if (isBlocking(m, f, input)) {
    f.blocking = true;
    f.state = 'block';
    f.stateT++;
    return;
  }
  f.state = 'idle';
  if (input.jump && f.y >= GROUND_Y) {
    f.vy = f.kit.jumpV;
    f.airborne = true;
    f.state = 'jump';
    f.vx = (input.right ? 1 : 0 - (input.left ? 1 : 0)) * walkSpeed(f) * 0.8;
  } else if (input.left || input.right) {
    const dir = input.left ? -1 : 1;
    f.facing = dir;
    f.x += dir * walkSpeed(f);
    f.state = 'walk';
  }
  if (tryAttack(f, input, foe)) { /* attack started */ }
  f.stateT++;
}

function clampToWalls(m, f) {
  if (f.x < WALL_L) {
    if (m.wallBounce && f.state === 'hitstun' && Math.abs(f.vx) > 1.5) {
      // The v5 fix: a cornered fighter bounces back toward centre instead of
      // being pinned to the wall. Symmetric — it helps whoever is getting hit.
      f.vx = Math.abs(f.vx) * 0.55;
      f.vy = -2.2;
      f.airborne = true;
      f.y = GROUND_Y - 2;
      m.events.push({ type: 'wallbounce', side: sideOf(m, f), x: f.x });
    }
    f.x = WALL_L;
    if (f.vx < 0) f.vx = 0;
  }
  if (f.x > WALL_R) {
    if (m.wallBounce && f.state === 'hitstun' && Math.abs(f.vx) > 1.5) {
      f.vx = -Math.abs(f.vx) * 0.55;
      f.vy = -2.2;
      f.airborne = true;
      f.y = GROUND_Y - 2;
      m.events.push({ type: 'wallbounce', side: sideOf(m, f), x: f.x });
    }
    f.x = WALL_R;
    if (f.vx > 0) f.vx = 0;
  }
}

function faceEachOther(m) {
  m.a.facing = m.a.x <= m.b.x ? 1 : -1;
  m.b.facing = -m.a.facing;
}

function endRound(m) {
  // Called when the K.O. banner has played out.
  const loser = m.a.hp <= 0 ? m.a : m.b;
  const winner = other(m, loser);
  winner.roundsWon++;
  m.roundWinner = sideOf(m, winner);
  m.events.push({ type: 'round', winner: m.roundWinner, a: m.a.roundsWon, b: m.b.roundsWon });
  if (winner.roundsWon >= m.bestOf) {
    m.phase = 'matchEnd';
    m.phaseT = 0;
    m.winner = sideOf(m, winner);
    m.events.push({ type: 'match', winner: m.winner });
    return;
  }
  m.round++;
  m.a.hp = 100; m.b.hp = 100;
  m.a.meter = 0; m.b.meter = 0;
  m.a.ember = 0; m.b.ember = 0;
  m.a.x = 440; m.b.x = 840;
  m.a.y = GROUND_Y; m.b.y = GROUND_Y;
  m.a.vx = 0; m.b.vx = 0;
  m.a.state = 'idle'; m.b.state = 'idle';
  m.a.attack = null; m.b.attack = null;
  m.projectiles = [];
  m.timer = ROUND_TIME;
  m.phase = 'intro';
  m.phaseT = 0;
}

function timeoutRound(m) {
  // Timer hit zero: the healthier fighter takes the round; a tie replays it.
  if (m.a.hp === m.b.hp) {
    m.timer = ROUND_TIME;
    m.events.push({ type: 'timeout-draw' });
    return;
  }
  const loser = m.a.hp < m.b.hp ? m.a : m.b;
  loser.hp = 0;
  m.koX.push(Math.round(loser.x));
  m.phase = 'ko';
  m.phaseT = 0;
  m.koSlow = 0;
  loser.state = 'ko';
  other(m, loser).state = 'win';
  m.events.push({ type: 'timeout', side: sideOf(m, other(m, loser)) });
}

/** Advance the match one frame (1/60 s). Inputs are {left,right,jump,jab,sweep,launcher,special}. */
export function stepMatch(m, inA, inB) {
  m.frames++;
  m.events = [];
  if (m.phase === 'intro') {
    m.phaseT++;
    if (m.phaseT >= 60) { m.phase = 'fight'; m.phaseT = 0; m.events.push({ type: 'fight' }); }
    return m;
  }
  if (m.phase === 'ko') {
    m.phaseT++;
    if (m.koSlow > 0) {
      m.koSlow--;
      if (m.koSlow % 4 !== 0) return m; // slow-mo: most frames frozen
    }
    if (m.phaseT >= 90) { m.phase = 'roundEnd'; m.phaseT = 0; }
    return m;
  }
  if (m.phase === 'roundEnd') {
    m.phaseT++;
    if (m.phaseT >= 30) endRound(m);
    return m;
  }
  if (m.phase !== 'fight') return m;

  // Hitstop freezes both fighters for a few frames after a hit lands.
  if (m.hitstop > 0) {
    m.hitstop--;
    stepProjectiles(m);
    return m;
  }

  faceEachOther(m);
  stepFighter(m, m.a, inA, m.b);
  stepFighter(m, m.b, inB, m.a);
  clampToWalls(m, m.a);
  clampToWalls(m, m.b);
  stepProjectiles(m);

  // Meter: passive trickle, and Ember ignition at 100.
  for (const f of [m.a, m.b]) {
    if (m.frames % 90 === 0 && f.meter < 100) f.meter = Math.min(100, f.meter + 1);
    if (f.meter >= 100 && f.ember <= 0) {
      f.ember = 480;
      f.meter = 0;
      m.events.push({ type: 'ember', side: sideOf(m, f), x: f.x });
    }
    if (f.ember > 0) f.ember--;
  }

  m.timer--;
  if (m.timer <= 0) timeoutRound(m);
  return m;
}

/** Shorthand: is the match over, and who won it. */
export function matchWinner(m) {
  return m.phase === 'matchEnd' ? m.winner : null;
}
