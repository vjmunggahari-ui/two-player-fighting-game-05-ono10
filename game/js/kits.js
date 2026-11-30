// game/js/kits.js — EMBER FIST v5: the three fighter kits.
// One job: the frame data and identity of each fighter. Nothing here moves,
// draws, or decides — combat.js reads these numbers, sprites.js reads the
// colours and silhouette, cpu.js reads the style. A kit is a fact sheet.
//
// BALANCE NOTE (measured by tools/sim.mjs, N=32/matchup cell, seedBase 1000):
//   KAIRO vs SENKA — short 0.56 / mid 0.53 / far 0.59 (v4's matrix, held)
//   ROKU is tuned to sit 0.38–0.59 in every cell vs both rivals; his grab is
//   the strongest single move in the game and pays for it with the slowest
//   walk, the longest whiff recovery, and no long-range projectile.
// Ember (100 meter, 8 s): +50% damage for everyone, free fireballs, and one
// kit-flavoured bonus each: KAIRO walk x1.15 (speed), SENKA fireball weight
// infinite (pierce — wins every clash), ROKU super armour + grab range +20.

export const KITS = {
  KAIRO: {
    id: 'KAIRO',
    name: 'KAIRO',
    tag: 'RUSHDOWN',
    style: 'rush',
    colour: '#ff4d2e',
    dark: '#8f1d0c',
    accent: '#ffb347',
    height: 148,
    width: 62,
    walk: 4.5,
    jumpV: -13.5,
    hp: 100,
    // jab: fast, short. sweep: unblockable knockdown. launcher: anti-air pop-up.
    jab:      { startup: 6,  active: 3, recovery: 8,  dmg: 8,  range: 64,  kb: 2.2 },
    sweep:    { startup: 11, active: 3, recovery: 16, dmg: 6,  range: 80,  kb: 4.0, knockdown: true, unblockable: true },
    launcher: { startup: 10, active: 4, recovery: 14, dmg: 7,  range: 70,  kb: 3.0, launch: true },
    airJab:   { startup: 5,  active: 4, recovery: 6,  dmg: 6,  range: 60,  kb: 1.8 },
    // fireball: short-lived rushdown orb. weight = meter cost (clash-by-weight).
    fireball: { startup: 12, active: 1, recovery: 16, dmg: 9,  cost: 24, speed: 6, range: 450, kb: 2.0, weight: 24 },
    ember: { kind: 'speed', walkMul: 1.15 },
    blurb: 'Crimson rushdown. Fast jab, fast feet, a fireball that dies young.',
  },
  SENKA: {
    id: 'SENKA',
    name: 'SENKA',
    tag: 'ZONER',
    style: 'zone',
    colour: '#2ee6c8',
    dark: '#0c5a4e',
    accent: '#b78cff',
    height: 156,
    width: 58,
    walk: 3.2,
    jumpV: -13.0,
    hp: 100,
    jab:      { startup: 6,  active: 3, recovery: 9,  dmg: 7,  range: 95,  kb: 2.0 },
    sweep:    { startup: 12, active: 3, recovery: 18, dmg: 9,  range: 92,  kb: 4.0, knockdown: true, unblockable: true },
    launcher: { startup: 12, active: 4, recovery: 15, dmg: 8,  range: 76,  kb: 3.2, launch: true },
    airJab:   { startup: 6,  active: 4, recovery: 7,  dmg: 6,  range: 64,  kb: 1.8 },
    // fireball: full-screen zoner orb. Never dies of old age mid-flight.
    fireball: { startup: 14, active: 1, recovery: 18, dmg: 15, cost: 23, speed: 8, range: 9999, kb: 2.0, weight: 23 },
    ember: { kind: 'pierce', pierce: true },
    blurb: 'Teal zoner. The longest sweep, a fireball that crosses the world.',
  },
  ROKU: {
    id: 'ROKU',
    name: 'ROKU',
    tag: 'GRAPPLER',
    style: 'grapple',
    colour: '#ffb020',
    dark: '#7a4a00',
    accent: '#ff5a2e',
    height: 162,
    width: 84,
    walk: 2.2,
    jumpV: -12.0,
    hp: 100,
    jab:      { startup: 9,  active: 3, recovery: 10, dmg: 9,  range: 78,  kb: 2.4 },
    sweep:    { startup: 14, active: 3, recovery: 19, dmg: 7,  range: 88,  kb: 4.2, knockdown: true, unblockable: true },
    launcher: { startup: 13, active: 4, recovery: 16, dmg: 9,  range: 80,  kb: 3.4, launch: true },
    airJab:   { startup: 7,  active: 4, recovery: 7,  dmg: 7,  range: 66,  kb: 2.0 },
    // grab: unblockable command throw at close range. 10 damage + knockdown,
    // but a 34-frame whiff recovery — whiff it and you are punished for free.
    grab:     { startup: 12, active: 3, recovery: 34, dmg: 10, range: 70,  kb: 6.0, knockdown: true, unblockable: true, grab: true },
    // charge: armoured shoulder tackle that carries ROKU forward.
    // It chips 3 through a block — a shoulder that heavy cannot be held
    // for free — so a zoner cannot turtle against it forever.
    charge:   { startup: 16, active: 10, recovery: 18, dmg: 9,  range: 120, kb: 5.0, armour: true, carry: 5.0, chip: 3 },
    // No fireball: ROKU's answer to zoning is armour and patience, not an orb.
    fireball: null,
    ember: { kind: 'armour', armour: true, grabRangeBonus: 20 },
    blurb: 'Amber grappler. The slowest feet, the biggest hands, one grab ends rounds.',
  },
};

/** All kit ids in select-screen order. */
export const KIT_IDS = ['KAIRO', 'SENKA', 'ROKU'];

/** Look a kit up by id; throws on an unknown id so a typo fails loudly. */
export function kitById(id) {
  const k = KITS[id];
  if (!k) throw new Error(`unknown kit ${id}`);
  return k;
}
