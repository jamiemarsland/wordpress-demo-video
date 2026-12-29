#!/usr/bin/env node
// Write a demo's scene from a short list of steps, instead of timing it by hand.
//   node steps.mjs <demo folder>
// Reads <demo>/steps.mjs (the list) and the copied screens (assets/captured/<name>/states.json), works out
// when everything happens, and writes the story into compositions/editor.html (the screens it loads, the
// pointer, clicks, typing, zooms, captions, and the opening and closing cards). Run it again after any change.
//
// steps.mjs exports `steps`, a list run in order. Each item is one of:
//   { screen: "empty" }                                   show a copied screen now
//   { caption: "Give your post a title" }                 the caption from here until the next one
//   { click: "title", on: "empty", then: "title" }        glide to a place on a screen, click, then show a screen
//   { point: "publish", on: "paragraph" }                 glide there without clicking
//   { type: "Fresh from the oven", into: ".editor-post-title", on: "title", canvas: true }
//        type text into an element of a screen (canvas: true when it is inside the writing area);
//        start: "" to begin from an empty box (leave it out when the box holds a value: that stays until the
//        first key); seconds: to set how long the typing takes; then: the screen to show once it is typed.
//        Type on the screen as it was BEFORE the typing, and use then: for the one after it. A copy that already
//        holds the text gives it away: a title shows in the top bar, a search shows its results.
//   { zoom: "title", on: "title", scale: 1.4, seconds: 3 } the camera moves in on a place, and back out after
//        `seconds`; the steps after it carry on meanwhile (hold: true waits for it). A zoom never starts until
//        the one before has come back out
//   { wait: 0.8 }                                         hold for that many seconds
// Typing into a form field (a box in a panel or picker) can name it by a place instead of a selector:
// { type: "24", at: "radius" } (an id like #inspector-input-control-2 can change from one copy to the next).
// With at:, the pointer goes to the field first if it is not there already.
// Text in the writing area (a heading, a paragraph) needs into: a selector and canvas: true.
// steps.mjs can also export `card = { title, kicker, end }`: the words on the opening and closing cards.
// "{seconds}" in the kicker is filled in with the video's real length, rounded up to the next 5: write
// "WordPress in {seconds} seconds". A number written by hand that is more than 5 out stops the run before the render.
// `export const limit = 40` stops it when the video is longer than that many seconds.
// A place is a name given to snap() in the flow; add @fx,fy to aim inside it ("styles@0.8,0.5").
// Times are worked out so no screen shows for under 0.6 s and the pointer never jumps.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const dir = path.resolve(process.argv[2] || ".");
const flowName = (fs.readFileSync(path.join(dir, "flow.mjs"), "utf8").match(/export const name\s*=\s*["']([^"']+)/) || [])[1];
if (!flowName) { console.error("No `export const name` in flow.mjs"); process.exit(1); }
const statesFile = path.join(dir, "assets/captured", flowName, "states.json");
if (!fs.existsSync(statesFile)) { console.error("No copied screens yet. Run first: make.sh --capture " + dir); process.exit(1); }
const ST = JSON.parse(fs.readFileSync(statesFile, "utf8"));
const MK = Object.fromEntries(ST.states.map((s) => [s.name, s.marks]));
const { steps, intro = 1.9, card: words = {}, limit } = await import(pathToFileURL(path.join(dir, "steps.mjs")).href + "?t=" + Date.now());
const card = { ...words };
const problems = [], notes = [];
const copied = (name) => { try { return fs.readFileSync(path.join(path.dirname(statesFile), name + ".html"), "utf8"); } catch (e) { return ""; } };

let cur = intro + 0.4, screen = ST.states[0].name, shownAt = 0, pos = { x: 1010, y: 720 }, P0 = pos;
const shows = [[0, screen]], moves = [], clicks = [], types = [], zooms = [], captions = [];
const place = (on, key) => {
  const [k, f] = String(key).split("@"); const [fx, fy] = f ? f.split(",").map(Number) : [0.5, 0.5];
  if (!MK[on]) problems.push(`no screen "${on}"`); else if (!MK[on][k]) problems.push(`no place "${k}" on screen "${on}" (give it to snap() in the flow)`);
  return { on, k, fx, fy };
};
const show = (s, t) => {
  if (!MK[s]) { problems.push(`no screen "${s}"`); return t; }
  // never cut away from a screen before it has been seen for 0.6 s
  if (t - shownAt < 0.6 && s !== screen) t = shownAt + 0.6;
  shows.push([+t.toFixed(2), s]); screen = s; shownAt = t; return t;
};
const glideTo = (p, start) => {
  const m = MK[p.on]?.[p.k] || { x: 640, y: 360, w: 0, h: 0 };
  const to = { x: (m.x + m.w * p.fx) * 1.5, y: (m.y + m.h * p.fy) * 1.5 };
  const d = Math.hypot(to.x - pos.x, to.y - pos.y), dur = Math.min(0.9, Math.max(0.4, d / 1400));
  moves.push([+start.toFixed(2), +dur.toFixed(2), p]); pos = to; return start + dur;
};

for (const s of steps) {
  if (s.screen) cur = show(s.screen, cur);
  else if (s.caption !== undefined) { if (captions.length) captions[captions.length - 1][2] = cur; captions.push([s.caption, cur, null]); cur += 0.3; }
  else if (s.click || s.point) {
    const on = s.on || screen; if (on !== screen) cur = show(on, cur);
    const arrive = glideTo(place(on, s.click || s.point), cur);
    if (s.click) { clicks.push([+arrive.toFixed(2), place(on, s.click)]); cur = arrive + 0.15; if (s.then) cur = show(s.then, arrive + 0.25) + 0.35; else cur += 0.3; }
    else cur = arrive + 0.3;
  } else if (s.type !== undefined) {
    const on = s.on || screen; if (on !== screen) cur = show(on, cur);
    const secs = s.seconds || Math.min(3, Math.max(0.5, s.type.length * 0.055));
    const atp = s.at ? place(on, s.at) : null;
    // Someone about to type has the pointer on the field, not on the last button they pressed
    const m = atp && MK[on]?.[atp.k], x = pos.x / 1.5, y = pos.y / 1.5;
    const over = m && x >= m.x && x <= m.x + m.w && y >= m.y && y <= m.y + m.h;
    if (m && !over) cur = glideTo(atp, cur) + 0.15;
    if (!s.at && s.into && !s.canvas) notes.push(`typing "${s.type}": the pointer stays where it was. Mark the field in snap() and use at: instead of into: to move it there`);
    // The text cursor shows only over something you can type in: that field, or the writing area below the top bars
    const view = ST.viewport || { width: 1280, height: 720 };
    const beam = m ? true : !!s.canvas && pos.y / 1.5 > 96 && pos.x / 1.5 < view.width - 280;
    types.push({ beam, s: on, sel: s.into, at: atp && [atp.k, atp.fx, atp.fy], text: s.type, a: +cur.toFixed(2), b: +(cur + secs).toFixed(2), canvas: !!s.canvas, start: s.start, seed: types.length * 7 + 3 });
    if (!s.into && !s.at) problems.push(`typing "${s.type}" needs into: a selector, or at: a place`);
    if (/editor-post-title/.test(s.into || "") && copied(on).includes(s.type.replace(/&/g, "&amp;")))
      notes.push(`typing "${s.type}": the screen "${on}" already has this title, so its top bar and sidebar show it before it is typed. Type on the screen from before the typing, with then: "${on}"`);
    if (s.at && s.start === "" && copied(on).includes(`value="${s.type}"`))
      notes.push(`typing "${s.type}": the screen "${on}" was copied with this already typed, so anything it changed (search results) shows too early. Type on the screen from before the typing, with then: "${on}"`);
    if (s.then) cur = show(s.then, cur + secs + 0.15) + 0.35;
    else cur += secs + 0.4;
  } else if (s.zoom) {
    const on = s.on || screen; const p = place(on, s.zoom);
    // A zoom starts once the last one has come back out and settled, so two in a row never bounce
    const last = zooms.length ? zooms[zooms.length - 1][3] + 0.9 + 0.5 : 0;
    if (cur < last) cur = last;
    const secs = s.seconds || 2.5;
    zooms.push([p, s.scale || 1.4, +cur.toFixed(2), +(cur + secs).toFixed(2)]);
    // hold: true waits for the zoom to finish before the next step
    if (s.hold) cur += secs + 0.9;
  } else if (s.wait) cur += s.wait;
  else problems.push("not a step: " + JSON.stringify(s));
}
const OUTRO = +(Math.max(cur, ...zooms.map((z) => z[3])) + 1.2).toFixed(2), END = +(OUTRO + 2.7).toFixed(2);
if (captions.length) captions[captions.length - 1][2] = OUTRO - 0.2;
if (problems.length) { console.error("Fix these in steps.mjs (or the flow's snap places):\n  " + [...new Set(problems)].join("\n  ")); process.exit(1); }
if (notes.length) console.log("Worth a look in steps.mjs:\n  " + [...new Set(notes)].join("\n  "));

// The length, before anything is rendered: over the limit, or not what the opening card says
const tooLong = [];
if (limit && END > limit) tooLong.push(`The video would be ${END} s, over the ${limit} s limit in steps.mjs. Cut a step or shorten the waits, zooms and typing (seconds:).`);
if (card.kicker) card.kicker = String(card.kicker).replace(/\{seconds\}/g, String(Math.ceil(END / 5) * 5));
const said = (String(card.kicker || "").match(/\bin (\d+) ?(?:seconds|secs|s)\b/i) || [])[1];
if (said && Math.abs(END - said) > 5) tooLong.push(`The opening card says "${card.kicker}" but the video would be ${END} s. Write "{seconds}" in place of the number and it is filled in.`);
if (tooLong.length) { console.error(tooLong.join("\n") + "\nNothing was rendered. The screens are fine: change steps.mjs, then run make.sh --scene."); process.exit(1); }

// The scene: the screens it loads, and the story between the template's markers
const sceneFile = path.join(dir, "compositions/editor.html");
let tpl = fs.readFileSync(sceneFile, "utf8");
const frames = ST.states.map((s) => `          <iframe class="rs-screen" id="rs-${s.name}" title="${s.name}" src="assets/captured/${flowName}/${s.name}.html" tabindex="-1"></iframe>`).join("\n");
const fa = tpl.indexOf('          <iframe class="rs-screen"'), fb = tpl.lastIndexOf("</iframe>") + "</iframe>".length;
// Each screen's frame is "rs-<name>", so a screen named like one of the scene's own parts (caption, pointer, window)
// would take that part's place and the video would show a blank window. Stop before that happens.
const own = new Set([...(tpl.slice(0, fa) + tpl.slice(fb)).matchAll(/id="rs-([\w-]+)"/g)].map((m) => m[1]));
const clash = ST.states.map((s) => s.name).filter((n) => own.has(n));
if (clash.length) { console.error("These screen names are taken by the scene's own parts: " + clash.join(", ") + ".\nRename them in flow.mjs (e.g. \"" + clash[0] + "-shot\"), capture again, and use the new names in steps.mjs."); process.exit(1); }
tpl = tpl.slice(0, fa) + frames + tpl.slice(fb);
tpl = tpl.replace(/window\.__captured\.[\w$]+|window\.__captured\["[^"]+"\]/g, `window.__captured["${flowName}"]`);
tpl = tpl.replace(/(id="rs-view" class="clip" data-start="0" data-duration=")[\d.]+/, `$1${END}`);
const A = tpl.indexOf("      /* ── The demo"), B = tpl.indexOf("      tl.to({}, { duration: 0.01 }, T.end - 0.01);");
if (A < 0 || B < 0) { console.error("The scene has no /* ── The demo ... */ section to replace (it must start from the template)."); process.exit(1); }
const D = { shows, moves: moves.map(([t, d, p]) => [t, d, p.on, p.k, p.fx, p.fy]), clicks: clicks.map(([t, p]) => [t, p.on, p.k, p.fx, p.fy]), types, zooms: zooms.map(([p, s, a, b]) => [p.on, p.k, p.fx, p.fy, s, a, b]), captions, P0 };
const story = `      /* ── The demo: written by kit/steps.mjs from steps.mjs. Edit steps.mjs and run it again, not this ── */
      const D = ${JSON.stringify(D)};
      const INTRO = ${intro};
      const T = { outro: ${OUTRO}, end: ${END} };
      const pt = (on, k, fx, fy) => at(on, k, fx, fy);
      const keys = D.types.map((y) => keyTimes(y.text, y.a, y.b, y.seed));
      render = (t) => {
        // The newest screen fades in over the last one in 0.16 s, so a change of screen is never a hard jump
        let k = 0;
        D.shows.forEach(([a], i) => { if (a <= t) k = i; });
        const now = D.shows[k][1], was = k ? D.shows[k - 1][1] : now, f = Math.min(1, (t - D.shows[k][0]) / 0.16);
        for (const name in screens) {
          const e = screens[name].style, on = name === now || (f < 1 && name === was);
          e.visibility = on ? "visible" : "hidden"; e.opacity = name === now && was !== now ? f : 1; e.zIndex = name === now ? 2 : 1;
        }
        D.types.forEach((y, i) => {
          if (y.at && !y.node) {
            // the field under a marked place: in the screen itself, or inside the writing area
            const p = at(y.s, y.at[0], y.at[1], y.at[2]), d = page(y.s);
            let n = d && d.elementFromPoint(p.x / ZOOM, p.y / ZOOM);
            if (n && n.tagName === "IFRAME") { const r = n.getBoundingClientRect(); try { n = n.contentDocument.elementFromPoint(p.x / ZOOM - r.left, p.y / ZOOM - r.top); } catch (e) {} }
            // only a form field (a box in a panel or picker): text in the writing area needs into: and canvas: true
            if (n && !/^(INPUT|TEXTAREA)$/.test(n.tagName)) n = n.querySelector("input,textarea") || (n.closest("label, .components-base-control") || {}).querySelector?.("input,textarea") || null;
            y.node = n || null;
          }
          const doc = y.canvas ? canvas(y.s) : page(y.s);
          const n = typed(keys[i], t);
          write(y.at ? y.node : find(doc, y.sel), y.text.slice(0, n), t >= y.a - 0.3 && t < y.b + 1.2 && blink(t, n ? keys[i][n - 1] : y.a), y.start);
        });
        let text = "", alpha = 0;
        for (const [words, a, b] of D.captions) if (t >= a && t < b) { text = words; alpha = Math.min(1, (t - a) / 0.25, (b - t) / 0.25); }
        label($("#rs-caption-text"), text || " ");
        $("#rs-caption").style.opacity = String(Math.max(0, alpha));
        showDots(t);
        if (SELECTED) $("#rs-select-label").style.opacity = String(Math.max(0, 1 - (Number(gsap.getProperty("#rs-cam", "scaleX")) - 1) / 0.08));
        cursor(D.types.some((y) => y.beam && t >= y.a - 0.2 && t < y.b + 0.3) ? "text" : "arrow");
      };

      // Pointer, clicks and camera
      tl.set("#rs-pointer", { x: D.P0.x, y: D.P0.y }, 0);
      let from = D.P0;
      for (const [t, d, on, k, fx, fy] of D.moves) { const to = pt(on, k, fx, fy); glide(from, to, t, d); from = to; }
      for (const [t, on, k, fx, fy] of D.clicks) press(t, pt(on, k, fx, fy));
      for (const [on, k, fx, fy, s, a, b] of D.zooms) zoomOn(pt(on, k, fx, fy), s, a, b, 0.9);

      // Opening card, then the window arrives
      tl.set("#rs-intro", { opacity: 1 }, 0);
      tl.set("#rs-outro", { opacity: 0 }, 0);
      const SMALL = FULL ? 1 : 0.94;
      tl.set("#rs-window", { opacity: 0, scale: SMALL }, 0);
      fade("#rs-intro", { opacity: 1, y: 0 }, { opacity: 0, y: -24 }, INTRO - 0.55, 0.4);
      fade("#rs-window", { opacity: 0, scale: SMALL }, { opacity: 1, scale: 1 }, INTRO - 0.4, 0.6);
      tl.set("#rs-select, #rs-dots", { opacity: 0 }, 0);
      fade("#rs-select", { opacity: 0, scale: 1.03 }, { opacity: 1, scale: 1 }, INTRO + 0.05, 0.35);
      fade("#rs-dots", { opacity: 0 }, { opacity: 1 }, INTRO + 0.2, 0.35);
      tl.set("#rs-pointer", { opacity: 0 }, 0);
      fade("#rs-pointer", { opacity: 0 }, { opacity: 1 }, INTRO, 0.3);

      // Closing card
      fade("#rs-window", { opacity: 1, scale: 1 }, { opacity: 0, scale: SMALL }, T.outro, 0.45);
      fade("#rs-select, #rs-dots", { opacity: 1 }, { opacity: 0 }, T.outro, 0.25);
      fade("#rs-pointer", { opacity: 1 }, { opacity: 0 }, T.outro, 0.3);
      fade("#rs-outro", { opacity: 0, y: 24 }, { opacity: 1, y: 0 }, T.outro + 0.3, 0.5);

`;
tpl = tpl.slice(0, A) + story + tpl.slice(B);
// The words on the cards: the defaults in the script and in the variables list (an apostrophe would end the
// list's single-quoted attribute, so it is written as \u0027 there)
for (const [key, id, el] of [["title", "videoTitle", "rs-intro-title"], ["kicker", "videoKicker", "rs-intro-kicker"], ["end", "endTitle", "rs-outro-title"]]) {
  if (card[key] === undefined) continue;
  const v = String(card[key]);
  tpl = tpl.replace(new RegExp(`(\\b${id}: )"(?:[^"\\\\]|\\\\.)*"`), `$1${JSON.stringify(v)}`);
  tpl = tpl.replace(new RegExp(`("id":"${id}"[^}]*?"default":)"(?:[^"\\\\]|\\\\.)*"`), `$1${JSON.stringify(v).replace(/'/g, "\\u0027")}`);
  tpl = tpl.replace(new RegExp(`(<h1 id="${el}">|<p id="${el}">)[^<]*`), `$1${v.replace(/&/g, "&amp;").replace(/</g, "&lt;")}`);
}
fs.writeFileSync(sceneFile, tpl);
// When the camera moves, for the audit: everything sliding during a zoom is motion, not a blink.
// Each zoom moves twice, in at its start and out at its end; a slower zoom level stretches a 0.9 s move to 1.2 s.
fs.writeFileSync(path.join(dir, ".camera-moves.json"), JSON.stringify(zooms.flatMap((z) => [[z[2], +(z[2] + 1.3).toFixed(2)], [z[3], +(z[3] + 1.3).toFixed(2)]])) + "\n");
// The video's length, in the root too
const ixFile = path.join(dir, "index.html");
let ix = fs.readFileSync(ixFile, "utf8");
ix = ix.replace(/data-duration="[\d.]+"/g, `data-duration="${END}"`).replace(/assets\/captured\/[\w-]+\/states\.js/, `assets/captured/${flowName}/states.js`);
fs.writeFileSync(ixFile, ix);
const short = shows.map(([t, s], i) => [s, (i + 1 < shows.length ? shows[i + 1][0] : OUTRO) - t]).filter(([, d]) => d < 0.6);
console.log(`Scene written: ${END} s, ${shows.length} screen changes, ${clicks.length} clicks, ${types.length} typed, ${zooms.length} zooms, ${captions.length} captions.`);
for (const [s, d] of short) console.log(`  note: "${s}" shows for ${d.toFixed(2)} s`);
const unused = ST.states.map((s) => s.name).filter((n) => !shows.some(([, s]) => s === n));
if (unused.length) console.log("  screens copied but not shown: " + unused.join(", "));
