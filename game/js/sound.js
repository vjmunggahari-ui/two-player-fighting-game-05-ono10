// game/js/sound.js — EMBER FIST v5: WebAudio synth SFX and music.
// One job: every sound the game makes, generated, no audio files. Short
// synth blips for hits, blocks, fireballs, clashes, grabs, KOs and Ember —
// and, new in v5, a procedural music loop (minor-key bass, hats and a pluck
// lead) that starts on the first FIGHT! and runs under the match. M mutes
// everything. Nothing here loads a file, so the references gate never sees it.

export function createSound() {
  return {
    ctx: null,
    muted: false,
    musicTimer: null,
    step: 0,
  };
}

function ac(s) {
  if (!s.ctx) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      s.ctx = new AC();
    } catch {
      s.ctx = null;
    }
  }
  if (s.ctx && s.ctx.state === 'suspended') s.ctx.resume();
  return s.ctx;
}

function tone(s, freq, dur, type, vol, slideTo) {
  if (s.muted) return;
  const ctx = ac(s);
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, ctx.currentTime);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
  g.gain.setValueAtTime(vol, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  o.connect(g).connect(ctx.destination);
  o.start();
  o.stop(ctx.currentTime + dur);
}

function noise(s, dur, vol, filterFreq) {
  if (s.muted) return;
  const ctx = ac(s);
  if (!ctx) return;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = filterFreq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  src.connect(f).connect(g).connect(ctx.destination);
  src.start();
}

/** Play one engine event's sound. */
export function playEvent(s, type) {
  if (s.muted) return;
  switch (type) {
    case 'hit': tone(s, 180, 0.09, 'square', 0.16, 70); noise(s, 0.06, 0.12, 1800); break;
    case 'block': tone(s, 320, 0.05, 'square', 0.08); break;
    case 'fireball': tone(s, 520, 0.16, 'sawtooth', 0.09, 240); break;
    case 'clash': noise(s, 0.16, 0.2, 900); tone(s, 220, 0.12, 'triangle', 0.14, 110); break;
    case 'ko': tone(s, 90, 0.5, 'sawtooth', 0.22, 40); noise(s, 0.4, 0.22, 500); break;
    case 'ember': tone(s, 440, 0.3, 'triangle', 0.14, 880); break;
    case 'round': tone(s, 660, 0.12, 'triangle', 0.12); break;
    case 'fight': tone(s, 523, 0.1, 'square', 0.12); setTimeout(() => tone(s, 784, 0.16, 'square', 0.12), 110); break;
    case 'wallbounce': tone(s, 300, 0.07, 'triangle', 0.1, 180); break;
    case 'armour-hit': tone(s, 140, 0.08, 'square', 0.12, 90); break;
    default: break;
  }
}

// --- the music loop: A-minor, 132 BPM, bass + hats + pluck. -------------
// One bar = 8 eighth-notes at 132 BPM (~0.227 s each). The pattern is fixed
// and deterministic — the same bar every time, so it never distracts.

const BASS = [55, 0, 55, 0, 65.41, 0, 49, 0]; // A1 A1 C2 G1, eighth-notes
const PLUCK = [440, 0, 523.25, 0, 659.25, 0, 523.25, 0];

export function startMusic(s) {
  if (s.musicTimer || s.muted) return;
  ac(s);
  if (!s.ctx) return;
  s.step = 0;
  s.musicTimer = setInterval(() => {
    if (s.muted || !s.ctx) return;
    const i = s.step % 8;
    const bar = Math.floor(s.step / 8);
    if (BASS[i]) tone(s, BASS[i], 0.2, 'triangle', 0.11);
    if (i % 2 === 1) noise(s, 0.03, 0.05, 6000); // hats on the off-beat
    if (bar % 2 === 1 && PLUCK[i]) tone(s, PLUCK[i], 0.18, 'sine', 0.06);
    s.step++;
  }, 227);
}

export function stopMusic(s) {
  if (s.musicTimer) { clearInterval(s.musicTimer); s.musicTimer = null; }
}

export function toggleMute(s) {
  s.muted = !s.muted;
  if (s.muted) stopMusic(s);
  return s.muted;
}
