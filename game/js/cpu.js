// game/js/cpu.js — EMBER FIST v5: the computer opponents.
// One job: turn a match state into an input each frame. Three policies, one
// per kit style, plus the Training Dummy (which mostly stands there and
// takes it — that is the point). The policies are deliberately simple and
// readable: approach or retreat to a preferred range, then throw the move
// that fits the range. A policy never reads the rival's hidden state, only
// positions, states and the timer — the same information a human sees.
//
// The v4 lesson, kept: the zoner retreats and the rushdown chases, so a
// CPU-vs-CPU match drifts to the wall. v5's answer is the engine's
// wall-bounce (combat.js), NOT a policy rewrite — a hold-ground policy was
// tried in v4 and broke the balance (mid 0.34, far 0.00).

import { mulberry32 } from './seed.js';

function blank() {
  return { left: false, right: false, jump: false, jab: false, sweep: false, launcher: false, special: false };
}

function toward(me, foe) {
  const inp = blank();
  if (foe.x > me.x) inp.right = true; else inp.left = true;
  return inp;
}

function away(me, foe) {
  const inp = blank();
  if (foe.x > me.x) inp.left = true; else inp.right = true;
  return inp;
}

function inRange(me, foe, d) { return Math.abs(foe.x - me.x) <= d; }

/** The rushdown policy (KAIRO): close the gap, jab and sweep up close, throw a fireball from mid-range, jump in sometimes. */
function rushPolicy(m, me, foe, rng) {
  const dist = Math.abs(foe.x - me.x);
  const inp = blank();
  if (me.state === 'attack' || me.hitstun > 0 || me.state === 'knockdown' || me.state === 'launched') return inp;
  if (dist > 240) {
    Object.assign(inp, toward(me, foe));
    if (dist > 380 && dist < 520 && me.meter >= me.kit.fireball.cost && rng() < 0.02) inp.special = true;
    if (rng() < 0.004) inp.jump = true;
    return inp;
  }
  if (dist > 90) {
    Object.assign(inp, toward(me, foe));
    if (rng() < 0.03) inp.special = true; // fireball to cover the approach
    // At sweep range, hop forward over the low attack instead of walking
    // into it — the jump keeps its forward momentum, so it closes distance.
    if (dist < 200 && rushJumpIn(rng)) { inp.jump = true; }
    // A charging grappler is tripped by a sweep — but only in sweep range,
    // so at mid-range jump over the charge instead.
    if (foe.attack && foe.attack.name === 'charge' && dist < 200 && rng() < 0.5) {
      inp.jump = true; inp.left = false; inp.right = false;
    }
    // Respect a grappler's grab: outside his throw range, poke with
    // fireballs and jump-ins instead of walking into the grab.
    if (foe.kit.grab && dist < 160) {
      if (me.meter >= me.kit.fireball.cost && rng() < 0.08) { inp.special = true; inp.left = false; inp.right = false; return inp; }
      if (rng() < 0.1) { inp.jump = true; return inp; }
      inp.left = false; inp.right = false; // hold position, do not walk in
      return inp;
    }
    return inp;
  }
  // In range: a charging grappler is tripped by a sweep (low beats armour).
  if (foe.attack && foe.attack.name === 'charge' && rng() < 0.6) {
    inp.sweep = true;
    return inp;
  }
  // In range: mix jab, sweep and launcher; jump in over a sweep sometimes.
  const r = rng();
  if (foe.y < 380 && r < 0.10) inp.launcher = true; // anti-air
  else if (r < 0.45) inp.jab = true;
  else if (r < 0.62) inp.sweep = true;
  else if (r < 0.70) inp.special = true;
  else if (r < 0.74) inp.jump = true;
  else Object.assign(inp, toward(me, foe));
  return inp;
}

// Jump-in: when the rival is at sweep range, hop over the low attack.
function rushJumpIn(rng) {
  return rng() < 0.03;
}

/** The zoner policy (SENKA): hold ~400px, throw fireballs, keep the rival
 *  out with the long sweep, launcher on jump-ins. The sweep is the keep-out
 *  tool: at 90-150px it outranges every jab, knocks down, and buys space.
 *  She holds a preferred range instead of running to the wall — backing up
 *  only while the rival is inside 350px, closing back in past 450px. */
