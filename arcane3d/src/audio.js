// Tiny WebAudio synth: no asset downloads, all effects generated on the fly.
let ctx = null;
let master = null;
let enabled = true;
let musicTimer = null;
let musicStep = 0;

const VOL = 0.5;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = enabled ? VOL : 0;
  master.connect(ctx.destination);
  startMusic();
}

export function isAudioOn() { return enabled; }

export function toggleAudio() {
  enabled = !enabled;
  if (master) master.gain.setTargetAtTime(enabled ? VOL : 0, ctx.currentTime, 0.05);
  return enabled;
}

function tone(freq, dur, type = 'sine', gain = 0.2, slideTo = null, delay = 0) {
  if (!ctx || !enabled) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.02);
}

function noise(dur, gain = 0.2, hp = 600, lp = 6000, delay = 0) {
  if (!ctx || !enabled) return;
  const t = ctx.currentTime + delay;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = (hp + lp) / 2; f.Q.value = 0.8;
  const g = ctx.createGain(); g.gain.value = gain;
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(master);
  src.start(t);
}

export const sfx = {
  arrow() { tone(640, 0.1, 'triangle', 0.075, 1200); },
  fire() { noise(0.28, 0.12, 300, 1800); tone(180, 0.24, 'sawtooth', 0.05, 60); },
  ice() { tone(1050, 0.22, 'sine', 0.07, 620); noise(0.14, 0.06, 2400, 7000); },
  bolt() { noise(0.16, 0.13, 1200, 9000); tone(220, 0.14, 'square', 0.05, 90); },
  earth() { noise(0.36, 0.15, 90, 600); tone(90, 0.34, 'triangle', 0.1, 42); },
  heal() { tone(520, 0.35, 'sine', 0.09, 880); tone(780, 0.4, 'sine', 0.05, 1170, 0.06); },
  hit() { noise(0.07, 0.1, 800, 3200); },
  crit() { noise(0.12, 0.14, 1200, 7000); tone(900, 0.16, 'triangle', 0.08, 320); },
  kill() { tone(320, 0.16, 'square', 0.05, 120); noise(0.12, 0.07, 260, 1400); },
  hurt() { tone(150, 0.2, 'sawtooth', 0.1, 70); noise(0.1, 0.08, 150, 900); },
  level() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.32, 'triangle', 0.1, null, i * 0.09)); },
  gold() { tone(1180, 0.08, 'triangle', 0.09, 1560); tone(1560, 0.1, 'sine', 0.06, null, 0.06); },
  teleport() { tone(300, 0.26, 'sine', 0.09, 1400); noise(0.14, 0.05, 800, 5000); },
  boss() { tone(80, 0.9, 'sawtooth', 0.11, 55); tone(120, 0.8, 'triangle', 0.07, 80, 0.1); },
  bossCast() { tone(200, 0.5, 'square', 0.05, 420); },
  death() { tone(220, 0.9, 'sawtooth', 0.1, 50); },
  potion() { tone(420, 0.2, 'sine', 0.08, 700); },
  circle() { [262, 330, 392, 523, 659, 784, 1047, 1568].forEach((f, i) => {
    tone(f, 0.5, 'triangle', 0.09, null, i * 0.1); tone(f * 2, 0.2, 'square', 0.025, null, i * 0.1); }); },
  err() { tone(180, 0.14, 'square', 0.06, 120); },
};

// slow, sparse dungeon drone so the tower feels alive
function startMusic() {
  if (!ctx || musicTimer) return;
  const bass = [55, 55, 65.4, 49];
  const lead = [220, 261.6, 293.7, 261.6, 196, 220, 261.6, 329.6];
  musicTimer = setInterval(() => {
    if (!enabled || !ctx) return;
    const step = musicStep++;
    if (step % 8 === 0) tone(bass[(step / 8) % 4], 2.6, 'sine', 0.035);
    if (step % 2 === 0) {
      const n = lead[(step / 2) % lead.length];
      tone(n, 1.1, 'triangle', 0.018, null, 0);
      tone(n * 2, 0.9, 'sine', 0.008, null, 0.02);
    }
    if (step % 16 === 7) tone(880, 0.8, 'sine', 0.012, 1320, 0);
  }, 720);
}
