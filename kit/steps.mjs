#!/usr/bin/env node
// Write a demo's scene from a short list of steps, instead of timing it by hand.
//   node steps.mjs <demo folder>
//   node steps.mjs --length <demo folder> [states.json]   only say how long the video would be, and where the time goes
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
//   { zoom: "title", on: "title", scale: 1.4 }            the camera moves in on a place, and stays while the steps after it
//        happen inside the picture; it comes back out for the next caption or step that is outside it. seconds: is the
//        least it stays (2.5 without it). hold: true waits until it is back out before the next step. A zoom never
//        starts until the one before has come back out
//        zoom: ["overlay", "caption"] frames several places at once (a setting and what it changes), as close as they
//        allow, up to scale:. "photo@0.7,0.85" in that list counts as that one point. on: may name a screen that is
//        only shown later, when the place is not marked on the one showing now.
//   { scroll: "colors" }                                  the sidebar scrolls from how it is now to how it is on that screen
//   { press: "Enter", then: "added" }                     a key is pressed: its name shows by the pointer for a moment
//   { wait: 0.8 }                                         hold for that many seconds
// Typing into a form field (a box in a panel or picker) can name it by a place instead of a selector:
// { type: "24", at: "radius" } (an id like #inspector-input-control-2 can change from one copy to the next).
// With at:, the pointer goes to the field first if it is not there already.
// Text in the writing area (a heading, a paragraph) needs into: a selector and canvas: true. The pointer goes to just
// after where the words will end, unless it is on that block already and clear of the words; stay: true leaves it where it is.
// Nothing is typed while the camera moves, and the camera never leaves while something is being typed in the picture.
// A caption for a step outside the picture waits until the camera starts back out. A caption followed by a new screen
// comes up with that screen, not over the old one.
// steps.mjs can also export `card = { title, kicker, end }`: the words on the opening and closing cards.
// "{seconds}" in the kicker is filled in with the video's real length, to the nearest 5: write
// "WordPress in {seconds} seconds". A number written by hand that is more than 5 out stops the run before the render.
// `export const limit = 40` stops it when the video is longer than that many seconds.
// A place is a name given to snap() in the flow; add @fx,fy to aim inside it ("styles@0.8,0.5").
// Times are worked out so no screen shows for under 0.6 s, no caption for under 1.6 s, and the pointer never jumps.
// Two things are put right by themselves: a screen copied with its sidebar scrolled further down than the one before
// it is shown scrolling there (no { scroll } needed), and on the front of the site the pointer moves off any words it
// was left on by the last click. After a click on a button, the pointer moves off its label when nothing else moves it for a
// while, a cut to another screen included (stay: true on the click leaves it there).
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { measure, textOn } from "./measure.mjs";

