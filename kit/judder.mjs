// Look for judder in a finished video: something that should be still, but is drawn slightly differently
// every few frames. It happens when several render workers take turns and one draws an element its own way.
//   node judder.mjs <video.mp4>
// Looks at small patches, because a name that shivers barely changes the picture as a whole.
import { execFileSync } from "node:child_process";

const video = process.argv[2];
if (!video) { console.error("usage: judder.mjs <video.mp4>"); process.exit(2); }
const W = 96, H = 54, N = W * H; // patches across and down
const SEEN = 8; // a patch counts as changed from here (1 level of brightness, made 8 times stronger below)

const [a, b] = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=r_frame_rate", "-of", "csv=p=0", video]).toString().trim().split("/").map(Number);
const fps = a / (b || 1);
// How much each patch differs between every frame and the one `apart` frames later
const changes = (apart) => execFileSync("ffmpeg", ["-v", "error", "-i", video, "-filter_complex",
  `[0:v]format=gray,split[a][b];[b]trim=start_frame=${apart},setpts=PTS-STARTPTS[c];[a][c]blend=all_mode=difference:shortest=1,lut=y=min(255\\,val*8),scale=${W}:${H}:flags=area`,
  "-f", "rawvideo", "-pix_fmt", "gray", "-"], { maxBuffer: 2 ** 31 - 1 });
const next = changes(1), afterNext = changes(2);

// Odd patches: different from the frame before and the frame after, while those two match each other
const odd = new Map();
for (let f = 0; f < Math.floor(afterNext.length / N); f++) {
  const patches = new Set();
  for (let p = 0; p < N; p++) {
    const least = Math.min(next[f * N + p], next[(f + 1) * N + p]);
    if (least >= SEEN && afterNext[f * N + p] * 4 < least) patches.add(p);
  }
  if (patches.size) odd.set(f + 1, patches);
}
// Between one odd frame and the next, is the patch completely still? A zooming camera or a moving pointer is not.
const still = (f, step, p) => {
  if (step === 2) return afterNext[f * N + p] < SEEN / 2; // every other frame: the odd ones must match each other
  for (let g = f + 1; g < f + step - 1; g++) if (next[g * N + p] >= SEEN / 2) return false;
  return true;
};
// Judder keeps coming back: the same patch, at the same step, five times running, and still in between.
// A zoom or a passing pointer can look like it for a moment, but not for that long.
const TIMES = 5;
const spans = [];
for (const [f, patches] of odd) {
  let back = false;
  for (let step = 2; step <= 8 && !back; step++) {
    for (const p of patches) {
      let times = 1;
      while (times < TIMES && odd.get(f + times * step)?.has(p) && still(f + (times - 1) * step, step, p)) times++;
      if (times === TIMES) { back = [f, f + (TIMES - 1) * step]; break; }
    }
  }
  if (!back) continue;
  const last = spans[spans.length - 1];
  if (last && back[0] - last[1] < fps / 2) last[1] = Math.max(last[1], back[1]);
  else spans.push(back);
}
if (!spans.length) { console.log("Judder: none found"); process.exit(0); }
console.log("JUDDER: something that should be still is drawn differently every few frames, at:");
for (const [from, to] of spans) console.log(`  ${(from / fps).toFixed(1)}-${(to / fps).toFixed(1)} s`);
console.log("  Render with one worker (--workers 1). If it is still there, something in the scene really is flickering: look at those frames.");
process.exit(1);
