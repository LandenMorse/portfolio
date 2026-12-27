// Synthesised tank ambience: filtered rumble plus occasional bubble blips.
let ctx, gain, timer;
function start() {
  ctx = new AudioContext();
  gain = ctx.createGain(); gain.gain.value = 0; gain.connect(ctx.destination);
  const buf = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let b = 0;
  for (let i = 0; i < d.length; i++) { b = (b + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = b * 3; }
  const src = new AudioBufferSourceNode(ctx, { buffer: buf, loop: true });
  src.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 420 })).connect(gain);
  src.start();
}
export function blip(n = 3) {
  if (!ctx || ctx.state !== 'running') return;
  for (let i = 0; i < n; i++) {
    const t = ctx.currentTime + i * 0.07 + Math.random() * 0.05, f = 260 + Math.random() * 500;
    const o = new OscillatorNode(ctx, { frequency: f }), g = new GainNode(ctx, { gain: 0 });
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 2.3, t + 0.09);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.22, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    o.connect(g).connect(gain); o.start(t); o.stop(t + 0.13);
  }
}
export function setSound(on) {
  if (on && !ctx) start();
  if (!ctx) return;
  clearInterval(timer);
  if (on) {
    ctx.resume(); gain.gain.setTargetAtTime(0.6, ctx.currentTime, 0.4);
    timer = setInterval(() => Math.random() < 0.5 && blip(1 + Math.floor(Math.random() * 4)), 1400);
  } else { gain.gain.setTargetAtTime(0, ctx.currentTime, 0.1); setTimeout(() => ctx.suspend(), 400); }
}
