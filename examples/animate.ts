// Renders the piece once per frame with T going from 0 to 1, several frames
// at a time, then joins the frames into a movie with ffmpeg.
//
//   FRAMES=36 FPS=12 SIZE=480 JOBS=8 NAME=turn node examples/animate.ts
//   PIECE=colonies-grown.ts PICK=b MODE=together FRAMES=360 FPS=24 SIZE=550 NAME=dish-b node examples/animate.ts
//
// What T drives is decided in examples/nested.ts. Other options for the
// piece (HEAL=0, SWELL, APEX) pass straight through.

import { spawn } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FRAMES = Number(process.env.FRAMES ?? 36);
const FPS = Number(process.env.FPS ?? 12);
const SIZE = Number(process.env.SIZE ?? 480);
const JOBS = Number(process.env.JOBS ?? 8);
const NAME = process.env.NAME ?? 'movie';
// Which piece to animate, and which stretch of its time to cover: T0=0 T1=1 is
// the whole loop; a short stretch at the full movie's pace tests smoothness.
const PIECE = process.env.PIECE ?? 'nested.ts';
const T0 = Number(process.env.T0 ?? 0);
const T1 = Number(process.env.T1 ?? 1);

const piece = fileURLToPath(new URL(`./${PIECE}`, import.meta.url));
const dir = fileURLToPath(new URL(`../out/frames-${NAME}/`, import.meta.url));
const movie = fileURLToPath(new URL(`../out/${NAME}.mp4`, import.meta.url));
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });

const run = (cmd: string, args: string[], env: Record<string, string> = {}): Promise<void> =>
  new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { env: { ...process.env, ...env }, stdio: ['ignore', 'ignore', 'inherit'] });
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exited with ${code}`))));
  });

const t0 = Date.now();
let next = 0;
let done = 0;
const worker = async (): Promise<void> => {
  while (next < FRAMES) {
    const k = next++;
    const out = `${dir}f${String(k).padStart(4, '0')}.png`;
    // T stops one frame short of 1 so the last frame leads back into the first.
    await run(process.execPath, ['--no-warnings', piece], { T: String(T0 + ((T1 - T0) * k) / FRAMES), OUT: out, SIZE: String(SIZE) });
    done++;
    console.log(`frame ${done}/${FRAMES} at ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
};
await Promise.all(Array.from({ length: Math.min(JOBS, FRAMES) }, worker));

await run('ffmpeg', [
  '-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', `${dir}f%04d.png`,
  '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '16', movie,
]);
console.log(`wrote ${movie} in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
