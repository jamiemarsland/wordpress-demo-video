// Time a demo to its music: the big moments move onto the nearest beat, everything else moves along with them.
//
//   node beats.mjs <demo folder>
//       Finds the beats in assets/sound/music.mp3 and rewrites the times in the scene (INTRO and T). The moments
//       moved onto beats are the end of the opening card, every click, press and drop, the result appearing
//       ("published", "ready", "live") and the closing card. Typing and pointer moves keep their place between them.
//       The video's length does not change. If the demo already has sound, its clicks and typing move too.
//       Run it again after changing the music: it starts from the times the scene had before.
//   node beats.mjs <demo folder> --moments clickTitle,published,outro
//       Choose the moments yourself, by their names in T.
//   node beats.mjs <demo folder> --undo
//       Puts the original times back.
//   --dry         Say what would move, change nothing
//   --max 0.4     The furthest a moment may move, in seconds; with no beat that close it stays where it is
//   --with-voice  Do it although the demo has a voice-over (normally the picture follows the words)
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const KIT = path.dirname(fileURLToPath(import.meta.url));
const demo = process.argv[2];
const arg = (k) => {
  const i = process.argv.indexOf(`--${k}`);
  if (i < 0) return undefined;
  const v = process.argv[i + 1];
  return v === undefined || v.startsWith("--") ? true : v;
};
const need = (ok, msg) => { if (!ok) { console.error(msg); process.exit(1); } };
const round = (v) => Math.round(v * 100) / 100;

const page = path.join(demo || "", "index.html");
need(demo && !demo.startsWith("--") && existsSync(page), "usage: node beats.mjs <demo folder> [--moments a,b] [--max 0.4] [--dry] [--undo]");
const index = readFileSync(page, "utf8");
const src = (index.match(/data-composition-src="([^"]+)"/) || [])[1];
need(src, "No scene found in index.html");
const scene = path.join(demo, src);
const saved = path.join(demo, "assets/sound/beats.json");

