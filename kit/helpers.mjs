// Small, tested pieces for flows in the block editor (WordPress 7.x). Import what a flow needs:
//   import { away, uploadMedia, pickFromLibrary, sidebarTab, openPanel, fillField, steadyToolbar,
//            inserterShot, pickColor, frontPage } from "<this skill>/kit/helpers.mjs";
// Each one does a real step the way a person would. None of them fakes a screen.
import fs from "node:fs";
import path from "node:path";

// Move the script's mouse somewhere empty, so a copy keeps no hover look. Not 0,0: in wp-admin that is the
// WordPress logo, which opens its menu on hover. The bottom-right corner of the window is empty on every screen.
export async function away(page) {
  const v = page.viewportSize() || { width: 1280, height: 720 };
  await page.mouse.move(v.width - 4, v.height - 4);
}

// Put a picture from disk into the Media Library, once (safe to run twice). Setup: not snapped.
// Returns { id, url }. `title` is how the library and pickFromLibrary find it.
export async function uploadMedia(page, file, { title = path.parse(file).name, alt = "" } = {}) {
  await page.waitForFunction(() => window.wp && wp.apiFetch, null, { timeout: 90000 });
  const have = await page.evaluate((t) => wp.apiFetch({ path: "/wp/v2/media?per_page=100&search=" + encodeURIComponent(t) }).then((m) => m.find((x) => x.title.rendered === t)), title);
  if (have) return { id: have.id, url: have.source_url };
  const b64 = fs.readFileSync(file).toString("base64"), type = /\.jpe?g$/i.test(file) ? "image/jpeg" : /\.webp$/i.test(file) ? "image/webp" : "image/png";
  return page.evaluate(async ([b64, type, name, title, alt]) => {
    const u = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), f = new FormData();
    f.append("file", new Blob([u], { type }), name); f.append("title", title); f.append("alt_text", alt);
    const m = await wp.apiFetch({ path: "/wp/v2/media", method: "POST", body: f });
    return { id: m.id, url: m.source_url };
  }, [b64, type, path.basename(file), title, alt]);
}

// In the media window that a "Media Library" button opened: switch to the library if it opened on Upload,
// click the picture by its title, and press Select. Snaps "<as>-library" and "<as>-picked" on the way,
// with places `tab`, `thumb` and `select` for the pointer.
export async function pickFromLibrary(page, snap, title, as = "media") {
  const modal = page.locator(".media-modal:visible");
  await modal.first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(1200);
  const tab = modal.locator(".media-menu-item, .media-router button").filter({ hasText: "Media Library" }).first();
  if ((await tab.count()) && !(await modal.locator("li.attachment").count())) { await away(page); await snap(as + "-upload", { tab }, { hover: false }); await tab.click(); }
  const thumb = modal.locator(`li.attachment[aria-label="${title}" i]`).first();
  await thumb.waitFor({ timeout: 30000 });
  await page.waitForTimeout(1200);
  const select = modal.locator(".media-button-select").first();
  await away(page); await snap(as + "-library", { thumb, select, tab }, { hover: false });
  await thumb.click(); await page.waitForTimeout(700);
  await away(page); await snap(as + "-picked", { thumb, select }, { hover: false });
  await select.click(); await page.waitForTimeout(1800);
}

// The block sidebar. Its tabs are icons, found by their label (in 7.x: "Settings" and "Styles"; some blocks have
// "Content" too). Opens the sidebar on the selected block first. Returns the tab, for a pointer place.
export async function sidebarTab(page, name) {
  await page.evaluate(() => { try { wp.data.dispatch("core/edit-post").openGeneralSidebar("edit-post/block"); } catch (e) {} });
  await page.waitForTimeout(400);
  // The tab itself (its icon), not the whole tab bar, so the pointer lands on it
  const scope = page.locator(".editor-sidebar, .interface-complementary-area");
  let tab = scope.locator(`[role="tab"][aria-label="${name}"]`).first();
  if (!(await tab.count())) tab = scope.getByRole("tab", { name, exact: true }).first();
  if (await tab.count()) { await tab.click(); await page.waitForTimeout(500); }
  return tab;
}

// A panel in the block sidebar by its heading, or the start of it ("Border" finds "Borders"; also "Typography",
// "Background", "Dimensions"),
// scrolled into view. A tools panel hides some settings until they are added from its ⋮ menu: pass `add`
// to add one ("Radius"). Returns the panel.
export async function openPanel(page, heading, { add } = {}) {
  const panel = page.locator(".components-tools-panel, .components-panel__body").filter({ has: page.locator(".components-tools-panel-header, .components-panel__body-title", { hasText: heading }) }).first();
  await panel.scrollIntoViewIfNeeded();
  if (add && !(await panel.getByText(add, { exact: true }).count())) {
    await panel.getByRole("button", { name: new RegExp(heading + " options|View options", "i") }).first().click();
    await page.getByRole("menuitemcheckbox", { name: add }).first().click().catch(() => {});
    await page.keyboard.press("Escape");
  }
  return panel;
}

