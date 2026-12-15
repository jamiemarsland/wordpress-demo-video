// Optional sound for a demo: mouse clicks, typing, a music bed, and a spoken voice-over.
//
//   node sound.mjs voice <demo folder> [--voice <voice id>] [--speed 1] [--model eleven_multilingual_v2]
//       Reads <demo folder>/voice.txt, one line per sentence: the second it starts, a colon, what is said
//           0.4: Here is how to write and publish a post.
//           3.2: Start with a title.
//       and makes one recording per line in assets/sound/ with ElevenLabs. Needs ELEVENLABS_API_KEY; each new or
//       changed line spends credits, unchanged lines are kept. It prints how long each line runs and any that
//       run into the next. Then: node sound.mjs place <demo folder> --voice ...
//   node sound.mjs voice <demo folder> --from <folder of recordings>
//       The same, with recordings made anywhere else (Artlist, another AI voice service, a person with a microphone):
//       one audio file per line of voice.txt, in file name order (1.wav, 2.wav ...). No key, spends nothing.
//   node sound.mjs voices
//       Lists the voices on the person's ElevenLabs account, with their ids. Spends nothing.
//
//   node sound.mjs music <demo folder> --seconds 19 [--style "soft felt piano, light marimba"] [--bpm 100]
//       Makes assets/sound/music.mp3 with ElevenLabs Music. Needs ELEVENLABS_API_KEY; each call spends credits.
//   node sound.mjs place <demo folder> [--clicks 3.15,10.85] [--typing 3.45-5.35,6.1-9.6] [--music [track file]] [--music-volume 0.5] [--voice]
//       Copies the click and typing sounds into the demo and writes the <audio> tags into index.html.
//       --music with a file brings in that track (mp3, wav, m4a ...) from any library, at the level the kit expects;
//       --music alone uses the track the demo already has.
//       Run it again to change them; with no options it removes all sound.
//       The click and typing sounds ship in kit/sounds (public-domain recordings, see CREDITS.md there).
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, readdirSync, unlinkSync, statSync, renameSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const KIT = path.dirname(fileURLToPath(import.meta.url));
const [cmd, target] = process.argv.slice(2);
const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  if (i < 0) return d;
  const v = process.argv[i + 1];
  return v === undefined || v.startsWith("--") ? true : v;
};
const MUSIC_LEVEL = -12; // LUFS, before the volume set in the demo
const need = (ok, msg) => { if (!ok) { console.error(msg); process.exit(1); } };