// The scene's times. Only plain numbers are read, so a T written another way is refused, not guessed at.
const INTRO = /(const INTRO = )([\d.]+)/;
const BLOCK = /(const T = \{)([\s\S]*?)(\n\s*\};)/;
const ENTRY = /^(\s*)(\w+)(:\s*)(\[[^\]]*\]|-?[\d.]+)/gm;
function read(code) {
  const block = code.match(BLOCK);
  need(block, `No "const T = { ... }" in ${scene}`);
  const T = {};
  for (const [, , key, , value] of block[2].matchAll(ENTRY)) T[key] = JSON.parse(value.replace(/,\s*\]/, "]"));
  const lines = block[2].split("\n").filter((l) => l.trim() && !l.trim().startsWith("//")).length;
  need(Object.keys(T).length >= 2 && Object.keys(T).length === lines, `Every entry in T must be a plain number or a list of numbers, one per line (${scene})`);
  return { intro: code.match(INTRO) ? +code.match(INTRO)[2] : null, T };
}
function write(code, { intro, T }) {
  const out = code.replace(BLOCK, (_, a, body, z) =>
    a + body.replace(ENTRY, (m, pad, key, colon) => pad + key + colon + (Array.isArray(T[key]) ? `[${T[key].join(", ")}]` : T[key])) + z);
  return intro === null ? out : out.replace(INTRO, (_, a) => a + intro);
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const code = readFileSync(scene, "utf8");
const now = read(code);
const last = existsSync(saved) ? JSON.parse(readFileSync(saved, "utf8")) : null;
// Times changed by hand since the last run are the new starting point
const base = last && same(last.fitted, now) ? last.original : now;

// Sound that is already in the demo follows the picture
function moveSound(times) {
  const has = (id) => index.includes(`id="snd-${id}`);
  const at = (name, i) => round((times.intro || 0) + (i === undefined ? times.T[name] : times.T[name][i]));
  const clicks = [...code.matchAll(/^\s*(?:press|hold)\(\s*T\.(\w+)(?:\[(\d)\])?/gm)].map((m) => at(m[1], m[2])).sort((a, b) => a - b);
  const typing = Object.keys(times.T).filter((k) => /^type/.test(k) && Array.isArray(times.T[k])).flatMap((k) => {
    const [a, b] = [at(k, 0), at(k, times.T[k].length - 1)], parts = Math.ceil((b - a) / 7.9);
    return Array.from({ length: parts }, (_, i) => `${round(a + ((b - a) * i) / parts)}-${round(a + ((b - a) * (i + 1)) / parts)}`);
  });
  const args = [path.join(KIT, "sound.mjs"), "place", demo];
  const any = has("click") || has("typing") || has("music") || has("voice");
  if (clicks.length && (has("click") || !any)) args.push("--clicks", clicks.join(","));
  if (typing.length && (has("typing") || !any)) args.push("--typing", typing.join(","));
  if (has("music") || !any) args.push("--music");
  if (has("voice")) args.push("--voice");
  if (any) console.log(execFileSync("node", args).toString().trim());
  else console.log(`No sound in the demo yet. To add it at these times:\n  node "${args[0]}" ${["place", `"${demo}"`, ...args.slice(3)].join(" ")}`);
}

if (arg("undo")) {
  need(last, "Nothing to undo: this demo has not been timed to music");
  need(same(last.fitted, now), "The times were changed by hand after they were fitted, so they were left alone");
  writeFileSync(scene, write(code, last.original));
  moveSound(last.original);
  console.log("The original times are back. Render again.");
  process.exit(0);
}

need(!index.includes('id="snd-voice-') || arg("with-voice"), "This demo has a voice-over, so the picture should follow the words. Add --with-voice to time it to the music anyway.");
const music = path.join(demo, "assets/sound/music.mp3");
need(existsSync(music), `No ${music}. Put the track there first (or make one: node sound.mjs music)`);
let found;
try {
  const text = execFileSync("npx", ["--yes", "hyperframes", "beats", path.resolve(music), "--json"], { stdio: ["ignore", "pipe", "ignore"] }).toString();
  found = JSON.parse(text.slice(text.indexOf("{")));
} catch { need(false, "HyperFrames could not read the beats in this track"); }
const beats = found.beatTimes || [];
need(beats.length >= 8, "No steady beat found in this track. Choose one with a clear pulse, or leave the times as they are.");

// Work in seconds of the finished video
const zero = base.intro || 0;
const max = +(arg("max") === undefined || arg("max") === true ? 0.4 : arg("max"));
const MOMENTS = /^(click|press)|(Down|^drop)$|^(drop|published|ready|live|outro)$/;
const asked = typeof arg("moments") === "string" ? arg("moments").split(",").map((s) => s.trim()) : null;
(asked || []).forEach((k) => need(k in base.T && !Array.isArray(base.T[k]), `"${k}" is not a single time in T. There are: ${Object.keys(base.T).filter((n) => !Array.isArray(base.T[n])).join(", ")}`));
const anchors = [{ name: "opening card ends", at: base.intro === null ? null : zero, intro: true }]
  .filter((a) => a.at !== null)
  .concat(Object.keys(base.T).filter((k) => k !== "end" && !Array.isArray(base.T[k]) && (asked ? asked.includes(k) : MOMENTS.test(k))).map((k) => ({ name: k, at: zero + base.T[k] })))
  .sort((a, b) => a.at - b.at);
// A moment never comes closer to the one before it than 70% of the gap it had, so a busy state or a pause survives
let before = null;
for (const a of anchors) {
  const floor = before ? before.to + 0.7 * (a.at - before.at) : 0;
  const near = beats.filter((b) => b >= floor).sort((x, y) => Math.abs(x - a.at) - Math.abs(y - a.at))[0];
  a.on = near !== undefined && Math.abs(near - a.at) <= max;
  a.to = round(a.on ? near : Math.max(a.at, floor));
  before = a;
}

// Everything between two moments keeps its share of the gap. The start and the end of the video stay put.
const finish = "end" in base.T ? zero + base.T.end : Infinity;
const points = [{ at: 0, to: 0 }, ...anchors, ...(Number.isFinite(finish) ? [{ at: finish, to: finish }] : [])];
const warp = (t) => {
  const i = points.findIndex((p) => p.at >= t);
  if (i < 0) return t + points.at(-1).to - points.at(-1).at;
  if (points[i].at === t || i === 0) return points[i].to;
  const a = points[i - 1], b = points[i];
  return a.to + ((t - a.at) / (b.at - a.at)) * (b.to - a.to);
};
const intro = base.intro === null ? null : anchors.find((a) => a.intro).to;
const move = (v) => round(warp(zero + v) - (intro || 0));
const fitted = { intro, T: Object.fromEntries(Object.entries(base.T).map(([k, v]) => [k, Array.isArray(v) ? v.map(move) : move(v)])) };

console.log(`${beats.length} beats, about ${Math.round(found.bpm)} a minute, the last at ${beats.at(-1).toFixed(1)} s`);
for (const a of anchors) console.log(`  ${a.name.padEnd(18)} ${a.at.toFixed(2)} -> ${a.to.toFixed(2)}  ${a.on ? `(${a.to >= a.at ? "+" : ""}${(a.to - a.at).toFixed(2)})` : "no beat near enough, left alone"}`);
if (arg("dry")) { console.log("Nothing changed (--dry)."); process.exit(0); }
writeFileSync(scene, write(code, fitted));
writeFileSync(saved, JSON.stringify({ bpm: found.bpm, beats, original: base, fitted }, null, 2));
need(same(read(readFileSync(scene, "utf8")), fitted), "The scene's times were not written as expected. Run with --undo.");
moveSound(fitted);
console.log("Render again to see it: npx hyperframes render");