function zonePolicy(m, me, foe, rng) {
  const dist = Math.abs(foe.x - me.x);
  const inp = blank();
  if (me.state === 'attack' || me.hitstun > 0 || me.state === 'knockdown' || me.state === 'launched') return inp;
  // Anti-air: launcher on a jump-in inside 200px.
  if (foe.y < 380 && dist < 200 && rng() < 0.6) { inp.launcher = true; return inp; }
  // Cornered: never retreat into the wall — hop over the rival to switch
  // sides and escape the corner instead. (Fighters have no pushbox, so a
  // forward jump crosses over.) This is what stops a grappler pinning the
  // zoner at the wall and grabbing her there.
  const cornered = (me.x < 170 || me.x > 1110) && dist < 220;
  if (cornered && rng() < 0.5) {
    inp.jump = true;
    Object.assign(inp, toward(me, foe));
    return inp;
  }
  // Block: when the rival is close and attacking, hold away to guard. The
  // threat gate means this blocks while he threatens and walks her back
  // otherwise — either way it breaks a jab-lock and banks meter. But never
  // block a charge (it chips 3 through a block and closes the distance) or
  // a grab (unblockable) — sweep the charge's wind-up instead.
  if (dist < 130 && foe.state === 'attack'
      && !(foe.attack && (foe.attack.name === 'charge' || foe.attack.name === 'grab'))
      && rng() < 0.5) {
    Object.assign(inp, away(me, foe));
    return inp;
  }
  // Keep-out: sweep when the rival is at sweep range, just outside jab range.
  // The sweep is the zoner's wall — frequent enough to punish approaches,
  // rare enough that a jump-in or a charge can still get through.
  if (dist > 70 && dist < 140 && rng() < 0.4) { inp.sweep = true; return inp; }
  // Too close: sweep to knock down, jab to stuff a grab (her 7f jab beats
  // a grappler's 12f grab clean), or back off. The jab is the anti-grappler
  // tool — she fights at close range instead of retreating into the wall,
  // because a retreat just lets the grappler chase her into the corner.
  if (dist < 90) {
    const r = rng();
    if (r < 0.3) inp.sweep = true;
    else if (r < 0.6) inp.jab = true;
    else Object.assign(inp, away(me, foe));
    return inp;
  }
  // Preferred range 300-500px: fireball when affordable, hold the range.
  // The fireball is the zoner's main damage — she throws it often enough
  // that a grappler pays real HP to walk in. Her orb crosses the whole
  // arena, so at long range she throws it instead of walking in: closing
  // the distance is the grappler's job, not hers.
  if (dist < 300) { Object.assign(inp, away(me, foe)); return inp; }
  if (dist > 500) {
    if (me.meter >= me.kit.fireball.cost && rng() < 0.4) { inp.special = true; return inp; }
    Object.assign(inp, toward(me, foe));
    return inp;
  }
  if (me.meter >= me.kit.fireball.cost && rng() < 0.25) { inp.special = true; return inp; }
  if (rng() < 0.3) inp.jab = true;
  return inp;
}

/** The grappler policy (ROKU): walk in behind the occasional charge, block, then grab at 92px.
 *  The charge is the answer to zoning and sweep keep-outs: it is armoured
 *  from frame 0, so it plows through a sweep or a fireball and carries him
 *  in. He charges often at range and through the sweep band, and grabs
 *  once he is in. */
function grapplePolicy(m, me, foe, rng) {
  const dist = Math.abs(foe.x - me.x);
  const inp = blank();
  if (me.state === 'attack' || me.hitstun > 0 || me.state === 'knockdown' || me.state === 'launched') return inp;
  // Anti-air: launcher on a jump-in inside 150px.
  if (foe.y < 380 && dist < 150 && rng() < 0.25) { inp.launcher = true; return inp; }
  // A fireball stops the charge cold, so hop over an incoming orb instead
  // of charging into it — but only sometimes (40%): jumping over an orb
  // still takes the hit (fireballs catch jumping fighters), so it is a
  // trade, not a free dodge. The rest of the time he blocks it (1 chip)
  // and holds his ground, which is what lets the zoner keep him out.
  for (const p of m.projectiles) {
    if (p.owner === me) continue;
    const closing = (p.vx > 0 && p.x < me.x) || (p.vx < 0 && p.x > me.x);
    if (closing && Math.abs(p.x - me.x) < 260 && rng() < 0.7) {
      inp.jump = true;
      Object.assign(inp, toward(me, foe));
      return inp;
    }
  }
  if (dist <= 118) {
    const r = rng();
    if (r < 0.5) inp.special = true; // grab (or charge if somehow out of grab range)
    else if (r < 0.68) inp.jab = true;
    else if (r < 0.78) inp.sweep = true;
    else if (foe.attack) { /* hold ground and eat it with armour on charge */ }
    return inp;
  }
  // Sweep band (90-200px): charge through the sweep — armour eats jabs and
  // fireballs, but a sweep or launcher trips the charge, so it is a risk.
  // Or hop over the low sweep: sweeps cannot hit an airborne fighter.
  if (dist <= 200 && dist > 90) {
    const r = rng();
    // Hop forward over the low sweep: the jump keeps its forward momentum,
    // so it closes distance while the sweep whiffs underneath.
    if (r < 0.12) { inp.jump = true; Object.assign(inp, toward(me, foe)); return inp; }
    if (r < 0.37) { inp.special = true; return inp; }
  }
  // Long range: charge sometimes to close through zoning, else walk in.
  // The charge is the grappler's fast approach, but it is a risk — a
  // fireball stops it cold — so he does not spam it from full screen.
  if (dist > 320 && rng() < 0.1) { inp.special = true; return inp; }
  Object.assign(inp, toward(me, foe));
  if (foe.attack && rng() < 0.3) { inp.left = false; inp.right = false; } // pause, let it whiff
  return inp;
}

/** The Training Dummy: stands still. It never attacks, never blocks, never walks. */
function dummyPolicy() {
  return blank();
}

const POLICIES = { rush: rushPolicy, zone: zonePolicy, grapple: grapplePolicy, dummy: dummyPolicy };

/** Make a CPU driver: holds its own rng so a seeded match stays deterministic. */
export function makeCpu(style, seed = 1) {
  const rng = mulberry32(seed);
  const fn = POLICIES[style] || rushPolicy;
  return (m, me, foe) => fn(m, me, foe, rng);
}

/** A CPU that only walks toward the centre and does nothing else (for drills). */
export function makeIdleCpu() {
  return () => blank();
}
