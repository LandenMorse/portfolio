// Background music and effects. Nothing is fetched until the visitor turns
// sound on. Clips are made by scripts/retro-audio.mjs.
const LOOP = 21.27583; // seconds in one pass of the music; both ends are silent, so it joins cleanly
const VOICE = { // what each exhibit sounds like: [clip, volume, delay]
  education: [['education', 0.4, 0.5]], johncad: [['printer', 0.22, 0.6]], 'wobble-town': [['hover', 0.5, 0.5], ['hover', 0.5, 0.68], ['hover', 0.5, 0.8]],
  'h2o-hackathon': [['chest', 0.5, 0.3], ['coins', 0.5, 1.1]], freelance: [['typing', 0.5, 0.6]], 'stem-rap': [['dolphin', 0.35, 0.5]],
  teaching: [['growl', 0.4, 0.7]], skills: [['skills', 0.45, 0.5]], leadership: [['serpent', 0.35, 0.7]], contact: [['cork', 0.7, 0.8]],
};
let ctx, master, music, muffle, clips = {}, wanted = false, voices = [], timers = [], here = null;

const audible = () => wanted && !document.hidden && document.documentElement.classList.contains('tank');

async function load() {
  ctx = new AudioContext();
  master = new GainNode(ctx, { gain: 0 }); master.connect(ctx.destination);
  const names = ['music', 'tank', 'splash', 'bubble1', 'bubble2', 'bubble3', 'tick', 'tock', 'whale', ...new Set(Object.values(VOICE).flat().map((v) => v[0]))];
  await Promise.all(names.map(async (n) => {
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}audio/${n}.mp3`);
      if (r.ok) clips[n] = await ctx.decodeAudioData(await r.arrayBuffer());
    } catch (e) { console.warn(`Sound "${n}" is unavailable`, e); } // the rest still play
  }));
  muffle = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 9000 }); muffle.connect(master);
  if (clips.music) {
    music = new AudioBufferSourceNode(ctx, { buffer: clips.music, loop: true, loopStart: 0.06, loopEnd: 0.06 + LOOP });
    music.connect(new GainNode(ctx, { gain: 0.5 })).connect(muffle); music.start();
  }
  if (clips.tank) {
    const t = new AudioBufferSourceNode(ctx, { buffer: clips.tank, loop: true });
    t.connect(new GainNode(ctx, { gain: 0.09 })).connect(master); t.start();
  }
  setInterval(() => { // a distant humpback now and then, and the bass clock while you look at it
    if (Math.random() < 1 / 40) play('whale', 0.16);
    if (here === 'billy-bass') play(Math.floor(Date.now() / 1000) % 2 ? 'tick' : 'tock', 0.5);
  }, 1000);
}

function play(name, volume = 1, delay = 0, rate = 1) {
  if (!clips[name] || !audible() || ctx.state !== 'running') return null;
  const s = new AudioBufferSourceNode(ctx, { buffer: clips[name], playbackRate: rate }), g = new GainNode(ctx, { gain: volume });
  s.connect(g).connect(master); s.start(ctx.currentTime + delay);
  return { s, g };
}

export const hover = () => play('hover', 0.18, 0, 0.9 + Math.random() * 0.4);
export function bubble(n = 3) {
  for (let i = 0; i < n; i++) play(`bubble${1 + Math.floor(Math.random() * 3)}`, 0.4, i * 0.09 + Math.random() * 0.05, 0.8 + Math.random() * 0.7);
}

/** Splash, duck the music underwater for a moment, then let the exhibit speak. id null = back to the reef. */
export function dive(id) {
  here = id;
  for (const v of voices) if (v) { v.g.gain.setTargetAtTime(0, ctx.currentTime, 0.06); v.s.stop(ctx.currentTime + 0.4); }
  voices = [];
  if (!audible() || !muffle) return;
  play('splash', id ? 0.55 : 0.3, 0, id ? 1 : 0.75);
  const t = ctx.currentTime, f = muffle.frequency;
  f.cancelScheduledValues(t); f.setTargetAtTime(500, t, 0.05); f.setTargetAtTime(9000, t + 0.7, 0.5);
  voices = (VOICE[id] ?? []).map((v) => play(...v));
}

function apply() {
  if (!ctx) return;
  timers.forEach(clearTimeout); timers = [];
  if (audible()) { ctx.resume(); master.gain.setTargetAtTime(0.8, ctx.currentTime, 0.3); } else {
    master.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    timers.push(setTimeout(() => ctx.suspend(), 300));
  }
}
export async function setSound(on) {
  wanted = on;
  const loading = on && !ctx ? load() : null; // the context must be created inside the click
  apply();
  await loading;
}
document.addEventListener('visibilitychange', apply);
new MutationObserver(apply).observe(document.documentElement, { attributeFilter: ['class'] }); // text version is silent
if (import.meta.env.DEV) window.tankAudio = { get state() { return { ctx: ctx?.state, clips: Object.fromEntries(Object.entries(clips).map(([k, b]) => [k, +b.duration.toFixed(2)])), voices: voices.length, gain: master?.gain.value }; }, get master() { return master; }, get ctx() { return ctx; } };
