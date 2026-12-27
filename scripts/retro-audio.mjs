// Crunches source recordings into turn-of-the-century web audio: mono, low sample
// rate, 8-bit, low bitrate. Sources are listed in public/audio/CREDITS.md.
//   FFMPEG=path/to/ffmpeg node scripts/retro-audio.mjs <folder of originals>
import { execFile } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import { promisify } from 'node:util';

const run = promisify(execFile), ff = process.env.FFMPEG || 'ffmpeg', src = process.argv[2], out = 'public/audio';
mkdirSync(out, { recursive: true });
// name: [file(s), start, length, extra filters]
const clips = {
  music: ['homebrew.mp3', 0, 21.6], // the file is one 21.276 s loop played five times
  splash: ['splash.wav', 0, 0.6],
  bubble1: ['bub1.wav', 0, 0.32], bubble2: ['bub2.wav', 0, 0.44], bubble3: ['bub3.wav', 0, 0.41],
  tank: ['bubloop.wav', 0, 6.76],
  hover: ['pop1.wav', 0, 0.1], cork: ['pop5.wav', 0, 0.42],
  education: ['fanfare.wav', 0, 3.1],
  chest: ['chest.wav', 0, 2.5], coins: ['coins.ogg', 0, 1.7],
  tick: ['tick.wav', 0, 0.3], tock: ['tick2.wav', 0, 0.12],
  typing: ['human_vel-003.wav', 0, 2.8],
  dolphin: ['dolphin.mp3', 0, 3.4, 'highpass=f=900'],
  growl: ['growl.mp3', 0, 1.01], serpent: ['snarl.ogg', 2.4, 1.9],
  skills: ['positive.ogg', 0, 1.29],
  whale: ['humpback.mp3', 37, 7],
  // stepper motors: square waves hopping between speeds
  printer: ["aevalsrc='0.4*sgn(sin(2*PI*t*(220+110*mod(floor(t*7)*3,5))))*(0.6+0.4*sgn(sin(2*PI*t*7)))':s=22050:d=2.2", 0, 2.2, 'lowpass=f=2600'],
};
await Promise.all(Object.entries(clips).map(async ([name, [file, ss, len, fx]]) => {
  const music = name === 'music', rate = music ? 22050 : 16000;
  const input = file.startsWith('aevalsrc') ? ['-f', 'lavfi', '-i', file] : ['-ss', ss, '-t', len, '-i', `${src}/${file}`];
  const shape = ['aformat=channel_layouts=mono', fx, 'highpass=f=60', `lowpass=f=${rate * 0.42}`, `aresample=${rate}`].filter(Boolean).join(',');
  const { stderr } = await run(ff, ['-hide_banner', ...input, '-af', `${shape},volumedetect`, '-f', 'null', '-']);
  const gain = -1.5 - parseFloat(stderr.match(/max_volume: (\S+)/)[1]);
  const fades = music || name === 'tank' ? '' : `,afade=t=out:st=${Math.max(0, len - Math.min(0.5, len / 4))}:d=${Math.min(0.5, len / 4)}`;
  await run(ff, ['-v', 'error', '-y', ...input, '-map_metadata', '-1', '-af', `${shape},volume=${gain}dB,acrusher=bits=8:mode=lin:mix=1${fades}`,
    '-ar', rate, '-c:a', 'libmp3lame', '-b:a', music ? '40k' : '32k', `${out}/${name}.mp3`]);
  console.log(name.padEnd(10), `${gain.toFixed(1)} dB`.padEnd(9), `${(statSync(`${out}/${name}.mp3`).size / 1024).toFixed(1)} KB`);
}));