const args = process.argv.slice(2), ASK = args[0] === "--length" && !!args.shift(); // ASK: write nothing
const dir = path.resolve(args[0] || ".");
const flowName = (fs.readFileSync(path.join(dir, "flow.mjs"), "utf8").match(/export const name\s*=\s*["']([^"']+)/) || [])[1];
if (!flowName) { console.error("No `export const name` in flow.mjs"); process.exit(1); }
const statesFile = args[1] ? path.resolve(args[1]) : path.join(dir, "assets/captured", flowName, "states.json");
if (!fs.existsSync(statesFile)) { console.error("No copied screens yet. Run first: make.sh --capture " + dir); process.exit(1); }
const ST = JSON.parse(fs.readFileSync(statesFile, "utf8"));
const MK = Object.fromEntries(ST.states.map((s) => [s.name, s.marks]));
const { steps, intro = 1.9, card: words = {}, limit } = await import(pathToFileURL(path.join(dir, "steps.mjs")).href + "?t=" + Date.now());
const card = { ...words };
const problems = [], notes = [];
// Asked for the length while steps.mjs is still another demo's (a new demo starts with the template's): nothing to say
if (ASK) {
  const missing = [...new Set(steps.flatMap((s) => [s.screen, s.then, s.on, s.scroll]).filter((n) => n && !MK[n]))];
  if (missing.length) { console.log(`Length: not worked out, because steps.mjs names screens this flow does not snap (${missing.slice(0, 5).join(", ")}${missing.length > 5 ? ", ..." : ""}).`); process.exit(0); }
}
const copied = (name) => { try { return fs.readFileSync(path.join(path.dirname(statesFile), name + ".html"), "utf8"); } catch (e) { return ""; } };

// Where the typed words will be on their screens, measured in the copies themselves
const view = ST.viewport || { width: 1280, height: 720 };
const textSteps = steps.filter((s) => s.type !== undefined && (s.into || s.at));
{ // the screen each one is typed on: its own, or whichever is showing by then
  let on = ST.states[0].name;
  const list = [];
  for (const s of steps) {
    const at = s.screen || s.scroll || (s.zoom ? on : s.on) || on;
    const m = s.at && MK[at]?.[String(s.at).split("@")[0]];
    if (textSteps.includes(s)) list.push({ on: s.at && !m ? null : at, sel: s.into, canvas: !!s.canvas, text: String(s.type), at: s.into ? null : m && { x: m.x + m.w / 2, y: m.y + m.h / 2 } });
    on = s.then || at;
  }
  const known = list.filter((l) => MK[l.on] && copied(l.on)); // exploring makes no copies to measure in
  const got = known.length ? await measure(path.dirname(statesFile), known, view).catch((e) => (notes.push("could not measure where the typed text sits, so the pointer stays put while typing (" + String(e.message).split("\n")[0] + ")"), null)) : null;
  textSteps.forEach((s, i) => {
    const k = known.indexOf(list[i]);
    if (!got || k < 0) return;
    if (!s.into) { s.words = got[k]; return; } // a field: where its words will be, or null
    s.spot = got[k];
    if (!got[k]) problems.push(`nothing on screen "${list[i].on}" matches into: "${s.into}"${s.canvas ? " in the writing area" : " (text in the writing area needs canvas: true)"}`);
  });
}
// How far each screen's sidebar was scrolled when it was copied (null: it has no sidebar)
const sidebar = Object.fromEntries(ST.states.map((s) => {
  if (s.sidebar !== undefined) return [s.name, s.sidebar]; // from exploring
  const tag = copied(s.name).replace(/srcdoc="[^"]*"/g, "").match(/<div(?=[^>]*class="[^"]*interface-complementary-area[ "])(?:[^>"]|"[^"]*")*>/);
  return [s.name, tag ? Number((tag[0].match(/data-scroll-top="([\d.]+)"/) || [])[1] || 0) : null];
}));
// The front of the site (not wp-admin): where its words are, so the pointer is not left on them
const isFront = (name) => { const b = copied(name).match(/<body(?:[^>"]|"[^"]*")*>/); return !!b && !/\bwp-admin\b/.test(b[0]); };
const fronts = ST.states.map((s) => s.name).filter(isFront);
// How long nothing moves the pointer after a step, and the screens that show meanwhile
const idleAfter = (i) => {
  let t = 0; const over = [steps[i].then];
  for (const n of steps.slice(i + 1)) {
    // a step on a screen of its own cuts to that screen first
    if (n.click || n.point || n.type !== undefined || n.scroll || n.press) { if (n.on && !over.includes(n.on)) (t += 0.6), over.push(n.on); return { t, over }; }
    if (n.screen) (t += 0.6), over.push(n.screen);
    t += n.wait || (n.hold ? n.seconds || 2.5 : 0);
  }
  return { t: Infinity, over };
};
// Clicks on a button that then rest: the pointer would sit on the button's label, through a cut to another screen too
const rests = new Map(steps.flatMap((s, i) => { if (!s.click || !s.then || s.stay) return []; const { t, over } = idleAfter(i); return t >= 1.2 ? [[s, over.filter((n) => MK[n])]] : []; }));
const looked = [...new Set([...fronts, ...[...rests.values()].flat()])].filter((n) => MK[n]);
const frontWords = looked.length ? await textOn(path.dirname(statesFile), looked, view).catch(() => ({})) : {};
// How WordPress sits in the picture and how strong the zooms are, as index.html sets them
const setup = (() => { try { return JSON.parse((fs.readFileSync(path.join(dir, "index.html"), "utf8").match(/data-variable-values='([^']*)'/) || [])[1] || "{}"); } catch (e) { return {}; } })();
const FRAME = setup.frame === "selected" ? { x: 250, y: 62, k: 0.74 } : { x: 163, y: 30, k: 0.83 }, SEEN = 940;
const far = setup.frame === "full" ? 0 : ({ none: 0, calm: 0.45, lively: 1.25 })[setup.zoom] ?? 1;
// How long the camera takes to move in or out (the scene's own: 0.9 s, times the zoom level's pace)
const MOVE = far ? 0.9 * (({ calm: 1.3, lively: 0.7 })[setup.zoom] || 1) : 0;
// The part of the screen the camera shows when it is in on a point (the scene's own sums: see focus() there)
const seen = (cx, cy, scale) => {
  const s = 1 + (scale - 1) * far, X = FRAME.x + cx * 1.5 * FRAME.k, Y = FRAME.y + cy * 1.5 * FRAME.k;
  const x = Math.min(0, Math.max(1920 * (1 - s), 960 - X * s)), y = Math.min(0, Math.max(SEEN * (1 - s), SEEN / 2 - Y * s));
  const ux = (v) => (v - FRAME.x) / FRAME.k / 1.5, uy = (v) => (v - FRAME.y) / FRAME.k / 1.5;
  return { l: ux(-x / s), r: ux((1920 - x) / s), t: uy(-y / s), b: uy((SEEN - y) / s) };
};
// How long typing takes when the step does not say
const typing = (s) => Math.min(3, Math.max(0.5, String(s.type).length * 0.055));
const keysPressed = [], scrolls = [], settles = [], happens = []; // happens: what must be in view, and when

// The window opens on the first screen the steps ask for, which need not be the first one copied
const first = steps.find((s) => s.caption === undefined) || {}, opening = [first.screen, first.on, ST.states[0].name].find((n) => MK[n]);
let cur = intro + 0.4, screen = opening, shownAt = 0, pos = { x: 1010, y: 720 }, P0 = pos;
const shows = [[0, screen]], moves = [], clicks = [], types = [], zooms = [], captions = [];
const place = (on, key) => {
  const [k, f] = String(key).split("@"); const [fx, fy] = f ? f.split(",").map(Number) : [0.5, 0.5];
  if (!MK[on]) problems.push(`no screen "${on}"`); else if (!MK[on][k]) problems.push(`no place "${k}" on screen "${on}" (give it to snap() in the flow)`);
  return { on, k, fx, fy };
};
const show = (s, t, scrolling) => {
  if (!MK[s]) { problems.push(`no screen "${s}"`); return t; }
  if (s === screen && shows.length > 1) return t; // already showing
  // never cut away from a screen before it has been seen for 0.6 s
  if (t - shownAt < 0.6 && s !== screen) t = shownAt + 0.6;
  const was = screen;
  shows.push([+t.toFixed(2), s]); screen = s; shownAt = t;
  // The sidebar is further down on this screen than on the last: a person sees it scroll, so show that, not a jump
  if (!scrolling && s !== was && sidebar[was] !== null && sidebar[s] !== null && sidebar[s] - sidebar[was] > 24) {
    settles.push([s, +(t + 0.35).toFixed(2), +(t + 1.05).toFixed(2), sidebar[was], +t.toFixed(2)]);
    return t + 1.05;
  }
  return t;
};
// The zoom that is on now, and that the next steps may still keep on
const openZoom = () => { const z = zooms[zooms.length - 1]; return far && z && !z.closed && cur >= z[2] - 0.01 && cur < z[3] + MOVE ? z : null; };
const inPic = (z, q) => { const c = spotOf(z[0]), v = seen(c.x, c.y, z[1]); return q.x >= v.l && q.x <= v.r && q.y >= v.t && q.y <= v.b; };
// A step whose place is outside the picture during a zoom waits until the camera is back out
const waitForCamera = (q, what, pause = 0.3) => {
  const z = openZoom();
  if (!z || inPic(z, q)) return;
  z.closed = true;
  if (cur > z[3] + 0.01) return;
  if (z[3] - cur > 0.5) notes.push(`${what} is outside the picture during the zoom before it, so it waits until the camera is back. To see both at once, zoom on both: zoom: ["${z[0].on === null ? "..." : z[0].k}", "..."]`);
  cur = z[3] + pause;
};
// Something in the picture goes on until `until`: the camera stays for it
const stayFor = (until) => { const z = zooms[zooms.length - 1]; if (z && !z.closed && until > z[3]) z[3] = +until.toFixed(2); };
// Where the next step that has a place happens, before the next caption: a point, "zoom", or null
const nextSpot = (i) => {
  let on = screen;
  for (const n of steps.slice(i + 1)) {
    if (n.caption !== undefined) return null;
    if (n.zoom) return "zoom";
    on = n.screen || n.scroll || n.on || on;
    const key = n.click || n.point || n.at;
    if (key) { const [k, f] = String(key).split("@"), [fx, fy] = f ? f.split(",").map(Number) : [0.5, 0.5]; return spotOf({ on, k, fx, fy }); }
    const w = n.spot && (n.spot.text || n.spot.box);
    if (w) return { x: w.x + w.w / 2, y: w.y + w.h / 2 };
    on = n.then || on;
  }
  return null;
};
const spotOf = (p) => { if (p.on === null) return { x: p.k, y: p.fx }; const m = MK[p.on]?.[p.k] || { x: 640, y: 360, w: 0, h: 0 }; return { x: m.x + m.w * p.fx, y: m.y + m.h * p.fy }; };
const glideTo = (p, start) => {
  const q = spotOf(p), to = { x: q.x * 1.5, y: q.y * 1.5 };
  const d = Math.hypot(to.x - pos.x, to.y - pos.y), dur = Math.min(0.9, Math.max(0.4, d / 1400));
  moves.push([+start.toFixed(2), +dur.toFixed(2), p]); pos = to; return start + dur;
};

// The nearest spot to the pointer that is clear of the words (and `avoid`), inside the picture. Null when it is clear already
const clearSpot = (boxes, avoid, z) => {
  const x = pos.x / 1.5, y = pos.y / 1.5, all = avoid ? [...boxes, avoid] : boxes;
  const clear = (x, y) => x > 8 && y > 8 && x < view.width - 24 && y < view.height - 32 && (!z || inPic(z, { x, y })) && !all.some((b) => x + 20 > b.x && x - 4 < b.x + b.w && y + 28 > b.y && y - 4 < b.y + b.h);
  if (clear(x, y)) return null;
  for (let r = 16; r < 900; r += 12) for (let k = 0; k < 24; k++) {
    const a = (k / 24) * 2 * Math.PI, nx = x + r * Math.cos(a), ny = y + r * Math.sin(a);
    if (clear(nx, ny)) return { on: null, k: +nx.toFixed(1), fx: +ny.toFixed(1) };
  }
  return null;
};
// The front of the site has just appeared under a pointer that nothing moves next: off the words, to the nearest clear spot
const offTheWords = (i) => {
  const boxes = fronts.includes(screen) && frontWords[screen];
  if (!boxes) return;
  const next = steps.slice(i + 1).find((s) => s.caption === undefined && s.screen !== screen);
  if (next && (next.click || next.point || next.type !== undefined)) return;
  const to = clearSpot(boxes);
  if (to) cur = Math.max(cur, glideTo(to, Math.max(cur, shownAt + 0.35)));
};
// A button has been clicked and nothing else happens for a while: off its label, so it can be read ("Save" after Publish)
const offTheButton = (s, on) => {
  const m = MK[on]?.[String(s.click).split("@")[0]], boxes = frontWords[screen];
  if (!m || !boxes || fronts.includes(screen) || m.w > 240 || m.h > 60) return;
  // Clear of the words on every screen that shows before the pointer moves again, or at least on this one
  const all = rests.get(s).filter((n) => !fronts.includes(n)).flatMap((n) => frontWords[n] || []);
  const near = clearSpot(boxes, m, openZoom()), both = clearSpot([...boxes, ...all], m, openZoom());
  const far = (p) => Math.hypot(p.k - pos.x / 1.5, p.fx - pos.y / 1.5), to = both && near && far(both) > far(near) + 160 ? near : both || near;
  if (to) glideTo(to, shownAt + 0.35); // during the wait that follows, so the video is no longer for it
};

const costs = []; // how long each step takes, for when the video is too long
for (const [i, s] of steps.entries()) {
  const before = shows.length, began = cur;
  if (s.screen) cur = show(s.screen, cur);
  else if (s.caption !== undefined) {
    const last = captions[captions.length - 1];
    if (last) cur = Math.max(cur, last[1] + 1.6);
    // Words about something outside the picture come up as the camera goes back out, not while it is still in
    const z = openZoom(), spot = z && nextSpot(i);
    if (spot && (spot === "zoom" || !inPic(z, spot))) { cur = Math.max(cur, z[3]); z.closed = true; }
    else if (z && cur > z[3] - 0.3) { cur = Math.max(cur, z[3]); z.closed = true; } // it has been in for its time: the new words are a new step, seen whole
    // A new screen straight after a caption: both together, or the words come up over the old screen
    const n = steps[i + 1] || {}, on = n.screen || (n.click || n.point || n.type !== undefined ? n.on : null);
    if (on && on !== screen && MK[on]) { const went = show(on, cur); cur = shownAt; if (last) last[2] = cur; captions.push([s.caption, cur, null]); cur = Math.max(went, cur + 0.3); }
    else { if (last) last[2] = cur; captions.push([s.caption, cur, null]); cur += 0.3; }
  }
  else if (s.click || s.point) {
    const on = s.on || screen; if (on !== screen) cur = show(on, cur);
    const target = place(on, s.click || s.point);
    waitForCamera(spotOf(target), `the ${s.click ? "click" : "pointer"} on "${s.click || s.point}"`);
    const zoomed = openZoom(), arrive = glideTo(target, cur);
    if (zoomed && arrive > zoomed[3] - 0.3) stayFor(arrive + 0.8); // seen happening, not on the way out
    happens.push([s.click ? "click" : "point", String(s.click || s.point), arrive, arrive, spotOf(place(on, s.click || s.point))]);
    if (s.click) { clicks.push([+arrive.toFixed(2), place(on, s.click)]); cur = arrive + 0.15; if (s.then) cur = show(s.then, arrive + 0.25) + 0.35; else cur += 0.3; }
    else cur = arrive + 0.3;
    if (rests.has(s)) offTheButton(s, on);
  } else if (s.type !== undefined) {
    const on = s.on || screen; if (on !== screen) cur = show(on, cur);
    const secs = s.seconds || typing(s);
    const atp = s.at ? place(on, s.at) : null;
    // Nothing is typed while the camera moves: outside the picture it waits until the camera is back out, inside it until
    // the camera has arrived, and then the camera stays until the last letter
    const goal = s.spot && (s.spot.text || s.spot.box) || (atp && MK[atp.on]?.[atp.k]);
    if (goal) waitForCamera({ x: goal.x + goal.w / 2, y: goal.y + goal.h / 2 }, `typing "${s.type}"`, MOVE);
    const z = zooms[zooms.length - 1], inside = !!openZoom();
    const still = !z || cur < z[2] - 0.01 ? 0 : (inside ? z[2] : z[3]) + MOVE; // the pointer may move before then, the letters not
    // Someone about to type has the pointer on the field, not on the last button they pressed
    const m = atp && MK[on]?.[atp.k], x = pos.x / 1.5, y = pos.y / 1.5;
    const over = m && x >= m.x && x <= m.x + m.w && y >= m.y && y <= m.y + m.h;
    if (m && !over) cur = glideTo(atp, cur) + 0.15;
    if (m && !s.stay && s.words) {
      // In the field, but where the words are about to be: past the last one, or under the field when it is full
      const t = s.words, px = pos.x / 1.5;
      if (px < t.x + t.w + 6) {
        const past = t.x + t.w + 14, fits = past < m.x + m.w - 4;
        const to = fits ? { x: past, y: m.y + m.h / 2 } : { x: m.x + m.w - 6, y: m.y + m.h + 8 };
        if (to.y < view.height - 20 && (!openZoom() || inPic(openZoom(), to))) { cur = Math.max(cur, glideTo({ on: null, k: +to.x.toFixed(1), fx: +to.y.toFixed(1) }, cur) - 0.3); atp.off = !fits; }
      }
    }
    const w = s.spot;
    if (w && !s.at && !s.stay && w.box.h) {
      const b = w.box, onIt = pos.x / 1.5 >= b.x && pos.x / 1.5 <= b.x + b.w && pos.y / 1.5 >= b.y && pos.y / 1.5 <= b.y + b.h;
      // On the block, but where the words are about to be written: a person moves the mouse off the text
      const tx = w.text, covers = tx && pos.x / 1.5 >= tx.x - 6 && pos.x / 1.5 <= tx.x + tx.w + 10 && pos.y / 1.5 >= tx.y - 14 && pos.y / 1.5 <= tx.y + tx.h + 4;
      if (!onIt || covers) {
        // Just after the last word; under it when the line is full, so the pointer never covers the text
        let to = { x: b.x + b.w * 0.8, y: b.y + b.h / 2 };
        if (w.last) { to = { x: w.last.x + w.last.w + 36, y: w.last.y + w.last.h / 2 }; if (to.x > Math.min(b.x + b.w, view.width) - 4) to = { x: Math.min(w.last.x + w.last.w - 20, view.width - 30), y: w.last.y + w.last.h + 16 }; }
        if (to.y < view.height - 8 && to.x > 0) cur = Math.max(cur + 0.1, glideTo({ on: null, k: +to.x.toFixed(1), fx: +to.y.toFixed(1) }, cur) - 0.45); // the first letters come while the mouse is still moving off
        else notes.push(`typing "${s.type}": it is written below the bottom edge of the screen "${on}". Scroll it into view in the flow before the snap`);
      }
    }
    cur = Math.max(cur, still);
    if (inside) stayFor(cur + secs + 0.5);
    const words = w && (w.text || w.box);
    if (words || m) happens.push(["type", s.type, cur, cur + secs, words ? { x: words.x + words.w / 2, y: words.y + words.h / 2 } : { x: m.x + m.w / 2, y: m.y + m.h / 2 }]);
    // The text cursor shows only over something you can type in: that field, or the writing area below the top bars
    const beam = m ? !atp.off : !!s.canvas && pos.y / 1.5 > 96 && pos.x / 1.5 < view.width - 280;
    types.push({ beam, s: on, sel: s.into, at: atp && [atp.k, atp.fx, atp.fy], text: s.type, a: +cur.toFixed(2), b: +(cur + secs).toFixed(2), canvas: !!s.canvas, start: s.start, seed: types.length * 7 + 3 });
    if (!s.into && !s.at) problems.push(`typing "${s.type}" needs into: a selector, or at: a place`);
    if (/editor-post-title/.test(s.into || "") && copied(on).includes(s.type.replace(/&/g, "&amp;")))
      notes.push(`typing "${s.type}": the screen "${on}" already has this title, so its top bar and sidebar show it before it is typed. Type on the screen from before the typing, with then: "${on}"`);
    if (s.at && s.start === "" && copied(on).includes(`value="${s.type}"`))
      notes.push(`typing "${s.type}": the screen "${on}" was copied with this already typed, so anything it changed (search results) shows too early. Type on the screen from before the typing, with then: "${on}"`);
    if (s.then) cur = show(s.then, cur + secs + 0.15) + 0.35;
    else cur += secs + 0.4;
  } else if (s.zoom) {
    const on = s.on || screen;
    let p, scale = s.scale || 1.4;
    if (Array.isArray(s.zoom)) {
      // Several places: the camera goes in as far as it can with all of them in the picture
      const boxes = s.zoom.map((z) => { const q = place(on, z), m = MK[on]?.[q.k]; if (!m) return null; const c = spotOf(q); if (String(z).includes("@")) {
          // Aimed near an edge or a corner ("photo@0.9,0.1"), that edge is what the zoom is for, so it is in the picture
          // too, with a little of what is beside it. An edge outside the window can't be
          const near = (v, lo, hi) => v <= 0.2 ? lo : v >= 0.8 ? hi : null, ex = near(q.fx, m.x, m.x + m.w), ey = near(q.fy, m.y, m.y + m.h);
          const e = { l: c.x - 24, r: c.x + 24, t: c.y - 24, b: c.y + 24 };
          if (ex !== null && ex >= 0 && ex <= view.width) { e.l = Math.min(e.l, ex - 16); e.r = Math.max(e.r, ex + 16); }
          if (ey !== null && ey >= 0 && ey <= view.height) { e.t = Math.min(e.t, ey - 16); e.b = Math.max(e.b, ey + 16); }
          return e;
        }
        // A setting brings its label and its other choices with it (row, measured by the capture)
        const w = m.row || m; return { l: Math.min(m.x, w.x), r: Math.max(m.x + m.w, w.x + w.w), t: Math.min(m.y, w.y), b: Math.max(m.y + m.h, w.y + w.h) }; }).filter(Boolean);
      if (!boxes.length) continue;
      const l = Math.max(0, Math.min(...boxes.map((b) => b.l)) - 16), r = Math.min(view.width, Math.max(...boxes.map((b) => b.r)) + 16);
      const t = Math.max(0, Math.min(...boxes.map((b) => b.t)) - 16), b = Math.min(view.height, Math.max(...boxes.map((b) => b.b)) + 16);
      const fit = Math.min(1920 / ((r - l) * 1.5 * FRAME.k), SEEN / ((b - t) * 1.5 * FRAME.k));
      scale = Math.min(s.scale || 1.6, fit);
      if (scale < 1.08) { notes.push(`zoom on ${s.zoom.join(" and ")}: they are too far apart to zoom in on together, so the camera stays still. Aim at part of a large one ("photo@0.8,0.9")`); continue; }
      p = { on: null, k: +((l + r) / 2).toFixed(1), fx: +((t + b) / 2).toFixed(1) };
      scale = +scale.toFixed(3);
    } else p = place(on, s.zoom);
    // A zoom starts once the last one has come back out and settled, so two in a row never bounce
    const last = zooms.length ? zooms[zooms.length - 1][3] + MOVE + 0.5 : 0;
    if (cur < last) cur = last;
    const secs = s.seconds || 2.5;
    zooms.push([p, scale, +cur.toFixed(2), +(cur + secs).toFixed(2)]);
    zooms[zooms.length - 1].steps = s.seconds === undefined;
    // hold: true waits for the zoom to finish before the next step
    if (s.hold) { cur += secs + MOVE; zooms[zooms.length - 1].closed = true; }
  } else if (s.scroll) {
    if (!MK[s.scroll]) { problems.push(`no screen "${s.scroll}"`); continue; }
    if (cur - shownAt < 0.6) cur = shownAt + 0.6;
    const secs = s.seconds || 0.7;
    scrolls.push([screen, s.scroll, +cur.toFixed(2), +(cur + secs).toFixed(2)]);
    cur = show(s.scroll, cur + secs, true) + 0.35;
  } else if (s.press) {
    keysPressed.push([String(s.press), +cur.toFixed(2), +(cur + 0.9).toFixed(2), Math.round(pos.x), Math.round(pos.y)]);
    if (openZoom()) stayFor(cur + 1.2);
    cur += 0.45;
    if (s.then) cur = show(s.then, cur) + 0.6; else cur += 0.5;
  } else if (s.wait) {
    // A zoom without seconds: is as long as its steps, the waits among them too
    const z = openZoom(); cur += s.wait; if (z && z.steps) stayFor(cur);
  }
  else problems.push("not a step: " + JSON.stringify(s));
  if (shows.length > before) offTheWords(i);
  costs.push([cur - began, s]);
}
const OUTRO = +(Math.max(cur, ...zooms.map((z) => z[3])) + 1.2).toFixed(2), END = +(OUTRO + 2.7).toFixed(2);
if (captions.length) captions[captions.length - 1][2] = OUTRO - 0.2;
// Nothing may happen where the camera is not looking
if (far) for (const [p, scale, a, b] of zooms) {
  const c = spotOf(p), v = seen(c.x, c.y, scale);
  for (const [kind, what, from, to, q] of happens) {
    if (to < a + 0.5 || from > b + 0.2) continue;
    if (q.x < v.l || q.x > v.r || q.y < v.t || q.y > v.b)
      problems.push(`the ${kind} "${what}" happens outside the picture while the camera is zoomed in on "${p.on === null ? "several places" : p.k}": frame both (zoom: ["${p.on === null ? "..." : p.k}", "..."]), use a smaller scale, or let the zoom finish first (hold: true)`);
  }
}
if (String(card.title || "").length > 62) notes.push(`the opening title is ${card.title.length} characters: over about 60 takes three lines. Up to 33 fits on one`);
if (problems.length && ASK) { console.log("Length: not worked out yet. Fix these in steps.mjs (or the flow's snap places):\n  " + [...new Set(problems)].join("\n  ")); process.exit(0); }
if (problems.length) { console.error("Fix these in steps.mjs (or the flow's snap places):\n  " + [...new Set(problems)].join("\n  ")); process.exit(1); }
if (notes.length && !ASK) console.log("Worth a look in steps.mjs:\n  " + [...new Set(notes)].join("\n  "));

// The length, before anything is rendered: over the limit, or not what the opening card says
const tooLong = [];
// Where the time goes: by caption, and the single steps that take longest
const name = (s) => { const [k] = ["type", "click", "point", "zoom", "scroll", "press", "wait", "screen"].filter((k) => s[k] !== undefined); return k === "wait" ? `wait: ${s.wait}` : `${k}: ${JSON.stringify(s[k]).slice(0, 44)}`; };
const whereItGoes = () => {
  const list = captions.map(([w, a, b]) => [b - a, `"${w}"`]);
  const long = costs.map(([d, s], i) => [d, s, i]).filter(([d, s]) => s.caption === undefined && d > 0.05).sort((a, b) => b[0] - a[0]).slice(0, 6);
  const under = (i) => { for (let k = i; k >= 0; k--) if (steps[k].caption !== undefined) return ` (under "${steps[k].caption}")`; return ""; };
  const waits = steps.reduce((t, s) => t + (s.wait || 0), 0);
  // What seconds: adds to a typed step, over leaving it off
  const slow = steps.filter((s) => s.type !== undefined && s.seconds > typing(s) + 0.1).map((s) => `{ type: ${JSON.stringify(s.type).slice(0, 30)}, seconds: ${s.seconds} } takes ${typing(s).toFixed(1)} s without seconds:`);
  return ["  By caption:", ...list.map(([d, w]) => `    ${d.toFixed(1).padStart(5)} s  ${w}`), `    ${(intro + 0.4 + END - OUTRO + 0.2).toFixed(1).padStart(5)} s  the opening and closing cards (fixed)`,
    "  The longest steps:", ...long.map(([d, s, i]) => `    ${d.toFixed(1).padStart(5)} s  { ${name(s)} }${under(i)}`),
    `  All the waits together: ${waits.toFixed(1)} s`, ...slow.map((l) => "  " + l)].join("\n");
};
if (ASK) {
  const over = limit && END > limit;
  console.log(`Length: ${args[1] ? "about " : ""}${args[1] ? Math.round(END) : END} s with steps.mjs as it is${limit ? `, ${over ? "OVER" : "inside"} the ${limit} s limit` : ""}.`);
  if (over) console.log(whereItGoes());
  process.exit(0);
}
if (limit && END > limit) tooLong.push(`The video would be ${END} s, ${(END - limit).toFixed(1)} s over the ${limit} s limit in steps.mjs. Shorten or cut the steps that take longest:\n${whereItGoes()}`);
if (card.kicker) card.kicker = String(card.kicker).replace(/\{seconds\}/g, String(Math.max(5, Math.round(END / 5) * 5)));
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
const D = { shows, moves: moves.map(([t, d, p]) => [t, d, p.on, p.k, p.fx, p.fy]), scrolls, settles, pressed: keysPressed, clicks: clicks.map(([t, p]) => [t, p.on, p.k, p.fx, p.fy]), types, zooms: zooms.map(([p, s, a, b]) => [p.on, p.k, p.fx, p.fy, s, a, b]), captions, P0 };
const story = `      /* ── The demo: written by kit/steps.mjs from steps.mjs. Edit steps.mjs and run it again, not this ── */
      const D = ${JSON.stringify(D)};
      const INTRO = ${intro};
      const T = { outro: ${OUTRO}, end: ${END} };
      const pt = (on, k, fx, fy) => (on === null ? { x: k * ZOOM, y: fx * ZOOM } : at(on, k, fx, fy));
      // A key that is pressed (Enter) shows as a key cap by the pointer
      const cap = document.createElement("div");
      cap.id = "rs-key"; cap.setAttribute("data-layout-ignore", "");
      cap.style.cssText = "position:absolute;z-index:48;opacity:0;padding:12px 22px;border-radius:12px;background:#111;color:#fff;font:600 28px/1 Inter,sans-serif;box-shadow:0 0 0 2px #fff,0 6px 18px rgba(0,0,0,.35);white-space:nowrap";
      $("#rs-pointer").parentNode.appendChild(cap);
      // The panels scrolled differently on two screens: the copies hold each panel's children shifted by how far it was
      const panels = (from, to) => {
        const A = page(from), B = page(to); if (!A || !B || !A.body || !B.body) return null;
        const name = (n) => n.tagName + "." + [...n.classList].join(".");
        const list = [];
        for (const [src, other, flip] of [[B, A, false], [A, B, true]]) src.querySelectorAll("[data-scroll-top]").forEach((n) => {
          if (n === src.documentElement || n === src.body) return;
          const same = [...src.getElementsByTagName(n.tagName)].filter((x) => name(x) === name(n)).indexOf(n);
          const twin = [...other.getElementsByTagName(n.tagName)].filter((x) => name(x) === name(n))[same];
          const node = flip ? n : twin; if (!node || list.some((l) => l.node === node)) return;
          const top = (x) => Number((x && x.getAttribute("data-scroll-top")) || 0);
          const a = top(flip ? n : twin), b = top(flip ? twin : n);
          if (a !== b) list.push({ node, a, b, kids: [...node.children].map((c, i) => [c, c.style.translate, !!(c.style.translate || (n.children[i] && n.children[i].style.translate))]) });
        });
        // Nothing found: the copied page may still be loading, so look again on the next frame
        return list.length ? list : null;
      };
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
        for (const s of D.scrolls) {
          const [from, to, a, b] = s;
          if (!s.found) { if (t < a || t >= b + 0.3) continue; s.found = panels(from, to); if (!s.found) continue; }
          const p = Math.max(0, Math.min(1, (t - a) / (b - a))), e = p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p);
          // Until the scroll, and once it is long over, the screen looks as it was copied
          const during = t >= a && t < b + 0.3;
          for (const f of s.found) for (const [c, was, moves] of f.kids) if (moves) c.style.translate = during ? "0px " + -(f.a + (f.b - f.a) * e) + "px" : was;
        }
        // A screen that arrived with its sidebar further down starts where the last one was, then scrolls
        for (const s of D.settles) {
          const [on, a, b, top, shown] = s;
          if (!s.found) {
            const d = page(on), n = d && d.querySelector(".interface-complementary-area[data-scroll-top]"); if (!n) continue;
            s.found = { to: Number(n.getAttribute("data-scroll-top")), kids: [...n.children].filter((c) => c.style.translate).map((c) => [c, c.style.translate]) };
          }
          if (t < shown || t >= b + 0.3) { if (s.moved) for (const [c, was] of s.found.kids) c.style.translate = was; s.moved = false; continue; }
          const p = Math.max(0, Math.min(1, (t - a) / (b - a))), e = p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p);
          for (const [c] of s.found.kids) c.style.translate = "0px " + -(top + (s.found.to - top) * e) + "px";
          s.moved = true;
        }
        const k1 = D.pressed.find(([, a, b]) => t >= a && t < b);
        cap.style.opacity = k1 ? String(Math.min(1, (t - k1[1]) / 0.12, (k1[2] - t) / 0.2)) : "0";
        if (k1) { label(cap, k1[0]); cap.style.left = k1[3] + 34 + "px"; cap.style.top = k1[4] + 26 + "px"; cap.style.scale = String(t - k1[1] > 0.15 && t - k1[1] < 0.35 ? 0.94 : 1); }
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
// What moves on purpose, for the audit: the camera, a sidebar scrolling, and each click or key press (where it is in the
// picture). None of those is a blink.
// Each zoom moves twice, in at its start and out at its end; a slower zoom level stretches a 0.9 s move to 1.2 s.
const inPicture = (t, q) => {
  const X = FRAME.x + q.x * 1.5 * FRAME.k, Y = FRAME.y + q.y * 1.5 * FRAME.k;
  const z = far ? zooms.find((z) => t >= z[2] && t < z[3]) : null;
  if (!z) return [t, Math.round(X), Math.round(Y)];
  const c = spotOf(z[0]), k = 1 + (z[1] - 1) * far, cx = FRAME.x + c.x * 1.5 * FRAME.k, cy = FRAME.y + c.y * 1.5 * FRAME.k;
  const x = Math.min(0, Math.max(1920 * (1 - k), 960 - cx * k)), y = Math.min(0, Math.max(SEEN * (1 - k), SEEN / 2 - cy * k));
  return [t, Math.round(X * k + x), Math.round(Y * k + y)];
};
fs.writeFileSync(path.join(dir, ".camera-moves.json"), JSON.stringify({
  camera: zooms.flatMap((z) => [[z[2], +(z[2] + 1.3).toFixed(2)], [z[3], +(z[3] + 1.3).toFixed(2)]]),
  scrolls: [...scrolls.map(([, , a, b]) => [a, b]), ...settles.map(([, a, b]) => [a, b])],
  // a key cap dips as it is pressed, beside the pointer: the same thing
  clicks: [...clicks.map(([t, p]) => inPicture(t, spotOf(p))), ...keysPressed.map(([, a, , x, y]) => inPicture(a, { x: (x + 110) / 1.5, y: (y + 50) / 1.5 }))],
}) + "\n");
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