async function eleven(url, body, out) {
  const key = process.env.ELEVENLABS_API_KEY;
  need(key, "ELEVENLABS_API_KEY is not set. Making music or a voice-over here needs the person's own ElevenLabs key. Audio made elsewhere does not: voice --from <folder>, or place --music <track file>.");
  const res = await fetch(url, { method: "POST", headers: { "xi-api-key": key, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  need(res.ok, `ElevenLabs ${res.status}: ${res.ok ? "" : await res.text()}`);
  writeFileSync(out, Buffer.from(await res.arrayBuffer()));
}
const seconds = (file) => +execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString().trim();
const loudness = (file) => +((spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", "ebur128", "-f", "null", "-"]).stderr.toString().match(/I:\s+(-?[\d.]+) LUFS/g) || []).pop()?.match(/-?[\d.]+/)[0] ?? NaN);

if (cmd === "music") {
  need(target && existsSync(path.join(target, "index.html")), "usage: node sound.mjs music <demo folder> --seconds <video length>");
  const total = +arg("seconds");
  need(total >= 10, "--seconds is the video's length, 10 or more");
  const style = String(arg("style", "soft felt piano, light marimba plucks, warm and friendly, gentle and optimistic"));
  const dir = path.join(target, "assets/sound");
  mkdirSync(dir, { recursive: true });
  const out = path.join(dir, "music.mp3");
  // ElevenLabs sections are 3 s or longer. The bed opens quietly under the title card and resolves under the closing card.
  const open = 3, close = Math.min(6, Math.max(4, total * 0.25));
  const ms = (s) => Math.round(s * 1000);
  await eleven("https://api.elevenlabs.io/v1/music?output_format=mp3_44100_192", {
    model_id: "music_v1",
    respect_sections_durations: true,
    composition_plan: {
      positive_global_styles: ["instrumental background music for a short software tutorial", ...style.split(",").map((s) => s.trim()), `${arg("bpm", "100")} bpm`, "uncluttered, leaves room for small interface sounds"],
      negative_global_styles: ["vocals", "singing", "heavy drums", "big drops", "epic cinematic", "corporate stock music"],
      sections: [
        { section_name: "Open", positive_local_styles: ["starts straight away", "simple, light"], negative_local_styles: ["long quiet intro"], duration_ms: ms(open), lines: [] },
        { section_name: "Main", positive_local_styles: ["steady and easy", "melody settles in"], negative_local_styles: ["loud", "busy"], duration_ms: ms(total - open - close), lines: [] },
        { section_name: "Close", positive_local_styles: ["small lift", "final chord resolves and rings out", "clean definite ending"], negative_local_styles: ["fade-out", "abrupt cut"], duration_ms: ms(close), lines: [] },
      ],
    },
  }, out);
  console.log(`wrote ${out} (${seconds(out).toFixed(1)} s)`);
} else if (cmd === "voices") {
  const key = process.env.ELEVENLABS_API_KEY;
  need(key, "ELEVENLABS_API_KEY is not set.");
  const res = await fetch("https://api.elevenlabs.io/v1/voices", { headers: { "xi-api-key": key } });
  need(res.ok, `ElevenLabs ${res.status}: ${res.ok ? "" : await res.text()}`);
  for (const v of (await res.json()).voices || []) {
    const l = v.labels || {};
    console.log(`${v.voice_id}  ${v.name}${[l.gender, l.accent, l.age, l.descriptive || l.description].filter(Boolean).length ? " (" + [l.gender, l.accent, l.age, l.descriptive || l.description].filter(Boolean).join(", ") + ")" : ""}`);
  }
} else if (cmd === "voice") {
  need(target && existsSync(path.join(target, "index.html")), "usage: node sound.mjs voice <demo folder> [--voice <voice id>]");
  const script = path.join(target, String(arg("script", "voice.txt")));
  need(existsSync(script), `No ${script}. Write it first, one line per sentence: the second it starts, a colon, what is said.\n  0.4: Here is how to write and publish a post.`);
  const lines = readFileSync(script, "utf8").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#")).map((l) => {
    const m = l.match(/^(\d+(?:\.\d+)?)\s*:\s*(.+)$/);
    need(m, `voice.txt: could not read "${l}". Each line is: seconds, a colon, the words.`);
    return { at: +m[1], text: m[2] };
  }).sort((a, b) => a.at - b.at);
  need(lines.length, `${script} has no lines.`);
  const voice = String(arg("voice", "JBFqnCBsd6RMkjVDRZzb")), model = String(arg("model", "eleven_multilingual_v2")), speed = +arg("speed", 1);
  need(speed >= 0.7 && speed <= 1.2, "--speed is between 0.7 and 1.2");
  const dir = path.join(target, "assets/sound");
  mkdirSync(dir, { recursive: true });
  let made = 0, spent = 0;
  // Recordings made somewhere else: one file per line, in file name order
  const from = arg("from");
  let files = [];
  if (from !== undefined) {
    need(from !== true && existsSync(from) && statSync(from).isDirectory(), "--from needs the folder the recordings are in");
    files = readdirSync(from).filter((f) => !f.startsWith(".") && /\.(mp3|wav|m4a|aac|aiff?|flac|ogg|opus)$/i.test(f)).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
    need(files.length === lines.length, `${script} has ${lines.length} line(s) but ${from} has ${files.length} recording(s)${files.length ? ": " + files.join(", ") : ""}. There must be one recording per line, in file name order.`);
  } else if (existsSync(path.join(dir, "voice.json")) && JSON.parse(readFileSync(path.join(dir, "voice.json"), "utf8")).from) {
    need(arg("voice") && arg("voice") !== true, "This demo's voice-over uses recordings made elsewhere. Add --from <folder> to use them again, or --voice <voice id> to record every line with ElevenLabs, which spends credits.");
  }
  for (const [i, line] of lines.entries()) {
    // The neighbouring lines are sent too, so each one is spoken as part of the whole and not as a lone sentence
    const before = lines.slice(0, i).map((l) => l.text).join(" "), after = lines.slice(i + 1).map((l) => l.text).join(" ");
    if (files.length) {
      const src = path.join(from, files[i]);
      line.source = files[i];
      line.file = "voice-" + createHash("sha1").update(readFileSync(src)).digest("hex").slice(0, 10) + ".mp3";
      const out = path.join(dir, line.file);
      if (!existsSync(out)) {
        // Cut the silence before the first word and after the last, and bring every line to the same level
        const trim = "silenceremove=start_periods=1:start_threshold=-45dB";
        execFileSync("ffmpeg", ["-v", "error", "-y", "-i", src, "-map", "0:a:0", "-af", `${trim},areverse,${trim},areverse,apad=pad_dur=0.15,loudnorm=I=-17:TP=-1.5:LRA=11`, "-ar", "44100", "-b:a", "128k", out]);
        made++;
      }
      line.seconds = +seconds(out).toFixed(2);
      continue;
    }
    line.file = "voice-" + createHash("sha1").update([voice, model, speed, line.text].join("|")).digest("hex").slice(0, 10) + ".mp3";
    const out = path.join(dir, line.file);
    if (!existsSync(out)) {
      const raw = out + ".raw.mp3";
      await eleven(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, { text: line.text, model_id: model, voice_settings: { speed }, ...(before && { previous_text: before }), ...(after && { next_text: after }) }, raw);
      // Start on the first word, and bring every line to the same level
      execFileSync("ffmpeg", ["-v", "error", "-y", "-i", raw, "-af", "silenceremove=start_periods=1:start_threshold=-45dB,loudnorm=I=-17:TP=-1.5:LRA=11", "-ar", "44100", out]);
      unlinkSync(raw);
      made++; spent += line.text.length;
    }
    line.seconds = +seconds(out).toFixed(2);
  }
  // Recordings of lines that are no longer in the script
  for (const f of readdirSync(dir)) if (/^voice-[0-9a-f]{10}\.mp3$/.test(f) && !lines.some((l) => l.file === f)) unlinkSync(path.join(dir, f));
  writeFileSync(path.join(dir, "voice.json"), JSON.stringify(files.length ? { from: path.basename(path.resolve(from)), lines } : { voice, model, speed, lines }, null, 2));
  const videoLength = +((readFileSync(path.join(target, "index.html"), "utf8").match(/data-composition-id="main"[\s\S]*?data-duration="([\d.]+)"/) || [])[1] || 0);
  console.log(files.length ? `${lines.length} line(s), ${made} new recording(s) from ${from}. Check each file says its line:` : `${lines.length} line(s): ${made} recorded (${spent} characters sent to ElevenLabs), ${lines.length - made} kept from before`);
  let late = 0;
  lines.forEach((l, i) => {
    const end = l.at + l.seconds, next = lines[i + 1] ? lines[i + 1].at : videoLength || Infinity;
    const over = end - next;
    if (over > 0) late++;
    console.log(`  ${l.at.toFixed(1)}-${end.toFixed(1)} s  ${l.source ? l.source + ": " : ""}${l.text}${over > 0 ? `\n      RUNS ${over.toFixed(1)} s ${lines[i + 1] ? "INTO THE NEXT LINE" : "PAST THE END OF THE VIDEO"}: shorten it, start it earlier, or move what follows` : ""}`);
  });
  console.log(late ? `${late} line(s) do not fit. Fix voice.txt and run this again ${files.length ? "with the new recordings" : "(only changed lines are recorded again)"}.` : `All lines fit. Next: node sound.mjs place ${target} --voice (with the clicks, typing and music options you already use)`);
} else if (cmd === "place") {
  const file = path.join(target || "", "index.html");
  need(target && existsSync(file), "usage: node sound.mjs place <demo folder> [--clicks 1.2,3.4] [--typing 1.5-3.4] [--music]");
  const list = (v) => (v && v !== true ? String(v).split(",").map((s) => s.trim()).filter(Boolean) : []);
  const clicks = list(arg("clicks")).map(Number);
  const typing = list(arg("typing")).map((r) => r.split("-").map(Number));
  const music = arg("music");
  const dir = path.join(target, "assets/sound");
  const voiced = arg("voice");
  const before = readFileSync(file, "utf8");
  const was = { volume: (before.match(/id="snd-music"[^>]*data-volume="([\d.]+)"/) || [])[1], voiced: before.includes('id="snd-voice-') };
  const tags = [];
  const videoLength = +((readFileSync(file, "utf8").match(/data-composition-id="main"[\s\S]*?data-duration="([\d.]+)"/) || [])[1] || 1e9);
  if (clicks.length || typing.length) {
    mkdirSync(dir, { recursive: true });
    for (const f of ["click-1.mp3", "click-2.mp3", "typing.mp3"]) copyFileSync(path.join(KIT, "sounds", f), path.join(dir, f));
  }
  // Music sits well under a voice. A level given here wins; otherwise the level from last time is kept, unless a
  // voice was added or taken away since, which changes what the right level is.
  const musicVolume = arg("music-volume") !== undefined && arg("music-volume") !== true ? arg("music-volume") : was.volume && was.voiced === !!voiced ? was.volume : voiced ? "0.2" : "0.5";
  if (music) {
    const src = path.join(dir, "music.mp3");
    if (music !== true) {
      need(existsSync(music) && statSync(music).isFile(), `No track at ${music}`);
      mkdirSync(dir, { recursive: true });
      // Library tracks are mastered loud. Bring the track to one level, so the volumes here mean the same for any track.
      const level = loudness(music), tmp = src + ".new.mp3";
      need(Number.isFinite(level), `Could not read any sound in ${music}`);
      execFileSync("ffmpeg", ["-v", "error", "-y", "-i", music, "-map", "0:a:0", "-af", `volume=${(MUSIC_LEVEL - level).toFixed(2)}dB,alimiter=limit=0.89:level=false`, "-ar", "44100", "-b:a", "192k", tmp]);
      renameSync(tmp, src);
      console.log(`brought in ${path.basename(music)} (${seconds(src).toFixed(1)} s, ${level.toFixed(1)} LUFS brought to ${MUSIC_LEVEL})`);
    }
    need(existsSync(src), `No ${src}. Bring in a track with --music <track file>, or make one: node sound.mjs music <demo folder> --seconds <video length>`);
    // A track that is longer than the video is cut off at the end, so it gets a longer fade
    const fade = seconds(src) > videoLength + 1 ? 2 : 0.6;
    tags.push(`<audio id="snd-music" class="clip" src="assets/sound/music.mp3" data-start="0" data-duration="${Math.min(seconds(src), videoLength).toFixed(2)}" data-track-index="10" data-volume="${musicVolume}" data-fade-out="${fade}"></audio>`);
  }
  if (voiced) {
    const list = path.join(dir, "voice.json");
    need(existsSync(list), `No voice-over recorded yet. Write ${path.join(target, "voice.txt")}, then: node sound.mjs voice ${target}`);
    JSON.parse(readFileSync(list, "utf8")).lines.forEach((l, i) => {
      need(existsSync(path.join(dir, l.file)), `Missing ${l.file}. Run: node sound.mjs voice ${target}`);
      tags.push(`<audio id="snd-voice-${i + 1}" class="clip" src="assets/sound/${l.file}" data-start="${l.at.toFixed(2)}" data-duration="${Math.min(l.seconds, Math.max(0.1, videoLength - l.at)).toFixed(2)}" data-track-index="${20 + (i % 2)}" data-volume="1"></audio>`);
    });
  }
  // A click is heard one frame after it is seen; the two takes alternate so they do not sound stamped
  clicks.forEach((t, i) => tags.push(`<audio id="snd-click-${i + 1}" class="clip" src="assets/sound/click-${(i % 2) + 1}.mp3" data-start="${(t + 0.03).toFixed(2)}" data-duration="0.25" data-track-index="11" data-volume="0.8"></audio>`));
  const typingLen = typing.length ? seconds(path.join(dir, "typing.mp3")) : 0;
  typing.forEach(([a, b], i) => {
    need(b - a <= typingLen, `A typing stretch can be at most ${typingLen.toFixed(1)} s; split ${a}-${b} in two.`);
    tags.push(`<audio id="snd-typing-${i + 1}" class="clip" src="assets/sound/typing.mp3" data-start="${a.toFixed(2)}" data-duration="${(b - a).toFixed(2)}" data-track-index="${12 + i}" data-volume="0.5" data-fade-in="0.05" data-fade-out="0.12"></audio>`);
  });
  let html = readFileSync(file, "utf8").replace(/\n?\s*<!-- sound:start -->[\s\S]*?<!-- sound:end -->/, "");
  if (tags.length) {
    const block = "\n      <!-- sound:start -->\n" + tags.map((t) => "      " + t).join("\n") + "\n      <!-- sound:end -->";
    const at = html.lastIndexOf("</div>", html.indexOf("window.__timelines"));
    need(at > 0, "Could not find the end of the root composition in index.html");
    html = html.slice(0, at).replace(/\s*$/, "") + block + "\n    " + html.slice(at);
  }
  writeFileSync(file, html);
  console.log(tags.length ? `placed ${tags.length} sound(s) in ${file}` : `removed all sound from ${file}`);
} else {
  console.error("usage: node sound.mjs voice|voices|music|place ... (see the top of this file)");
  process.exit(1);
}
