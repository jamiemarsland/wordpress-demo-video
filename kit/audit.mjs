#!/usr/bin/env node
// Look at a finished demo video the way a viewer would, and list what will look wrong.
//   node audit.mjs <video.mp4> [--json]
// It finds:
//   flashes   a screen on for less than half a second between two others: it reads as flicker
//   blinks    part of the picture changes and changes back within a third of a second
//   judder    something that should be still moving a pixel back and forth (render with --workers 1)
//   loudness  how loud the sound is, if there is any
// It does not know what the voice says. For that, read the plan the scene was timed from (see SKILL.md, "Check it").
import { spawn, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const file = process.argv[2];
const asJson = process.argv.includes("--json");
// --frames <dir>: save a picture of each blink (the frame before, during and after, side by side, around the spot)
const framesDir = process.argv.includes("--frames") ? process.argv[process.argv.indexOf("--frames") + 1] : null;
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
if (!file || !existsSync(file)) { console.error("usage: audit.mjs <video.mp4> [--json] [--frames dir] [--camera moves.json]"); process.exit(1); }
// What moves on purpose: steps.mjs writes .camera-moves.json beside steps.mjs, { camera: [[start, end], ...], scrolls: the
// same, clicks: [[time, x, y], ...] in the 1920x1080 picture } (an older one is only the list of camera moves).
// Something changing and changing back inside one of those is the picture sliding past as the camera moves, not a blink.
const camFile = process.argv.includes("--camera") ? process.argv[process.argv.indexOf("--camera") + 1] : path.join(path.dirname(path.resolve(file)), ".camera-moves.json");
let moves = { camera: [], scrolls: [], clicks: [] };
try { const m = JSON.parse(readFileSync(camFile, "utf8")); moves = Array.isArray(m) ? { ...moves, camera: m } : { ...moves, ...m }; } catch (e) {}
const cameraMoves = moves.camera;
const duringCamera = (t) => cameraMoves.some(([a, b]) => t >= a - 0.1 && t <= b);
const duringScroll = (t) => moves.scrolls.some(([a, b]) => t >= a - 0.1 && t <= b + 0.1);
// The ripple of a click (0.5 s, 140 px across, closer when zoomed in): all that changes is right where it was clicked
const isRipple = (t, spots) => moves.clicks.some(([a, x, y]) => t >= a - 0.1 && t <= a + 0.6 && spots.every(([l, u]) => Math.abs(l + 60 - x) <= 170 && Math.abs(u + 60 - y) <= 170));

const W = 320, H = 180, FPS = 30, TW = 20, TH = 20; // 16 x 9 tiles, so a line of text is not lost in a whole frame
const frames = await new Promise((resolve, reject) => {
  const ff = spawn("ffmpeg", ["-loglevel", "error", "-i", file, "-vf", `fps=${FPS},scale=${W}:${H},format=gray`, "-f", "rawvideo", "-"]);
  const chunks = []; ff.stdout.on("data", (c) => chunks.push(c)); ff.on("error", reject);
  ff.on("close", () => { const b = Buffer.concat(chunks), n = Math.floor(b.length / (W * H)); resolve(Array.from({ length: n }, (_, i) => b.subarray(i * W * H, (i + 1) * W * H))); });
});

// Share of each tile that changed by more than a small amount
const tiles = (a, b) => {
  const out = new Float32Array(16 * 9);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (Math.abs(a[y * W + x] - b[y * W + x]) > 20) out[Math.floor(y / TH) * 16 + Math.floor(x / TW)]++;
  for (let i = 0; i < out.length; i++) out[i] /= TW * TH;
  return out;
};
const whole = (t) => t.reduce((s, v) => s + v, 0) / t.length;

// 1. Cuts: frames where much of the picture changes at once. A screen that sits between two cuts less than 0.5 s apart is a flash.
const change = [0];
for (let i = 1; i < frames.length; i++) change.push(whole(tiles(frames[i - 1], frames[i])));
const cuts = [];
for (let i = 1; i < change.length; i++) if (change[i] > 0.12 && change[i] >= change[i - 1] && (i + 1 >= change.length || change[i] >= change[i + 1])) cuts.push(i);
const flashes = [];
for (let k = 1; k < cuts.length; k++) {
  const gap = (cuts[k] - cuts[k - 1]) / FPS;
  // a dissolve spreads one change over a few frames; ignore cuts that close together
  // a scroll or a camera move is a run of changes: only a lone short screen between two calm ones is a flash
  const before = k >= 2 ? (cuts[k - 1] - cuts[k - 2]) / FPS : 9, after = k + 1 < cuts.length ? (cuts[k + 1] - cuts[k]) / FPS : 9;
  if (gap >= 0.2 && gap < 0.5 && before >= 0.5 && after >= 0.5) (duringCamera(cuts[k - 1] / FPS) || duringScroll(cuts[k - 1] / FPS) ? [] : flashes).push({ at: +(cuts[k - 1] / FPS).toFixed(2), seconds: +gap.toFixed(2) });
}

// 2. Blinks: part of the picture changes, then goes back to how it was within 10 frames
const blinks = [];
for (let i = 1; i < frames.length - 2; i++) {
  const d1 = tiles(frames[i - 1], frames[i]);
  if (Math.max(...d1) < 0.12) continue;
  // the camera zooming or the screen scrolling moves everything a little: that is motion, not a blink
  if (whole(d1) > 0.06) continue;
  for (let k = 2; k <= 10 && i + k < frames.length; k++) {
    const back = tiles(frames[i - 1], frames[i + k]);
    const hits = [];
    for (let j = 0; j < d1.length; j++) if (d1[j] > 0.12 && back[j] < 0.2 * d1[j]) hits.push(j);
    if (hits.length) { const hit = hits[0], x = (hit % 16) * 120, y = Math.floor(hit / 16) * 120; blinks.push({ at: +(i / FPS).toFixed(2), frames: k, where: `x ${x}-${x + 120}, y ${y}-${y + 120} (of 1920x1080)`, box: [x, y], spots: hits.map((h) => [(h % 16) * 120, Math.floor(h / 16) * 120]) }); break; }
  }
}
// A pointer passing over something also changes it and changes it back; keep the larger ones, merged
const merged = [];
let cameraBlinks = 0, meant = 0;
for (const b of blinks) {
  if (duringCamera(b.at)) { cameraBlinks++; continue; }
  if (duringScroll(b.at) || isRipple(b.at, b.spots)) { meant++; continue; }
  delete b.spots;
  if (!merged.length || b.at - merged[merged.length - 1].at > 0.6) merged.push(b);
}

// 3. Judder and 4. loudness, from the tools already in the kit and ffmpeg
let judder = "";
try { judder = execFileSync("node", [fileURLToPath(new URL("./judder.mjs", import.meta.url)), file], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim(); } catch (e) { judder = (e.stdout || "").toString().trim(); }
let loudness = null;
try {
  const err = execFileSync("sh", ["-c", `ffmpeg -hide_banner -i "${file}" -vn -af loudnorm=print_format=json -f null - 2>&1`], { encoding: "utf8" });
  const m = err.match(/"input_i" : "([-\d.]+)"[\s\S]*"input_tp" : "([-\d.]+)"/);
  if (m) loudness = { lufs: +m[1], truePeak: +m[2] };
} catch (e) {}

if (framesDir) {
  const { mkdirSync } = await import("node:fs"); mkdirSync(framesDir, { recursive: true });
  for (const b of merged) {
    const [x, y] = b.box, cx = Math.max(0, Math.min(1920 - 480, x - 180)), cy = Math.max(0, Math.min(1080 - 360, y - 120));
    const out = `${framesDir}/blink-${b.at.toFixed(2)}s.png`;
    try { execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", String(Math.max(0, b.at - 0.04)), "-i", file, "-vf", `fps=${FPS},scale=1920:1080,crop=480:360:${cx}:${cy},select='eq(n\\,0)+eq(n\\,2)+eq(n\\,${b.frames + 1})',tile=3x1`, "-frames:v", "1", out]); b.picture = out; } catch (e) {}
  }
}
const result = { seconds: +(frames.length / FPS).toFixed(1), cuts: cuts.length, flashes, blinks: merged, cameraMoves: cameraMoves.length, changesDuringCamera: cameraBlinks, scrollsAndRipples: meant, judder: /JUDDER/.test(judder) ? judder : "none", loudness };
if (asJson) { console.log(JSON.stringify(result, null, 1)); process.exit(0); }
console.log(`${file}: ${result.seconds} s, ${result.cuts} big changes of picture (a quick dissolve between two similar screens is not counted)`);
console.log(flashes.length ? `FLASHES (a screen on for under half a second; hold it longer or leave it out):\n` + flashes.map((f) => `  ${f.at}s for ${f.seconds}s`).join("\n") : "Flashes: none");
console.log(merged.length ? `BLINKS (something changes and changes back; look at each, a pointer passing is fine, text or a panel is not):\n` + merged.map((b) => `  ${b.at}s for ${b.frames} frames, ${b.where}${b.picture ? "  " + b.picture : ""}`).join("\n") + (framesDir ? "" : "\n  (add --frames <folder> to save a picture of each: before, during, after)") : "Blinks: none");
if (cameraMoves.length) console.log(`  (left out: ${cameraBlinks ? cameraBlinks + " changes" : "nothing"} during the ${cameraMoves.length} camera moves, where the picture slides as the camera zooms)`);
if (meant) console.log(`  (left out: ${meant} change${meant > 1 ? "s" : ""} that ${meant > 1 ? "are" : "is"} a sidebar scrolling or the mark of a click or key)`);
if (!existsSync(camFile)) console.log("  (no .camera-moves.json beside the video: a camera zoom can show up as a blink. steps.mjs writes it)");
console.log(result.judder === "none" ? "Judder: none" : result.judder);
console.log(loudness ? `Loudness: ${loudness.lufs} LUFS, peak ${loudness.truePeak} dB (aim for about -16 to -18, peak under -1)` : "Loudness: no sound");
