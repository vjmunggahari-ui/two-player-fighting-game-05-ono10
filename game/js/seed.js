// game/js/seed.js — EMBER FIST v5: deterministic RNG (mulberry32).
// One job: turn a numeric seed into a repeatable stream of [0, 1) values.
// The browser game and the headless sim share this file, so a seeded match
// plays out identically in both. No DOM, no Math.random anywhere in the game.

/** Make a mulberry32 generator seeded by a 32-bit integer. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [min, max] from a generator. */
export function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Pick one element of an array from a generator. */
export function randPick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}
