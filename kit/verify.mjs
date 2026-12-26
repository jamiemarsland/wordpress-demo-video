// Opens each saved page with no WordPress behind it and screenshots it, to compare with the live screenshot.
import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
import path from "node:path";
import http from "node:http";
import { readFile } from "node:fs/promises";
import { findChrome } from "./chrome.mjs";
const dir = path.resolve(process.argv[2]);
const types = { ".html": "text/html", ".css": "text/css", ".png": "image/png", ".woff2": "font/woff2", ".woff": "font/woff", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".avif": "image/avif", ".ttf": "font/ttf", ".js": "text/javascript" };
const srv = http.createServer(async (q, r) => {
  const f = path.join(dir, decodeURIComponent(q.url.split("?")[0]));
  let data = null;
  try { data = await readFile(f); } catch (e) {}
  if (!data) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { "content-type": types[path.extname(f)] || "application/octet-stream" });
  r.end(data);
}).listen(0);
const port = srv.address().port;
const b = await chromium.launch({ executablePath: findChrome() });
const page = await (await b.newContext({ viewport: JSON.parse(readFileSync(path.join(dir, 'states.json'), 'utf8')).viewport || { width: 1280, height: 720 }, deviceScaleFactor: 2 })).newPage();
const failed = [];
// A frame inside a copy (an inserter's pattern preview) can point back at the copy itself, and the browser stops
// that load on purpose: it is not a missing file
page.on("requestfailed", (q) => { if (q.url().split("?")[0] !== page.url().split("?")[0]) failed.push(q.url()); });
page.on("response", (s) => { if (s.status() >= 400) failed.push(s.status() + " " + s.url()); });
for (const { name: s } of JSON.parse(readFileSync(path.join(dir, "states.json"))).states) {
  await page.goto(`http://127.0.0.1:${port}/${s}.html`, { waitUntil: "networkidle" });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(dir, s + ".copy.png") });
}
const missing = [...new Set(failed)];
if (missing.length) {
  console.log("Copies are missing files:", missing.slice(0, 10));
  console.log("A saved screen still points at something that was not copied, usually a picture or font the kit did not recognise.");
  console.log("Find the address in the saved .html, then either add a rule to `replace` in flow.mjs that points it at a file in files/, or hide that element before the snap.");
  process.exitCode = 1;
}
await b.close(); srv.close();
