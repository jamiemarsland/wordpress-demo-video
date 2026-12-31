// Where text will sit in the copied screens once it is typed, so the pointer can go to it. Used by steps.mjs.
//   measure(folder of copied screens, [{ on, sel, canvas, text }], viewport)     (or { on, at: { x, y }, text }: a form field)
// Returns, for each: null when nothing on that screen matches the selector, or { box, text }: the element and the
// typed words, in the screen's own pixels.
import { chromium } from "playwright-core";
import http from "node:http";
import path from "node:path";
import { readFile } from "node:fs/promises";
import { findChrome } from "./chrome.mjs";

const types = { ".html": "text/html", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".woff": "font/woff" };

// The copied screens, served from their folder to a browser: work(page, address of a screen by its name)
async function open(dir, viewport, work) {
  const srv = http.createServer(async (q, r) => {
    const data = await readFile(path.join(dir, path.normalize("/" + decodeURIComponent(q.url.split("?")[0])))).catch(() => null);
    r.writeHead(data ? 200 : 404, { "content-type": types[path.extname(q.url.split("?")[0])] || "application/octet-stream" });
    r.end(data || undefined);
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  let b;
  try {
    b = await chromium.launch({ executablePath: findChrome() });
    return await work(await b.newPage({ viewport }), (name) => `http://127.0.0.1:${srv.address().port}/${encodeURIComponent(name)}.html`);
  } finally { if (b) await b.close(); srv.close(); }
}

// Where the words and buttons are on some screens: { name: [{ x, y, w, h }, ...] }, one box for each line or button. The
// writing area of the editor is a page inside the page: its words are found too
export async function textOn(dir, names, viewport = { width: 1280, height: 720 }) {
  return open(dir, viewport, async (page, address) => {
    const out = {};
    for (const name of names) {
      await page.goto(address(name), { waitUntil: "load" });
      out[name] = await page.evaluate(async () => {
        const boxes = [], hidden = (n) => getComputedStyle(n).visibility === "hidden";
        const look = async (doc, ox, oy) => {
          await doc.fonts.ready;
          const add = (q) => { if (q.width > 1 && q.height > 1 && q.bottom + oy > 0 && q.top + oy < innerHeight) boxes.push({ x: q.left + ox, y: q.top + oy, w: q.width, h: q.height }); };
          const walk = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
          for (let n; (n = walk.nextNode()); ) {
            if (!n.data.trim() || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(n.parentElement.tagName) || hidden(n.parentElement)) continue;
            const r = doc.createRange(); r.selectNodeContents(n);
            for (const q of r.getClientRects()) add(q);
          }
          for (const n of doc.querySelectorAll("button, input, select, textarea")) { const q = n.getBoundingClientRect(); if (q.height < 80 && !hidden(n)) add(q); }
          for (const f of doc.querySelectorAll("iframe")) { let d = null; try { d = f.contentDocument; } catch (e) {} if (d && d.body && !hidden(f)) { const q = f.getBoundingClientRect(); await look(d, ox + q.left, oy + q.top); } }
        };
        await look(document, 0, 0);
        return boxes;
      });
    }
    return out;
  });
}

export async function measure(dir, items, viewport = { width: 1280, height: 720 }) {
  return open(dir, viewport, async (page, address) => {
    const out = [];
    for (const it of items) {
      await page.goto(address(it.on), { waitUntil: "load" });
      out.push(await page.evaluate(async ({ sel, canvas, text, at }) => {
        if (at) { // a form field at a point: where its words will be, from its own font and the space before them
          let n = document.elementFromPoint(at.x, at.y);
          if (n && !/^(INPUT|TEXTAREA)$/.test(n.tagName)) n = n.querySelector("input,textarea");
          if (!n) return null;
          await document.fonts.ready;
          const c = getComputedStyle(n), r = n.getBoundingClientRect(), g = document.createElement("canvas").getContext("2d");
          if (/right|center|end/.test(c.textAlign)) return null;
          g.font = `${c.fontStyle} ${c.fontWeight} ${c.fontSize} ${c.fontFamily}`;
          return { x: r.left + parseFloat(c.paddingLeft) + parseFloat(c.borderLeftWidth), y: r.top, w: g.measureText(text).width, h: r.height };
        }
        const f = canvas && (document.querySelector('iframe[name="editor-canvas"]') || document.querySelector("iframe"));
        const doc = canvas ? f && f.contentDocument : document;
        const n = doc && doc.querySelector(sel);
        if (!n) return null;
        await doc.fonts.ready;
        const o = f ? f.getBoundingClientRect() : { left: 0, top: 0 };
        const rect = (r) => ({ x: r.left + o.left, y: r.top + o.top, w: r.width, h: r.height });
        if (/^(INPUT|TEXTAREA)$/.test(n.tagName)) return { box: rect(n.getBoundingClientRect()), text: null };
        n.textContent = text;
        const range = doc.createRange(); range.selectNodeContents(n);
        const lines = [...range.getClientRects()], last = lines[lines.length - 1];
        return { box: rect(n.getBoundingClientRect()), text: last ? rect(range.getBoundingClientRect()) : null, last: last ? rect(last) : null };
      }, it));
    }
    return out;
  });
}
