// Tiny WebAudio synth: engine hum, ring chime, landing thud, crash. No assets.
let ctx = null, engine = null, engineGain = null;
export function startAudio() {
  if (ctx) { ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    engine = ctx.createOscillator(); engine.type = 'sawtooth';
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0.0;
    engine.connect(filter).connect(engineGain).connect(ctx.destination);
    engine.start();
  } catch { ctx = null; }
}
export function engineSound(throttle, flying) {
  if (!ctx || !engine) return;
  engine.frequency.value = 55 + throttle * 95;
  engineGain.gain.value = flying ? 0.018 + throttle * 0.03 : 0;
}
function tone(freq, dur, type = 'sine', vol = 0.12, slide = 0) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), ctx.currentTime + dur);
  g.gain.setValueAtTime(vol, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + dur);
}
export const chime = () => { tone(880, 0.35); setTimeout(() => tone(1318, 0.45), 90); };
export const thud = () => tone(90, 0.4, 'sine', 0.22, -50);
export const crashSound = () => { tone(160, 0.8, 'sawtooth', 0.18, -130); tone(60, 0.9, 'square', 0.14, -30); };
export const fanfare = () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.5), i * 140));
