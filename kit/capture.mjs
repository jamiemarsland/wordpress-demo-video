// Copies real WordPress screens into static HTML that a demo video can animate.
//
//   node capture.mjs <project>/flow.mjs <project>/assets/captured/<flow name>
//
// A flow drives the real editor (click, type) and calls snap("name") whenever the
// screen is in a state the video needs. Each snap is saved as a self-contained page:
// the real markup, the real styles as the browser applied them, and local copies of
// fonts and images. Nothing in a saved page runs WordPress or any script.
//
// Needs a WordPress to copy from: http://127.0.0.1:9400 unless WP_URL says otherwise.

import { chromium } from "playwright-core";
import { createHash } from "node:crypto";
import { mkdir, writeFile, rm } from "node:fs/promises";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { findChrome } from "./chrome.mjs";
import { explore as exploreScreen } from "./explore.mjs";
import { siteIdentity } from "./helpers.mjs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const WP = process.env.WP_URL || "http://127.0.0.1:9400";
const VIEW = { width: 1280, height: 720 };

// Runs inside the page: the document as the browser currently shows it.
async function serializeInPage(keepLooks) {
  const abs = (css, base) =>
    css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (m, q, u) => {
      if (/^(data:|blob:|#)/.test(u)) return m;
      try { return 'url("' + new URL(u, base).href + '")'; } catch (e) { return m; }
    });
  // A stylesheet file is copied as it was written. The browser's own re-writing of a rule (cssText) rounds numbers
  // to six figures, and WordPress's admin styles have line heights such as 2.30769231: rounded, a button sits a
  // pixel low. Styles written into the page itself, or added by script, have no file, and are read from the browser.
  const sources = new Map();
  const source = async (href) => {
    if (!sources.has(href)) {
      let text = null;
      try { const r = await fetch(href, { cache: "force-cache" }); if (r.ok) text = await r.text(); } catch (e) {}
      // A file that pulls in others by name is left to the browser's reading, which follows them
      if (text && /@import/i.test(text)) text = null;
      sources.set(href, text);
    }
    return sources.get(href);
  };
  const sheetText = async (sheet, base, missing) => {
    if (sheet.disabled) return "";
    const here = sheet.href || base;
    let out = "";
    const written = sheet.href ? await source(sheet.href) : null;
    if (written != null) out = abs(written, here) + "\n";
    else {
      let rules;
      try { rules = sheet.cssRules; } catch (e) { if (sheet.href) missing.push(sheet.href); return ""; }
      for (const r of rules) {
        if (r.type === CSSRule.IMPORT_RULE) { if (r.styleSheet) out += await sheetText(r.styleSheet, here, missing); }
        else out += abs(r.cssText, here) + "\n";
      }
    }
    // A stylesheet linked for print only, or for narrow screens, stays that way
    const media = sheet.media && sheet.media.mediaText;
    return media && media !== "all" ? "@media " + media + " {\n" + out + "}\n" : out;
  };
  const docCss = async (doc, missing) => {
    let css = "";
    for (const s of [...doc.styleSheets, ...(doc.adoptedStyleSheets || [])]) css += await sheetText(s, doc.baseURI, missing);
    return css;
  };
  const attrs = (elm) => [...elm.attributes].map((a) => a.name + '="' + a.value.replace(/&/g, "&amp;").replace(/"/g, "&quot;") + '"').join(" ");
  // Keep how far each panel was scrolled. A copy has no scroll position, and setting one while the
  // video renders does not hold on every frame, so the offset is written into the copy itself:
  // the panel's children are shifted up by the amount it was scrolled.
  const keepScroll = (root, doc) => {
    const live = [doc.documentElement, ...doc.documentElement.querySelectorAll("*")];
    const copy = [root, ...root.querySelectorAll("*")];
    if (live.length !== copy.length) return;
    live.forEach((n, i) => {
      const top = n.scrollTop, left = n.scrollLeft;
      if (!top && !left) return;
      copy[i].setAttribute("data-scroll-top", String(top));
      // The page itself: move the body up, in a way that leaves pinned things (the admin bar) pinned
      if (n === doc.scrollingElement || n === doc.documentElement || n === doc.body) {
        const body = copy[0].querySelector("body");
        if (body && getComputedStyle(doc.body).position === "static") {
          body.style.setProperty("position", "relative");
          body.style.setProperty("top", -top + "px");
          body.style.setProperty("left", -left + "px");
          // Something pinned to the window with no place given (the admin menu) sits where it would have been in
          // the page, so it would move up with the body. Give each pinned thing the place it has right now.
          live.forEach((m, k) => {
            const cs = getComputedStyle(m);
            if (cs.position !== "fixed" || cs.display === "none") return;
            const r = m.getBoundingClientRect();
            copy[k].style.setProperty("top", r.top - (parseFloat(cs.marginTop) || 0) + "px");
            copy[k].style.setProperty("left", r.left - (parseFloat(cs.marginLeft) || 0) + "px");
          });
          return;
        }
      }
      [...n.children].forEach((child, j) => {
        const pos = getComputedStyle(child).position;
        if (pos === "fixed" || pos === "sticky") return;
        const c = copy[i].children[j];
        if (c) c.style.setProperty("translate", -left + "px " + -top + "px");
      });
    });
  };
  // A copy has no mouse over it and no keyboard focus. Whatever had them when the screen was copied is marked, and
  // the saved styles are written so a marked element looks the way it did (see `wearable` further down).
  const keepLook = (root, doc) => {
    if (!keepLooks) return;
    const live = [doc.documentElement, ...doc.documentElement.querySelectorAll("*")];
    const copy = [root, ...root.querySelectorAll("*")];
    if (live.length !== copy.length) return;
    const place = new Map(live.map((n, i) => [n, i]));
    for (const look of ["hover", "focus", "focus-visible", "focus-within", "active"]) {
      let hit = [];
      try { hit = doc.querySelectorAll(":" + look); } catch (e) {}
      for (const n of hit) if (place.has(n)) copy[place.get(n)].setAttribute("data-look-" + look, "");
    }
  };
  const clean = (root, doc) => {
    keepScroll(root, doc);
    // Keep what the user typed or ticked
    const live = [...doc.querySelectorAll("input, textarea, select")];
    const copy = [...root.querySelectorAll("input, textarea, select")];
    live.forEach((n, i) => {
      const c = copy[i];
      if (!c) return;
      if (n.tagName === "TEXTAREA") c.textContent = n.value;
      else if (n.tagName === "SELECT") [...c.options].forEach((o, j) => o.toggleAttribute("selected", n.options[j].selected));
      else if (n.type === "checkbox" || n.type === "radio") c.toggleAttribute("checked", n.checked);
      else c.setAttribute("value", n.value);
    });
    root.querySelectorAll("script, noscript, link, style, meta, title, base").forEach((n) => n.remove());
    root.querySelectorAll("img").forEach((n) => {
      n.removeAttribute("srcset");
      n.removeAttribute("loading");
      if (n.getAttribute("src")) { try { n.setAttribute("src", new URL(n.getAttribute("src"), doc.baseURI).href); } catch (e) {} }
    });
    root.querySelectorAll("*").forEach((n) => {
      for (const a of [...n.attributes]) if (/^on/i.test(a.name)) n.removeAttribute(a.name);
      // contenteditable stays: WordPress's own rules ask about it (a block being written in has no focus outline)
    });
  };

  const missing = [];
  const out = { css: await docCss(document, missing), missing, frames: [], views: [], stills: [] };
  // Something with no markup to copy (Studio's site preview, a player from another site such as YouTube):
  // leave a picture frame in its place, filled with a screenshot of that area.
  const still = (liveNode, copyNode, dx, dy, doc) => {
    const r = liveNode.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) { copyNode.remove(); return; }
    out.views.push({ x: r.x + dx, y: r.y + dy, width: r.width, height: r.height });
    if (liveNode.tagName === "IFRAME") {
      // Stays a frame, so WordPress's own rules for it (its size, its place in the block) still apply; it is just empty
      const was = copyNode.getAttribute("style") || "";
      for (const a of ["src", "srcdoc", "style", "sandbox", "allow"]) copyNode.removeAttribute(a);
      copyNode.setAttribute("data-capture-view", String(out.views.length - 1));
      copyNode.setAttribute("style", was);
      out.stills.push(liveNode.getAttribute("title") || liveNode.getAttribute("src") || "a frame from another site");
      return;
    }
    const img = doc.createElement("div");
    img.setAttribute("data-capture-view", String(out.views.length - 1));
    img.setAttribute("style", "width:" + r.width + "px;height:" + r.height + "px");
    copyNode.replaceWith(img);
  };
  const readable = (f) => {
    try { return f.contentDocument && f.contentDocument.body ? f.contentDocument : null; } catch (e) { return null; }
  };
  const root = document.documentElement.cloneNode(true);
  keepLook(root, document);
  const liveFrames = [...document.querySelectorAll("iframe")];
  const copyFrames = [...root.querySelectorAll("iframe")];
  for (let i = 0; i < liveFrames.length; i++) {
    const f = liveFrames[i], c = copyFrames[i];
    const inner = readable(f);
    if (!inner) { still(f, c, 0, 0, document); continue; }
    const at = f.getBoundingClientRect();
    const innerRoot = inner.documentElement.cloneNode(true);
    keepLook(innerRoot, inner);
    // Frames inside a frame (an embedded video in the post): readable ones are dropped, the rest become stills
    const deepLive = [...inner.querySelectorAll("iframe")], deepCopy = [...innerRoot.querySelectorAll("iframe")];
    deepLive.forEach((d, k) => {
      const hasContent = !readable(d) || readable(d).body.childElementCount > 0;
      if (hasContent) still(d, deepCopy[k], at.x + f.clientLeft, at.y + f.clientTop, inner);
      else deepCopy[k].remove();
    });
    clean(innerRoot, inner);
    out.frames.push({
      css: await docCss(inner, missing),
      htmlAttrs: attrs(innerRoot),
      bodyAttrs: attrs(innerRoot.querySelector("body")),
      body: innerRoot.querySelector("body").innerHTML,
    });
    c.removeAttribute("src");
    c.removeAttribute("srcdoc");
    c.setAttribute("data-capture-frame", String(out.frames.length - 1));
  }
  const copyViews = [...root.querySelectorAll("webview")];
  [...document.querySelectorAll("webview")].forEach((v, i) => still(v, copyViews[i], 0, 0, document));
  clean(root, document);
  out.htmlAttrs = attrs(root);
  out.bodyAttrs = attrs(root.querySelector("body"));
  out.body = root.querySelector("body").innerHTML;
  return out;
}

// Saved pages hold still: animations jump straight to their end state, nothing eases, no text caret.
const FREEZE = "*,*::before,*::after{animation-duration:0.001s!important;animation-delay:0s!important;animation-iteration-count:1!important;transition:none!important;caret-color:transparent!important}::-webkit-scrollbar{display:none}";

export async function run(flowFile, outArg) {
  const flow = await import(pathToFileURL(path.resolve(flowFile)).href);
  // Exploring copies nothing, so it leaves the demo's real copies alone
  const outDir = process.env.EXPLORE ? path.join(path.dirname(path.resolve(flowFile)), "explore", "run") : path.resolve(outArg || flow.out || path.join("captured", flow.name));
  // Only ever clear a folder that an earlier copy made
  if (existsSync(outDir) && readdirSync(outDir).length && !existsSync(path.join(outDir, "states.json"))) {
    throw new Error("Refusing to overwrite " + outDir + ": it is not a folder of copied screens.");
  }
  await rm(outDir, { recursive: true, force: true });
  await mkdir(path.join(outDir, "files"), { recursive: true });

  // A flow normally drives WordPress in a browser the kit starts. A flow that exports
  // `app = { connect, match }` instead attaches to a desktop app built on web technology
  // (WordPress Studio) that was started with a debugging port, and copies its window.
  const app = flow.app || null;
  const view = (app && app.viewport) || flow.viewport || VIEW;
  let browser, context, page;
  if (app) {
    browser = await chromium.connectOverCDP(app.connect);
    context = browser.contexts()[0];
    page = context.pages().find((p) => p.url().includes(app.match || ""));
    if (!page) throw new Error("No window matching " + app.match + " at " + app.connect);
    await page.setViewportSize(view);
  } else {
    browser = await chromium.launch({ executablePath: findChrome() });
    context = await browser.newContext({ viewport: view, deviceScaleFactor: 2 });
    context.setDefaultNavigationTimeout(90000); // the test WordPress can stall for a while on a busy computer
    page = await context.newPage();
    // Leaving an editor with unsaved changes asks "Leave site?", and the next goto waits on it for ever. A demo
    // never needs that answer, so it is always yes. Other dialogs are dismissed as Playwright would, unless the
    // flow listens for them itself.
    // A WordPress that isn't signed in sends every screen to the login page, and the flow then fails somewhere
    // unrelated. Say why, once, as soon as it happens.
    // WordPress's own error for a refused request is a plain object, and Playwright reports that as "page.evaluate: Object".
    // Keep what WordPress last answered with an error, and say that instead.
    let refused = null;
    page.on("response", (r) => {
      if (r.status() < 400 || !/\/wp-json\/|rest_route=/.test(r.url())) return;
      const q = r.request();
      refused = { what: (q.headers()["x-http-method-override"] || q.method()) + " " + decodeURIComponent(r.url().replace(/^https?:\/\/[^/]+/, "").split(/[?&]_locale/)[0]), status: r.status(),
        said: r.text().then((t) => { try { return JSON.parse(t).message || ""; } catch (e) { return t.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 160); } }).catch(() => "") };
    });
    const evaluate = page.evaluate.bind(page);
    page.evaluate = async (...args) => {
      refused = null;
      try { return await evaluate(...args); } catch (e) {
        if (!refused || !/^(page\.evaluate: )?Object\b/.test(e.message || "")) throw e;
        const said = await refused.said;
        const err = new Error(`WordPress answered ${refused.status} to ${refused.what}${said ? ": " + said : ""}` + (refused.status >= 500 ? " (if it keeps happening, start WordPress again)" : ""));
        err.status = refused.status; throw err;
      }
    };
    let toldLogin = false;
    page.on("framenavigated", (f) => {
      if (toldLogin || f !== page.mainFrame() || !/\/wp-login\.php/.test(f.url())) return;
      toldLogin = true;
      console.error("\nWordPress sent the flow to its login page: it isn't signed in. Start it with --login, or, with a blueprint,\n" +
        'put "login": true in the blueprint itself (the CLI ignores --login when there is one), then start it again.\n');
    });
    page.on("dialog", (d) => {
      if (d.type() === "beforeunload") return d.accept().catch(() => {});
      if (page.listenerCount("dialog") === 1) d.dismiss().catch(() => {});
    });
  }
  // The test site's address never shows: `export const address = "rye.blog"` in the flow says what stands in its place,
  // whole, inside a link's own query, or bare. The flow's own `replace` rules come first. A site on this computer gets a
  // stand-in when the flow names none; any other site keeps its own address.
  const host = new URL(WP).host, local = /^(127\.0\.0\.1|localhost|\[::1\])(:|$)/.test(host);
  const address = app ? null : flow.address ? String(flow.address).replace(/^https?:\/\//, "").replace(/\/+$/, "") : local && !flow.replace ? "your-site.blog" : null;
  if (address && !flow.address) console.log('  The site\'s address shows as your-site.blog. To choose one: export const address = "rye.blog" in flow.mjs.');
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const rules = [...(flow.replace || []), ...(address ? [
    [new RegExp("https?://" + esc(host), "g"), "https://" + address],
    [new RegExp("https?%3A%2F%2F" + esc(encodeURIComponent(host)), "gi"), "https%3A%2F%2F" + address],
    [new RegExp(esc(host), "g"), address],
  ] : [])];
  // What gives a new WordPress away, told once at the end with the screens it is on
  const leftovers = [
    { on: [], find: /My WordPress Website/, say: 'the site is still called "My WordPress Website": give openEditor or siteEditor { site, user }' },
    { on: [], find: /wp-block-pages-list__item__link[^>]*>\s*Sample Page/, say: 'WordPress\'s "Sample Page" is in the site\'s menu: await removePosts(page, ["Sample Page"], { type: "pages" }) in the setup' },
  ];
  const fileCache = new Map();
  const states = [];
  let data = null; // anything else the flow wants the video to know

  // Save a font or image next to the pages and return its new relative address
  async function localFile(url) {
    if (fileCache.has(url)) return fileCache.get(url);
    let rel = url;
    try {
      let buf = null, kind = "";
      if (/^https?:/.test(url) && !app) {
        const res = await context.request.get(url, { timeout: 15000 });
        if (res.ok()) { buf = await res.body(); kind = (res.headers()["content-type"] || "").split(";")[0].trim(); }
      } else {
        // Files inside an app can only be read by the app's own window
        const b64 = await page.evaluate(async (u) => {
          const r = await fetch(u);
          if (!r.ok) return null;
          const bytes = new Uint8Array(await r.arrayBuffer());
          let out = "";
          for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
          return btoa(out);
        }, url);
        if (b64) buf = Buffer.from(b64, "base64");
      }
      if (buf) {
        const byKind = { "image/png": ".png", "image/jpeg": ".jpg", "image/gif": ".gif", "image/webp": ".webp", "image/svg+xml": ".svg", "image/avif": ".avif", "font/woff2": ".woff2", "font/woff": ".woff" };
        const ext = (new URL(url).pathname.match(/\.[a-z0-9]{2,5}$/i) || [byKind[kind] || ".bin"])[0];
        const name = createHash("sha1").update(url).digest("hex").slice(0, 12) + ext;
        await writeFile(path.join(outDir, "files", name), buf);
        rel = "files/" + name;
      }
    } catch (e) {}
    fileCache.set(url, rel);
    return rel;
  }
  async function localize(text, pattern) {
    const urls = new Set();
    for (const m of text.matchAll(pattern)) if (/^(https?|file|app|studio)[a-z-]*:/.test(m[1])) urls.add(m[1]);
    // In markup an address is written with &amp; for &. Fetch the address the browser used, not the written form
    // (Gravatar, sent "&amp;d=mm", ignores the d and returns its own logo in place of the plain grey figure).
    for (const u of urls) fileCache.set(u, await localFile(u.replace(/&amp;/g, "&")));
    return text.replace(pattern, (m, u) => (fileCache.has(u) ? m.replace(u, fileCache.get(u)) : m));
  }
  // Pictures in the markup: <img> tags, and backgrounds set in a style attribute (written three ways)
  async function pictures(text) {
    for (const pattern of [/<img[^>]+src="([^"]+)"/g, /url\(&quot;([^&)]+)&quot;\)/g, /url\('([^')]+)'\)/g, /style="[^"]*?url\(([^)"'&\s]+)\)/g]) text = await localize(text, pattern);
    return text;
  }
  // WordPress's rules for :hover, :focus and :active also apply to whatever the copy marks as having had that look.
  // Left alone: "(hover:hover)" in a media query, and a rule on part of an element (::-webkit-scrollbar-thumb:hover),
  // where the longer form is not allowed and would throw the whole rule away.
  const wearable = (css) =>
    css.replace(/(?<!\((?:any-)?hover)(?<!::[\w-]+)(?<!:(?:before|after)):(hover|focus-visible|focus-within|focus|active)(?![\w-])/g, (m, look) => ":is(:" + look + ",[data-look-" + look + "])");
  async function saveCss(css) {
    css = await localize(css, /url\("([^"]+)"\)/g);
    css = swapAll(wearable(css)).replace(/url\("files\//g, 'url("../files/');
    const name = createHash("sha1").update(css).digest("hex").slice(0, 12) + ".css";
    await mkdir(path.join(outDir, "css"), { recursive: true });
    await writeFile(path.join(outDir, "css", name), css);
    return "css/" + name;
  }
  // The saveCss above uses this too, so it is declared as a function
  function swapAll(text) { return rules.reduce((t, [from, to]) => t.replace(from, to), text); }
  // A post that is not on a pretty address is linked as ?p=12. In the video it gets the address it would have on a real
  // site (/our-menu/), each its own, on whatever address the flow's rules put in place of the test site's.
  const slugs = new Map();
  const plain = /\/\?(?:p|page_id)=(\d+)(?:(?:&amp;|&)[\w=;&%-]*)?/g;
  async function learnSlugs(texts) {
    if (app) return;
    const ids = [...new Set(texts.flatMap((t) => [...t.matchAll(plain)].map((m) => m[1])))].filter((id) => !slugs.get(id)?.kept);
    if (!ids.length) return;
    const found = await page.evaluate(async (ids) => {
      const get = async (type, id) => {
        if (window.wp && wp.apiFetch) return wp.apiFetch({ path: `/wp/v2/${type}/${id}?context=edit` });
        const r = await fetch(`/?rest_route=/wp/v2/${type}/${id}`); if (!r.ok) throw 0; return r.json();
      };
      const out = {};
      for (const id of ids) for (const type of ["posts", "pages"]) {
        const p = await get(type, id).catch(() => null);
        if (p) { out[id] = { slug: p.slug || p.generated_slug || "", kept: p.status === "publish" }; break; }
      }
      // A draft has no address yet: take the one the editor will give it, from its title
      const ed = window.wp && wp.data && wp.data.select("core/editor");
      const now = ed && ed.getCurrentPostId && ed.getCurrentPostId();
      if (now && ids.includes(String(now)) && !(out[now] && out[now].kept)) {
        const slug = ed.getEditedPostSlug && String(ed.getEditedPostSlug() || "");
        if (slug && slug !== String(now)) out[now] = { slug, kept: false };
      }
      return out;
    }, ids).catch(() => ({}));
    for (const id in found) if (found[id].slug && !/^auto-draft/.test(found[id].slug)) slugs.set(id, found[id]);
  }
  const siteNow = swapAll(WP);
  const swap = (text) => swapAll(text).split(siteNow).map((part, i) => (i ? part.replace(/^\/\?(?:p|page_id)=(\d+)(?:(?:&amp;|&)[\w=;&%-]*)?/, (m, id) => (slugs.has(id) ? "/" + slugs.get(id).slug + "/" : m)) : part)).join(siteNow);
  const escAttr = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

  // marks: named places on the screen (Playwright locators) the video's pointer will go to
  // hover: false leaves out the look of whatever the mouse is over or the keyboard is in (use it when the script's
  // mouse was left somewhere the video's pointer will not be)
  // What is on the screen and how to click it (see explore.mjs). Saved in the demo's explore/ folder.
  const exploreDir = path.join(path.dirname(path.resolve(flowFile)), "explore");
  const explore = (label = "screen") => exploreScreen(page, label, { dir: exploreDir });
  const exploring = !!process.env.EXPLORE;
  // Screens named like one of the scene's own parts ("bg", "caption") would take its place in the video: stop at the
  // first one, not after everything has been copied
  const taken = new Set();
  const scene = path.join(path.dirname(path.resolve(flowFile)), "compositions");
  if (existsSync(scene)) for (const f of readdirSync(scene).filter((f) => f.endsWith(".html"))) for (const m of readFileSync(path.join(scene, f), "utf8").matchAll(/<(\w+)[^>]*\bid="rs-([\w-]+)"/g)) if (m[1] !== "iframe") taken.add(m[2]);
  async function snap(name, marks = {}, { hover = true } = {}) {
    if (taken.has(name)) throw new Error(`"${name}" can't be a screen's name: the video's own parts use it. Call it "${name}-shot", here and in steps.mjs.`);
    // A helper such as field() has to be awaited; one given without await is waited for here
    marks = { ...marks };
    for (const key in marks) {
      marks[key] = await marks[key];
      if (!marks[key] || typeof marks[key].first !== "function") throw new Error(`snap("${name}"): the place "${key}" is not something on the page (a Playwright locator). It is ${marks[key] === null ? "null" : typeof marks[key]}.`);
    }
    await page.waitForTimeout(350);
    // make.sh --explore: no copy, only the list of what is on each screen the flow snaps
    if (exploring) {
      // The places and how far the sidebar is scrolled are kept too: enough to say how long the video would be
      const found = {};
      for (const [key, loc] of Object.entries(marks)) {
        const b = await loc.first().boundingBox({ timeout: 4000 }).catch(() => null);
        if (b) found[key] = { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
        else console.warn("  no place found for", key, "in", name);
      }
      const side = await page.evaluate(() => { const n = document.querySelector(".interface-complementary-area"); return n ? n.scrollTop : null; }).catch(() => null);
      await explore(name);
      const again = states.findIndex((s) => s.name === name); if (again >= 0) states.splice(again, 1);
      states.push({ name, marks: found, sidebar: side });
      return;
    }
    // Let fonts finish loading and the screen draw once more, so two runs copy the same thing
    await page.evaluate(() => Promise.all([document.fonts.ready, new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))])).catch(() => {});
    const places = {};
    for (const [key, loc] of Object.entries(marks)) {
      const b = await loc.first().boundingBox({ timeout: 4000 }).catch(() => null);
      if (b) {
        places[key] = { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
        // A setting in a sidebar or pop-up: the whole of it, with its label and its other choices, so a zoom can keep
        // them in the picture
        const row = await loc.first().evaluate((n) => {
          if (n.ownerDocument !== document || !n.closest(".interface-complementary-area, .components-popover")) return null;
          let row = null;
          for (let p = n; p && !p.matches(".interface-complementary-area, .components-panel__body, .components-tools-panel, .components-popover"); p = p.parentElement)
            if (p.matches("fieldset, .components-base-control, .components-input-control, .components-tools-panel-item, .components-panel__row") && p.getBoundingClientRect().height <= 170) row = p;
          if (!row) return null;
          const r = row.getBoundingClientRect();
          return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
        }).catch(() => null);
        if (row) places[key].row = row;
        // The video shows only the window: a place past its edge cannot be pointed at (clicking it would also scroll the page)
        if (b.y + b.height / 2 > view.height || b.x + b.width / 2 > view.width || b.y + b.height / 2 < 0 || b.x + b.width / 2 < 0)
          console.warn("  the place", key, "in", name, "is outside the " + view.width + "x" + view.height + " window (at " + Math.round(b.x) + "," + Math.round(b.y) + "): scroll it into view and snap again, or use the keyboard (Enter in a form)");
      } else console.warn("  no place found for", key, "in", name);
    }
    const d = await page.evaluate(serializeInPage, hover);
    await learnSlugs([d.body, ...d.frames.map((f) => f.body)]);
    for (const href of d.missing) console.warn("  could not read styles from", href);
    for (const what of d.stills || []) console.warn("  shown as a still picture in", name + ":", what, "(it comes from another site, so there is nothing to copy)");
    // One picture of the whole window, shown through the area of each thing that has no markup to copy
    const viewFile = "files/view-" + name + ".png";
    if ((d.views || []).length) await page.screenshot({ path: path.join(outDir, viewFile) });
    const fillViews = (text) =>
      text.replace(/data-capture-view="(\d+)" style="/g, (m, i) => {
        const v = d.views[Number(i)];
        return m + "background:url(" + viewFile + ") " + -v.x + "px " + -v.y + "px / " + view.width + "px " + view.height + "px no-repeat;";
      });
    const frames = [];
    for (const f of d.frames) {
      const css = await saveCss(f.css);
      const body = fillViews(swap(await pictures(f.body)));
      frames.push(`<!doctype html><html ${f.htmlAttrs}><head><meta charset="utf-8"><link rel="stylesheet" href="${css}"><style>${FREEZE}</style></head><body ${f.bodyAttrs}>${body}</body></html>`);
    }
    const css = await saveCss(d.css);
    let body = fillViews(swap(await pictures(d.body)));
    body = body.replace(/data-capture-frame="(\d+)"/g, (m, i) => `srcdoc="${escAttr(frames[Number(i)])}"`);
    const html = `<!doctype html><html ${d.htmlAttrs}><head><meta charset="utf-8"><title>${name}</title><link rel="stylesheet" href="${css}"><style>${FREEZE}</style></head><body ${d.bodyAttrs}>${body}</body></html>`;
    await writeFile(path.join(outDir, name + ".html"), html);
    if (!app && html.includes(new URL(WP).host)) console.warn("  the test site's address (" + new URL(WP).host + ") is still in", name + ': set export const address = "..." in flow.mjs, or add a rule for it to `replace`');
    if (!app) for (const l of leftovers) if ([d.body, ...d.frames.map((f) => f.body)].some((t) => l.find.test(t))) l.on.push(name);
    await page.screenshot({ path: path.join(outDir, name + ".png") });
    const again = states.findIndex((s) => s.name === name);
    if (again >= 0) { states.splice(again, 1); console.warn(`  "${name}" was snapped twice: the second copy replaced the first. Give one of them another name.`); }
    states.push({ name, marks: places });
    console.log("  saved", name, Math.round(html.length / 1024) + " KB");
  }

  // Open the editor in a known, clean state
  // Press, drag and let go with the real mouse, measuring as it goes, so the video can replay the drag from real numbers.
  //   from       a point { x, y } on the page, or a Playwright locator (its centre is used)
  //   to         the same, or { dx, dy }: that far from where it pressed
  //   read       async () => ({ ... }): what to measure on the live page at each step (a size, a position)
  //   snapWhen   (reading, step) => a value, or nothing. A copy is taken, with the button still held, each time the
  //              value changes to a new one. Return something that changes only when the screen really changes
  //              (where the drop line is), or `true` from some step on for a single copy.
  //   as         what those copies are called: "<as>-0", "<as>-1", ...
  //   settled    (reading) => true once a reading can be trusted (WordPress eases some things in); waited for briefly
  // Returns { from, to, steps: [{ step, x, y, ...reading }], snaps: [{ name, step }] }. Return it from the flow so
  // the scene gets it as data: see references/drag.md and examples/drag-and-resize.
  async function drag(from, to, { steps = 24, wait = 60, read, snapWhen, as = "drag", settled, marks = {} } = {}) {
    const point = async (p, origin) => {
      if (p && typeof p.boundingBox === "function") {
        const b = await p.boundingBox();
        if (!b) throw new Error("drag: nothing on screen to press or drop on");
        return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
      }
      if (origin && p && "dx" in p) return { x: origin.x + p.dx, y: origin.y + (p.dy || 0) };
      return p;
    };
    const a = await point(from);
    const b = await point(to, a);
    const log = [], snaps = [];
    let last;
    const measure = async () => {
      let r = read ? await read() : {};
      for (let k = 0; settled && !settled(r) && k < 12; k++) { await page.waitForTimeout(80); r = await read(); }
      return r;
    };
    await page.mouse.move(a.x, a.y);
    await page.waitForTimeout(250);
    log.push({ step: 0, x: a.x, y: a.y, ...(await measure()) });
    await page.mouse.down();
    try {
      for (let i = 1; i <= steps; i++) {
        const x = a.x + ((b.x - a.x) * i) / steps, y = a.y + ((b.y - a.y) * i) / steps;
        await page.mouse.move(x, y);
        await page.waitForTimeout(wait);
        const r = await measure();
        log.push({ step: i, x, y, ...r });
        const sign = snapWhen ? snapWhen(r, i) : null;
        if (sign != null && sign !== false && String(sign) !== last) {
          last = String(sign);
          const name = as + "-" + snaps.length;
          await snap(name, marks);
          snaps.push({ name, step: i });
        }
      }
    } finally {
      await page.mouse.up();
    }
    await page.waitForTimeout(600);
    return { from: a, to: b, steps: log, snaps };
  }

  // patterns: true keeps the "Choose a pattern" window that a new page opens with (off by default).
  // prepublish: true keeps WordPress's "Are you ready to publish?" step. It is off by default, so Publish is one click.
  // preferences: the editor's own Preferences, by their WordPress names, e.g. { fixedToolbar: true, focusMode: true,
  // distractionFree: true, showBlockBreadcrumbs: false, showListViewByDefault: true }. A name with a slash sets another
  // group, e.g. { "core/edit-post/fullscreenMode": false }.
  async function openEditor(urlPath, { site, user, prepublish = false, patterns = false, preferences = {} } = {}) {
    await page.goto(WP + urlPath, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".editor-header", { timeout: 90000 });
    // The editor's own settings: no welcome guides, one-click publishing, and whatever the flow asked for
    const settings = () => page.evaluate(({ prepublish, patterns, preferences }) => {
      const set = wp.data.dispatch("core/preferences").set;
      for (const scope of ["core/edit-post", "core/edit-site"]) {
        for (const key of ["welcomeGuide", "welcomeGuideStyles", "welcomeGuidePage", "welcomeGuideTemplate"]) set(scope, key, false);
      }
      set("core", "isPublishSidebarEnabled", !!prepublish);
      // A new page opens a "Choose a pattern" window over the editor; a demo starts from a blank page unless it asks
      set("core", "enableChoosePatternModal", !!patterns);
      // WordPress remembers which sidebar panels (Categories, Tags) were left open, so an earlier run would change
      // what this one shows. Start as a new WordPress does: only the first panel open.
      set("core", "openPanels", ["post-status"]);
      for (const [name, value] of Object.entries(preferences)) {
        const cut = name.lastIndexOf("/");
        set(cut < 0 ? "core" : name.slice(0, cut), name.slice(cut + 1), value);
      }
    }, { prepublish, patterns, preferences });
    await settings();
    await siteIdentity(page, { site, user });
    await page.waitForTimeout(800);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector(".editor-header", { timeout: 90000 });
    await page.waitForSelector('iframe[name="editor-canvas"]');
    // Set them again: WordPress 7.1 can forget them when the page reloads, and then a welcome guide covers the editor
    await settings();
    await page.waitForTimeout(2500);
    return page.frameLocator('iframe[name="editor-canvas"]');
  }

  console.log("Capturing", flow.name, "from", app ? app.connect : WP);
  try {
    data = (await flow.default({ page, snap, drag, openEditor, explore, WP })) || null;
  } catch (e) {
    // Show what was on the screen when it broke: the names and locators that would have worked
    console.error("\nThe flow stopped: " + (e.message || e).split("\n")[0]);
    if (!app) await explore("failed").catch((x) => console.error("  (could not list the screen: " + x.message + ")"));
    throw e;
  } finally {
    const wpVersion = await page.evaluate(() => (document.body.className.match(/version-([\d-]+)/) || [])[1] || "").catch(() => "");
    const summary = { name: flow.name, viewport: view, wordpress: wpVersion.replace(/-/g, "."), states, data };
    await writeFile(path.join(outDir, "states.json"), JSON.stringify(summary, null, 2));
    // The same facts as a script, because a video may not fetch files while it renders
    await writeFile(path.join(outDir, "states.js"), "window.__captured = window.__captured || {};\nwindow.__captured[" + JSON.stringify(flow.name) + "] = " + JSON.stringify(summary) + ";\n");
    await browser.close(); // for an app this only detaches; the app keeps running
  }
  for (const l of leftovers) if (l.on.length) console.warn(`  On ${[...new Set(l.on)].join(", ")}: ${l.say}.`);
  console.log("Done:", outDir);
}

if (process.argv[2]) await run(process.argv[2], process.argv[3]);
