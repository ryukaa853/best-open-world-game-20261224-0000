// audio.js — procedural WebAudio: soft wind-and-strings ambience plus
// synthesized effects. No audio files; everything is generated live.
let ctx = null;
let master = null;
let ambienceTimer = null;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    startAmbience();
  } catch { ctx = null; }
}

function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, vol, filterFreq, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass'; filter.frequency.value = filterFreq; filter.Q.value = 0.8;
  const gain = ctx.createGain(); gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(master);
  src.start(t0);
}

// A slow pentatonic harp figure over a low drone: the Vale at rest.
const SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33];
let step = 0;
function startAmbience() {
  tone(130.81, 6, 'triangle', 0.05);
  ambienceTimer = setInterval(() => {
    if (!ctx || ctx.state !== 'running') return;
    const note = SCALE[(step * 3 + Math.floor(step / 4)) % SCALE.length];
    tone(note, 2.4, 'triangle', 0.055);
    if (step % 8 === 0) tone(98, 7, 'sine', 0.045);
    step++;
  }, 1450);
}

export const sfx = {
  swing() { noiseBurst(0.14, 0.16, 1800); },
  hit() { noiseBurst(0.1, 0.22, 700); tone(160, 0.12, 'square', 0.08, 70); },
  hurt() { tone(220, 0.22, 'sawtooth', 0.12, 110); },
  fireball() { noiseBurst(0.35, 0.2, 500); tone(320, 0.35, 'sawtooth', 0.06, 90); },
  explosion() { noiseBurst(0.5, 0.35, 220); tone(80, 0.5, 'sine', 0.3, 34); },
  pickup() { tone(880, 0.14, 'sine', 0.14); tone(1318, 0.22, 'sine', 0.12, null, 0.08); },
  coin() { tone(1568, 0.1, 'square', 0.06); tone(2093, 0.18, 'square', 0.05, null, 0.06); },
  potion() { tone(520, 0.3, 'sine', 0.14, 780); },
  levelUp() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.5, 'triangle', 0.16, null, i * 0.11)); },
  questDone() { [392, 523, 659, 784].forEach((f, i) => tone(f, 0.7, 'triangle', 0.15, null, i * 0.13)); },
  beacon() { tone(196, 1.6, 'sine', 0.2); tone(294, 1.6, 'sine', 0.14, null, 0.15); tone(392, 1.8, 'triangle', 0.12, null, 0.3); },
  roar() { tone(90, 1.1, 'sawtooth', 0.28, 55); noiseBurst(1.0, 0.25, 300); },
  dash() { noiseBurst(0.18, 0.12, 2400); },
  talk() { tone(660, 0.09, 'sine', 0.08); },
  victory() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 1.1, 'triangle', 0.17, null, i * 0.16)); },
  death() { tone(330, 1.2, 'triangle', 0.16, 82); },
};
