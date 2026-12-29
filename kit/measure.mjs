// Where text will sit in the copied screens once it is typed, so the pointer can go to it. Used by steps.mjs.
//   measure(folder of copied screens, [{ on, sel, canvas, text }], viewport)
// Returns, for each: null when nothing on that screen matches the selector, or { box, text }: the element and the
// typed words, in the screen's own pixels.
import { chromium } from "playwright-core";
import http from "node:http";
import path from "node:path";
import { readFile } from "node:fs/promises";
import { findChrome } from "./chrome.mjs";

const types = { ".html": "text/html", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".woff": "font/woff" };

export async function measure(dir, items, viewport = { width: 1280, height: 720 }) {
  const srv = http.createServer(async (q, r) => {
    const data = await readFile(path.join(dir, path.normalize("/" + decodeURIComponent(q.url.split("?")[0])))).catch(() => null);
    r.writeHead(data ? 200 : 404, { "content-type": types[path.extname(q.url.split("?")[0])] || "application/octet-stream" });
    r.end(data || undefined);
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  let b;
  try {
    b = await chromium.launch({ executablePath: findChrome() });
    const page = await b.newPage({ viewport });
    const out = [];
    for (const it of items) {
      await page.goto(`http://127.0.0.1:${srv.address().port}/${encodeURIComponent(it.on)}.html`, { waitUntil: "load" });
      out.push(await page.evaluate(async ({ sel, canvas, text }) => {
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
  } finally { if (b) await b.close(); srv.close(); }
}