// A field in a panel by its label ("Radius", "Width", "Font size"). Panels hold several number boxes, and the first
// is often not the one you want: the Border panel's first box is the width.
export async function field(panel, label) {
  const byLabel = panel.getByRole("spinbutton", { name: new RegExp(label, "i") }).or(panel.getByRole("textbox", { name: new RegExp(label, "i") }));
  if (await byLabel.count()) return byLabel.first();
  const wrap = panel.locator(`[class*="${label.toLowerCase().replace(/\s+/g, "-")}"]`).locator("input").first();
  return wrap;
}

// Type into a field that may already hold something ("5" in a Radius box). A click does not select it,
// so select everything first, then type. In the scene, type into the same field: it keeps the old value
// on screen until the first key, as WordPress does.
export async function fillField(page, field, text, delay = 30) {
  await field.click();
  await page.keyboard.press(process.platform === "darwin" ? "Meta+A" : "Control+A");
  await page.keyboard.type(String(text), { delay });
}

// The block toolbar floats over the content and comes and goes with the script's mouse, so between copies it
// flashes on and off. Call this once the demo moves to the sidebar (and say so in a comment). Pass false to show it again.
export async function steadyToolbar(page, hide = true) {
  await page.evaluate((hide) => {
    let s = document.getElementById("demo-steady-toolbar");
    if (!hide) { if (s) s.remove(); return; }
    if (!s) { s = document.createElement("style"); s.id = "demo-steady-toolbar"; s.textContent = ".block-editor-block-list__block-popover,.block-editor-block-contextual-toolbar:not(.is-fixed){display:none!important}"; document.head.appendChild(s); }
  }, hide);
}

// Close the inserter after picking a block, as a person would (WordPress 7.x leaves it open). Returns the
// close button, for a pointer place: snap before calling this if the video shows the click.
export async function closeInserter(page) {
  const plus = page.locator(".editor-document-tools__inserter-toggle").first();
  if (await page.locator(".block-editor-inserter__menu").count()) { await plus.click(); await page.waitForTimeout(500); }
  return plus;
}

// The block inserter, searched, with the block about to be picked: one snap for "press the plus, pick X".
// Leaves the inserter open: click `item`, then closeInserter(page). Places: plus, search, item. In the scene,
// type the search into ".block-editor-inserter__search input" with start "" so the box starts empty.
export async function inserterShot(page, snap, name, query, label = query) {
  const plus = page.locator(".editor-document-tools__inserter-toggle").first();
  if (!(await page.locator(".block-editor-inserter__menu").count())) { await plus.click(); await page.waitForTimeout(1000); }
  const search = page.locator(".block-editor-inserter__search input").first();
  await search.fill(query); await page.waitForTimeout(1200);
  const item = page.locator(".block-editor-inserter__menu .block-editor-block-types-list__item").filter({ hasText: new RegExp("^\\s*" + label + "\\s*$", "i") }).first();
  await away(page); await snap(name, { plus, search, item }, { hover: false });
  return item;
}

// A colour for the selected block, from its sidebar: `which` is "Text" or "Background", `swatch` the palette
// name ("Accent 1", "Base"). In 7.x text colour sits in the Typography panel and the background in Background.
// Snaps `as` with the palette open (places: item, swatch).
export async function pickColor(page, snap, which, swatch, as) {
  const panel = await openPanel(page, which === "Text" ? "Typography" : "Background");
  const item = panel.locator(".block-editor-panel-color-gradient-settings__dropdown").filter({ hasText: /^\s*Color\s*$/ }).first();
  await item.click(); await page.waitForTimeout(700);
  const sw = page.locator(`.components-popover [aria-label="${swatch}"]`).first();
  await away(page); await snap(as, { item, swatch: sw }, { hover: false });
  await sw.click(); await page.waitForTimeout(500); await page.keyboard.press("Escape");
}

// The site as a visitor sees it, every picture loaded, scrolled to `y` (or -1 for the bottom). Snaps `as`.
export async function frontPage(page, snap, url, as, places = {}, y = 0) {
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => Promise.all([...document.images].map((i) => ((i.loading = "eager"), i.decode().catch(() => 0)))));
  if (y) await page.evaluate((y) => window.scrollTo(0, y < 0 ? document.body.scrollHeight : y), y);
  await page.waitForTimeout(1000); await away(page);
  await snap(as, typeof places === "function" ? places() : places, { hover: false });
}
