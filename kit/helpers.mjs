// Small, tested pieces for flows in the block editor (WordPress 7.x). Import what a flow needs:
//   import { away, uploadMedia, pickFromLibrary, inserterShot, closeInserter } from "<this skill>/kit/helpers.mjs";
// SKILL.md has a table of every helper, the screens it snaps and their places: read that, not this file.
// Each one does a real step the way a person would. None of them fakes a screen.
import fs from "node:fs";
import path from "node:path";

// An option a helper does not know is a mistake worth stopping for: passed over in silence, it shows up only in the video
function only(helper, odd, takes) {
  const names = Object.keys(odd);
  if (names.length) throw new Error(`${helper}: no option called ${names.map((n) => `"${n}"`).join(", ")}. It takes ${takes}.`);
}
// For the helpers that take { places: {...} }: a place given straight in the options counts as one
function placesIn(helper, places, odd, takes) {
  const loose = Object.fromEntries(Object.entries(odd).filter(([, v]) => v && typeof v.first === "function"));
  only(helper, Object.fromEntries(Object.entries(odd).filter(([k]) => !(k in loose))), takes);
  return { ...places, ...loose };
}

// Move the script's mouse somewhere empty, so a copy keeps no hover look. Not 0,0: in wp-admin that is the
// WordPress logo, which opens its menu on hover. The bottom-right corner of the window is empty on every screen.
export async function away(page) {
  const v = page.viewportSize() || { width: 1280, height: 720 };
  await page.mouse.move(v.width - 4, v.height - 4);
}

// The setup helpers talk to WordPress through wp.apiFetch, which only its editors load for certain (a new post, the Site
// Editor). A list screen (Posts, Categories, Themes) and the front of the site don't have it.
async function api(page) {
  await page.waitForFunction(() => window.wp && wp.apiFetch, null, { timeout: 30000 }).catch(() => {
    throw new Error("This setup helper needs an editor screen, and the flow is on " + page.url() + '. Call openEditor("/wp-admin/post-new.php") first, then the setup.');
  });
}

// Put a picture from disk into the Media Library, once (safe to run twice). Setup: not snapped.
// Returns { id, url }. `title` is how the library and pickFromLibrary find it. When the file on disk is not the one in
// the library under that title (a new crop, say), the old one is deleted and this one takes its place.
export async function uploadMedia(page, file, { title = path.parse(file).name, alt = "", ...odd } = {}) {
  only("uploadMedia", odd, "title and alt");
  await api(page);
  const b64 = fs.readFileSync(file).toString("base64");
  const have = await page.evaluate(async ([t, b64]) => {
    const m = (await wp.apiFetch({ path: "/wp/v2/media?context=edit&per_page=100&search=" + encodeURIComponent(t) })).find((x) => x.title.raw === t);
    if (!m) return null;
    // A very large picture is served scaled down: compare with the original WordPress keeps beside it
    const orig = m.media_details?.original_image, url = orig ? m.source_url.replace(/[^/]+$/, encodeURIComponent(orig)) : m.source_url;
    const old = await fetch(url, { cache: "no-store" }).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
    if (!old) return { id: m.id, url: m.source_url }; // can't tell, so leave it alone
    const a = new Uint8Array(old), b = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    if (a.length === b.length && a.every((v, i) => v === b[i])) return { id: m.id, url: m.source_url };
    await wp.apiFetch({ path: `/wp/v2/media/${m.id}?force=true`, method: "DELETE" });
    return null;
  }, [title, b64]);
  if (have) return have;
  const type = /\.jpe?g$/i.test(file) ? "image/jpeg" : /\.webp$/i.test(file) ? "image/webp" : "image/png";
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
  // It may be on the library already and still loading the pictures: only the Upload tab needs the click
  const onLibrary = (await tab.count()) && (await tab.evaluate((n) => n.classList.contains("active") || n.getAttribute("aria-selected") === "true"));
  if (!onLibrary && (await tab.count()) && !(await modal.locator("li.attachment").count())) { await away(page); await snap(as + "-upload", { tab }, { hover: false }); await tab.click(); }
  const thumb = modal.locator(`li.attachment[aria-label="${title}" i]`).first();
  await thumb.waitFor({ timeout: 30000 });
  await page.waitForTimeout(1200);
  const select = modal.locator(".media-button-select").first();
  await away(page); await snap(as + "-library", { thumb, select, tab }, { hover: false });
  await thumb.click(); await page.waitForTimeout(700);
  // The keyboard is on the picture now, and WordPress draws a ring round it: keep that look (the mouse is away)
  await away(page); await snap(as + "-picked", { thumb, select });
  await select.click(); await page.waitForTimeout(1800);
}

// The block sidebar. Its tabs are icons, found by their label (in 7.x: "Settings" and "Styles"; some blocks have
// "Content" too). Opens the sidebar on the selected block first. Returns the tab, for a pointer place.
// sidebarTab(page, "Styles", snap, { before: "styles-tab" }) also snaps the screen before the click, with `tab` marked.
export async function sidebarTab(page, name, snap, { before, ...odd } = {}) {
  only("sidebarTab", odd, "before");
  await page.evaluate(() => { try { wp.data.dispatch("core/edit-post").openGeneralSidebar("edit-post/block"); } catch (e) {} });
  await page.waitForTimeout(400);
  // The tab itself (its icon), not the whole tab bar, so the pointer lands on it
  const scope = page.locator(".editor-sidebar, .interface-complementary-area");
  let tab = scope.locator(`[role="tab"][aria-label="${name}"]`).first();
  if (!(await tab.count())) tab = scope.getByRole("tab", { name, exact: true }).first();
  const has = await tab.count();
  if (snap && before) { await away(page); await snap(before, has ? { tab } : {}, { hover: false }); }
  if (has) { await tab.click(); await page.waitForTimeout(500); return tab; }
  // Some blocks have no tabs at all (a Group in 7.2): their colour and other panels are shown directly
  console.warn(`  sidebarTab: this block's sidebar has no "${name}" tab; its panels are shown without one`);
  return null;
}

// A panel in the block sidebar by its heading, or the start of it ("Border" finds "Borders"; also "Typography",
// "Background", "Dimensions"),
// scrolled into view. A tools panel hides some settings until they are added from its ⋮ menu: pass `add`
// to add one ("Radius"). Returns the panel. To show that step in the video, pass { add: "Radius", snap, as: "radius" }. Snaps:
//   <as>-before  the panel (options: its ⋮ button)
//   <as>-menu    the ⋮ menu (add: the setting)
//   <as>-added   the setting ticked, the menu still open. Escape closes it: { press: "Escape", then: "<your next screen>" }
// None of them when the setting is there already.
export async function openPanel(page, heading, { add, snap, as = "panel", ...odd } = {}) {
  only("openPanel", odd, "add, snap and as");
  const panel = page.locator(".components-tools-panel, .components-panel__body").filter({ has: page.locator(".components-tools-panel-header, .components-panel__body-title", { hasText: heading }) }).first();
  await panel.scrollIntoViewIfNeeded();
  if (add && !(await panel.getByText(add, { exact: true }).count())) {
    const options = panel.getByRole("button", { name: new RegExp(heading + " options|View options", "i") }).first();
    const item = page.getByRole("menuitemcheckbox", { name: add }).first();
    if (snap) { await away(page); await snap(as + "-before", { options }, { hover: false }); }
    await options.click();
    await item.waitFor({ timeout: 10000 }).catch(() => { throw new Error(`openPanel: "${heading}" has no setting called "${add}" in its options menu`); });
    if (snap) { await page.waitForTimeout(400); await away(page); await snap(as + "-menu", { add: item }, { hover: false }); }
    await item.click();
    if (snap) { await page.waitForTimeout(400); await away(page); await snap(as + "-added", { add: item }, { hover: false }); }
    await page.keyboard.press("Escape"); await page.waitForTimeout(300);
  }
  return panel;
}

// A field in a panel by its label ("Radius", "Width", "Font size"). Panels hold several number boxes, and the first
// is often not the one you want: the Border panel's first box is the width.
// It needs await: const radius = await field(await openPanel(page, "Border", { add: "Radius" }), "Radius");
export async function field(panel, label) {
  panel = await panel;
  const byLabel = panel.getByRole("spinbutton", { name: new RegExp(label, "i") }).or(panel.getByRole("textbox", { name: new RegExp(label, "i") }));
  if (await byLabel.count()) return byLabel.first();
  const wrap = panel.locator(`[class*="${label.toLowerCase().replace(/\s+/g, "-")}"]`).locator("input").first();
  return wrap;
}

// Type into a field that may already hold something ("5" in a Radius box). A click does not select it,
// so select everything first, then type. In the scene, type into the same field: it keeps the old value
// on screen until the first key, as WordPress does.
export async function fillField(page, field, text, delay = 30) {
  field = await field;
  await field.click();
  await page.keyboard.press(process.platform === "darwin" ? "Meta+A" : "Control+A");
  await page.keyboard.type(String(text), { delay });
}

// The block toolbar floats over the content and comes and goes with the script's mouse, so between copies it
// flashes on and off, and right after a block is inserted it lands over the title. Call this as soon as the first
// block is inserted (and say so in a comment). It hides the whole toolbar: for a step that clicks a toolbar button
// (Add caption, Align), show it with steadyToolbar(page, false), snap that step, then call steadyToolbar(page) again.
export async function steadyToolbar(page, hide = true) {
  await page.evaluate((hide) => {
    let s = document.getElementById("demo-steady-toolbar");
    if (!hide) { if (s) s.remove(); return; }
    if (!s) { s = document.createElement("style"); s.id = "demo-steady-toolbar"; s.textContent = ".block-editor-block-list__block-popover,.block-editor-block-contextual-toolbar:not(.is-fixed),.block-editor-rich-text__inline-format-toolbar{display:none!important}"; document.head.appendChild(s); }
  }, hide);
  // The Bold / Italic / Link bar over a caption can be drawn inside the editor canvas, so hide it there too
  const canvas = page.frame({ name: "editor-canvas" });
  if (canvas) await canvas.evaluate((hide) => {
    let s = document.getElementById("demo-steady-toolbar");
    if (!hide) { if (s) s.remove(); return; }
    if (!s) { s = document.createElement("style"); s.id = "demo-steady-toolbar"; s.textContent = ".block-editor-rich-text__inline-format-toolbar{display:none!important}"; document.head.appendChild(s); }
  }, hide).catch(() => {});
}

// Close the inserter after picking a block, as a person would (WordPress 7.x leaves it open). Returns the
// close button, for a pointer place. closeInserter(page, snap, "quote-added") also snaps the screen before the
// click, with `close` marked: the new block in place and the inserter still open.
export async function closeInserter(page, snap, before) {
  const plus = page.locator(".editor-document-tools__inserter-toggle").first();
  if (snap && before) { await away(page); await snap(before, { close: plus }, { hover: false }); }
  if (await page.locator(".block-editor-inserter__menu").count()) { await plus.click(); await page.waitForTimeout(500); }
  // Closing it leaves the keyboard on the + button, so typing would go nowhere. Put it back in the new block's text.
  const f = page.frame({ name: "editor-canvas" });
  if (f) await f.evaluate(() => {
    const el = document.querySelector(".is-selected[contenteditable=true], .is-selected [contenteditable=true]");
    if (!el) return;
    el.focus();
    const r = document.createRange(); r.selectNodeContents(el); r.collapse(false);
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
  }).catch(() => {});
  return plus;
}

// Wait until nothing in `scope` is loading: no spinner, and the same list, pattern previews and pictures, for 1 s in a
// row. Spinners come and go (the inserter shows one for patterns, then another while it searches) and the previews
// under the results are drawn one by one after that, so one look is not enough, and a copy freezes it.
async function settled(page, scope, most = 15000) {
  const look = () => page.evaluate((scope) => {
    const root = document.querySelector(scope);
    if (!root) return "gone";
    if ([...root.querySelectorAll(".components-spinner")].some((n) => n.getClientRects().length)) return null;
    const size = (n) => { const r = n.getBoundingClientRect(); return [r.top, r.width, r.height].map(Math.round).join(","); };
    let busy = false;
    // Only what can be seen: a search for "image" draws forty patterns, most of them far below the bottom edge
    const inView = (n) => { const r = n.getBoundingClientRect(); return r.height && r.bottom > 0 && r.top < innerHeight; };
    const frames = [...root.querySelectorAll("iframe")].filter(inView).map((f) => {
      let d = null; try { d = f.contentDocument; } catch (e) {}
      if (!d || !d.body) return size(f);
      if (d.readyState !== "complete" || [...d.images].some((i) => !i.complete)) busy = true;
      if ([...d.querySelectorAll(".components-spinner")].some((n) => n.getClientRects().length)) busy = true;
      return size(f) + ":" + d.body.querySelectorAll("*").length + ":" + d.body.scrollHeight;
    });
    if ([...root.querySelectorAll("img")].some((i) => inView(i) && !i.complete)) busy = true;
    return busy ? null : [root.querySelectorAll("*").length, ...frames].join("|");
  }, scope);
  for (let calm = 0, t = 0, was; calm < 4 && t < most; t += 250) {
    await page.waitForTimeout(250);
    const now = await look();
    calm = now !== null && now === was ? calm + 1 : 0; was = now;
  }
}

// The block inserter, opened and then searched, with the block about to be picked. Two snaps:
//   <name>-open   just opened, nothing searched yet (plus, search): type the search on this one
//   <name>        the results (plus, search, item)
// Leaves the inserter open: click `item`, then closeInserter(page). In the scene:
//   { click: "plus", then: "<name>-open" }, { type: "image", at: "search", then: "<name>" }, { click: "item", then: ... }
// { before: "name" } also snaps the screen before the inserter opens, with `plus` marked, for the click on it.
export async function inserterShot(page, snap, name, query, label = query, { before, ...odd } = {}) {
  only("inserterShot", odd, "before");
  const plus = page.locator(".editor-document-tools__inserter-toggle").first();
  if (before) { await away(page); await snap(before, { plus }, { hover: false }); }
  if (!(await page.locator(".block-editor-inserter__menu").count())) { await plus.click(); await page.waitForTimeout(1000); }
  const search = page.locator(".block-editor-inserter__search input").first();
  await search.fill("");
  await page.locator(".block-editor-inserter__menu .block-editor-block-types-list__item").first().waitFor({ timeout: 20000 });
  await settled(page, ".block-editor-inserter__menu");
  // The keyboard is in the search box, and WordPress rings it: keep that look (the mouse is away)
  await away(page); await snap(name + "-open", { plus, search });
  await search.fill(query); await page.waitForTimeout(1200);
  await settled(page, ".block-editor-inserter__menu");
  const item = page.locator(".block-editor-inserter__menu .block-editor-block-types-list__item").filter({ hasText: new RegExp("^\\s*" + label + "\\s*$", "i") }).first();
  await away(page); await snap(name, { plus, search, item });
  return item;
}

// A colour for the selected block, from its sidebar: `which` is "Text" or "Background", `swatch` the palette
// name ("Accent 1", "Base"). In 7.x text colour sits in the Typography panel and the background in Background.
// Snaps `as` with the palette open (places: item, swatch); { before: "name" } also snaps the screen before,
// with `item` marked, for the click that opens it, and "<as>-picked" is the colour chosen with the palette still open.
// It then presses Escape itself, so the flow goes on from the closed palette. In the scene: { click: "item", then: "<as>" }, { click: "swatch", then: "<as>-picked" },
// { press: "Escape", then: "<your next screen>" }. The panel may be further down the sidebar: the video scrolls there.
export async function pickColor(page, snap, which, swatch, as, { before, ...odd } = {}) {
  only("pickColor", odd, "before");
  const panel = await openPanel(page, which === "Text" ? "Typography" : "Background");
  const item = panel.locator(".block-editor-panel-color-gradient-settings__dropdown").filter({ hasText: /^\s*Color\s*$/ }).first();
  if (before) { await away(page); await snap(before, { item }, { hover: false }); }
  await item.click(); await page.waitForTimeout(700);
  const sw = page.locator(`.components-popover [aria-label="${swatch}"]`).first();
  await away(page); await snap(as, { item, swatch: sw }, { hover: false });
  await sw.click(); await page.waitForTimeout(500);
  await away(page); await snap(as + "-picked", { item, swatch: sw }, { hover: false });
  await page.keyboard.press("Escape"); await page.waitForTimeout(400);
}

// Put the post in a category, from the Post tab of the sidebar. Categories sits below the bottom edge there, so a
// person scrolls down to it. Snaps, in order (places in brackets):
//   <as>-before  the block's sidebar, before the Post tab is clicked (postTab). Left out when the Post tab is already open
//   <as>-tab     the Post tab, at its top (sidebar)
//   <as>-panel   scrolled down to Categories, still closed (panel): { scroll: "<as>-panel" } in the scene shows the scroll
//   <as>-open    the list of categories (box)
//   <as>         ticked (box, publish)
// The category must exist: make it on screen first, or as setup.
export async function tickCategory(page, snap, category, as = "category") {
  const sidebar = page.locator(".editor-sidebar, .interface-complementary-area").first();
  const postTab = sidebar.locator('[role="tab"][data-tab-id="edit-post/document"]').or(sidebar.getByRole("tab", { name: /^(Post|Page)$/ })).first();
  if ((await postTab.getAttribute("aria-selected")) !== "true") {
    await away(page); await snap(as + "-before", { postTab }, { hover: false });
    await postTab.click(); await page.waitForTimeout(600);
  }
  await away(page); await snap(as + "-tab", { sidebar }, { hover: false });
  const panel = sidebar.locator(".components-panel__body-toggle").filter({ hasText: /^\s*Categories\s*$/ }).first();
  // Scrolled as far as it goes, so the list has room to open
  const down = () => panel.evaluate((el) => { let p = el.parentElement; while (p && !(p.scrollHeight > p.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement; if (p) p.scrollTop = p.scrollHeight; });
  await down(); await page.waitForTimeout(400);
  const box = sidebar.getByRole("checkbox", { name: category, exact: true }).first();
  if ((await panel.getAttribute("aria-expanded")) !== "true") {
    await away(page); await snap(as + "-panel", { panel }, { hover: false });
    await panel.click();
  }
  await box.waitFor({ timeout: 20000 }).catch(() => { throw new Error(`tickCategory: no category called "${category}" in the sidebar. Make it first.`); });
  await page.waitForTimeout(500); await box.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
  await away(page); await snap(as + "-open", { box }, { hover: false });
  await box.check(); await page.waitForTimeout(500);
  await away(page); await snap(as, { box, publish: page.locator(".editor-header__settings .editor-post-publish-button__button") }, { hover: false });
}

// The site as a visitor sees it, every picture loaded, scrolled to `y` (or -1 for the bottom). Snaps `as`.
// The test WordPress is signed in, so its black admin toolbar is hidden, with the gap it leaves; pass
// { toolbar: true } last to keep it.
export async function frontPage(page, snap, url, as, places = {}, y = 0, { toolbar = false, ...odd } = {}) {
  only("frontPage", odd, "toolbar. Places come before it: frontPage(page, snap, url, as, { name: locator }, 0, { toolbar: true })");
  await page.goto(url, { waitUntil: "networkidle" });
  if (!toolbar) await page.addStyleTag({ content: "#wpadminbar{display:none!important}html{margin-top:0!important;--wp-admin--admin-bar--height:0px!important}" });
  await page.evaluate(() => Promise.all([...document.images].map((i) => ((i.loading = "eager"), i.decode().catch(() => 0)))));
  if (y) await page.evaluate((y) => window.scrollTo(0, y < 0 ? document.body.scrollHeight : y), y);
  await page.waitForTimeout(1000); await away(page);
  if (snap) await snap(as, typeof places === "function" ? places() : places, { hover: false });
}

// Publish (or Save, on a post that is published already), and wait for the notice. Snaps `before` if you name one
// (publish), then <as> (view: the View Post or View Page link, and publish). Returns the address it leads to, for
// frontPage or followLink. In the scene: { click: "publish", then: "published" }, { click: "view", then: "live" }.
export async function publishIt(page, snap, as = "published", { before, places = {}, ...odd } = {}) {
  places = placesIn("publishIt", places, odd, "before and places");
  const publish = page.locator(".editor-header__settings .editor-post-publish-button__button");
  if (before) { await away(page); await snap(before, { ...places, publish }, { hover: false }); }
  await publish.click();
  const notice = page.locator(".components-snackbar").filter({ has: page.getByRole("link") }).first();
  await notice.waitFor({ timeout: 30000 }).catch(() => { throw new Error("publishIt: no notice with a link came up after Publish. With prepublish: true, WordPress asks again first: click that one yourself."); });
  await page.waitForTimeout(900);
  const view = notice.getByRole("link");
  await away(page); await snap(as, { view, publish }, { hover: false });
  return view.getAttribute("href");
}

// A link on the front of the site, followed: a post's category, the next page, a menu item. Snaps <as>-before (link: the
// words to click, and your own places), then <as>, the page it leads to. `link` is the link's words, or a locator.
// After frontPage(page, snap, url, "live"): await followLink(page, snap, "Recipes", "archive"). In the scene:
// { screen: "archive-before" }, { click: "link", then: "archive" }. Your own places are on <as>, the page it leads to:
// { from: url, before: "live" } opens that page first and snaps it once, as "live", ready for the click: use it in place of
// frontPage, which would copy the same page a second time.
// followLink(page, snap, "Recipes", "archive", { places: { post: page.getByRole("link", { name: "Sunday loaf" }) } }).
export async function followLink(page, snap, link, as, { before = as + "-before", from, places = {}, toolbar = false, ...odd } = {}) {
  places = placesIn("followLink", places, odd, "before, from, places and toolbar");
  if (from) await frontPage(page, null, from, null, {}, 0, { toolbar });
  // The page's own link first: the menu at the top may have one of the same name
  const words = (scope) => scope.getByRole("link", { name: link, exact: true }).locator("visible=true");
  let to = link;
  if (typeof link === "string") to = (await words(page.locator("main")).count()) ? words(page.locator("main")).first() : words(page).first();
  await to.waitFor({ timeout: 10000 }).catch(() => { throw new Error(`followLink: no link "${link}" on ${page.url()}`); });
  await to.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
  await away(page); await snap(before, { link: to }, { hover: false });
  await frontPage(page, snap, await to.evaluate((a) => a.closest("a").href), as, places, 0, { toolbar });
}

// ── Themes and the Site Editor ──────────────────────────────────────────────────────────────────────────────

// Switch the site to a theme, as setup (not snapped). The test WordPress may start on another theme than you
// expect (Playground often starts on "Ipsum"), and the REST API cannot switch themes, so this uses Themes' own
// Activate button. Safe to run twice.
export async function activateTheme(page, WP, slug = "twentytwentyfive") {
  await page.goto(WP + "/wp-admin/themes.php", { waitUntil: "domcontentloaded" });
  const card = page.locator(`.theme[data-slug="${slug}"]`);
  await card.waitFor({ timeout: 60000 });
  if (await card.locator(".activate").count()) { await card.hover(); await card.locator(".activate").click(); await page.waitForSelector(".theme.active", { timeout: 60000 }); }
}

// Put the theme's styles back as the theme made them (colours, fonts), so a flow that changes them can run twice.
// WordPress keeps a revision of each change, and Styles shows the count ("3 Revisions"). On a WordPress that start.sh
// runs they go too (kit/mu-plugins/demo-kit.php); on any other site the count stays. Setup, not snapped. Call it from a wp-admin or editor page (it needs wp.apiFetch).
export async function resetStyles(page) {
  await api(page);
  await page.evaluate(async () => {
    const t = (await wp.apiFetch({ path: "/wp/v2/themes?status=active" }))[0];
    const id = +t._links["wp:user-global-styles"][0].href.split("/").pop();
    const forget = () => wp.apiFetch({ path: "/demo-kit/v1/styles", method: "DELETE" }).catch((e) => { if (e.code !== "rest_no_route") throw e; });
    // Already as the theme made them: saving again would only add to the count of revisions
    const now = await wp.apiFetch({ path: "/wp/v2/global-styles/" + id + "?context=edit" });
    if (![now.styles, now.settings].some((o) => o && Object.keys(o).length)) return forget();
    // Empty objects, not empty lists: a saved empty palette ([]) hides Colors in Styles altogether
    await wp.apiFetch({ path: "/wp/v2/global-styles/" + id, method: "POST", data: { styles: {}, settings: {} } });
    await forget();
  });
}

// Set the site title and your name, as setup (not snapped). openEditor and siteEditor call it for you when given
// { site, user }; call it yourself before a wp-admin or front-of-site screen that shows them. Needs wp.apiFetch.
export async function siteIdentity(page, { site, user, ...odd } = {}) {
  only("siteIdentity", odd, "site and user");
  if (!site && !user) return;
  await api(page);
  const set = () => page.evaluate(async ({ site, user }) => {
    if (site) await wp.apiFetch({ path: "/wp/v2/settings", method: "POST", data: { title: site } });
    if (user) await wp.apiFetch({ path: "/wp/v2/users/me", method: "POST", data: { name: user, nickname: user, first_name: user.split(" ")[0], last_name: user.split(" ").slice(1).join(" ") } });
  }, { site, user });
  // A busy test WordPress can fail a request that works a moment later. One that is refused (4xx) will be refused again
  for (let i = 1; ; i++) {
    try { return await set(); } catch (e) { if (i === 3 || (e.status && e.status < 500)) throw new Error("Could not set the site's name and yours: " + (e.message || e).split("\n")[0]); await page.waitForTimeout(1500); }
  }
}

// Open the Site Editor at its menu (Styles, Navigation, Pages...), with the welcome guides off. Use this, not
// openEditor: openEditor waits for the editing canvas, which the menu view does not have until you open a page or
// template (openEditor(".../site-editor.php?canvas=edit") is for editing a template directly).
// { site, user } set the site title and your name, as openEditor's do, so the Site Editor's preview and menu don't
// show "My WordPress Website" and "admin". siteEditor(page, WP, { site, user }) also works, without a path.
export async function siteEditor(page, WP, path = "/wp-admin/site-editor.php", { site, user } = {}) {
  if (typeof path === "object") ({ site, user } = path), (path = "/wp-admin/site-editor.php");
  await page.goto(WP + path, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.wp && wp.data && wp.data.dispatch("core/preferences"), null, { timeout: 90000 });
  await page.evaluate(() => { const s = wp.data.dispatch("core/preferences").set; for (const sc of ["core/edit-site", "core/edit-post"]) for (const k of ["welcomeGuide", "welcomeGuideStyles", "welcomeGuidePage", "welcomeGuideTemplate"]) s(sc, k, false); });
  await siteIdentity(page, { site, user });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator(".edit-site-sidebar-navigation-item, .edit-site-layout__sidebar").first().waitFor({ timeout: 90000 });
  await page.waitForTimeout(2000); await page.keyboard.press("Escape").catch(() => {});
  await previewReady(page);
}

// The Site Editor draws its preview of the site after the menu is up, and the site's menu and pictures in it after that.
// Copied before then, the video shows a spinner in the middle of the page.
async function previewReady(page) {
  await page.locator("iframe[name=editor-canvas], .edit-site-layout iframe").first().waitFor({ timeout: 30000 }).catch(() => {});
  await settled(page, ".edit-site-layout, #site-editor, .edit-site", 20000);
}

// Open the Site Editor's Styles panel. The Site Editor remembers a panel left open last time, and clicking
// Styles then closes it, so this checks first. Returns the Styles item for a pointer place.
// openStyles(page, snap, { before: "menu" }) also snaps the menu first, with `styles` marked, for the click.
export async function openStyles(page, snap, { before, ...odd } = {}) {
  only("openStyles", odd, "before");
  const item = page.locator(".edit-site-sidebar-navigation-item, [role=button], button").filter({ hasText: /^\s*Styles\s*$/ }).first();
  await item.waitFor({ timeout: 60000 });
  const open = async () => (await page.getByRole("button", { name: "Browse styles" }).count()) || (await page.getByRole("button", { name: /^Colors$/ }).count());
  if (before && snap && !(await open())) { await away(page); await snap(before, { styles: item }, { hover: false }); }
  if (!(await open())) { await item.click(); await page.waitForTimeout(1800); await previewReady(page); }
  return item;
}

// In Styles: Colors, Edit palette, click a colour by its name ("Accent 1", "Base"), type a hex, close the picker.
// Snaps, in order (places in brackets):
//   <as>-colors   Styles, before Colors is clicked (colors)
//   <as>-palette  Colors, before Edit palette (edit)
//   <as>-swatches the palette, before the colour is clicked (swatch)
//   <as>-picker   the picker open, still the old colour (swatch, hex): type the new hex here in the scene,
//                 { type: "E5482D", at: "hex" } (no start: the old value stays until the first key)
//   <as>-picked   the new colour in place (swatch, hex)
// Run openStyles first.
export async function setPaletteColor(page, snap, name, hex, as = "palette") {
  const colors = page.getByRole("button", { name: /^Colors$/ }).first();
  await away(page); await snap(as + "-colors", { colors }, { hover: false });
  await colors.click(); await page.waitForTimeout(1200);
  const edit = page.getByRole("button", { name: /Edit palette/ }).first();
  await away(page); await snap(as + "-palette", { edit }, { hover: false });
  await edit.click(); await page.waitForTimeout(1200);
  // The theme's swatches, in order; found by their name
  const swatch = page.locator(`.components-circular-option-picker__option[aria-label*="${name}"], [role="option"][aria-label*="${name}"]`).first();
  const sw = (await swatch.count()) ? swatch : page.locator(`[aria-label="${name}"]`).first();
  await away(page); await snap(as + "-swatches", { swatch: sw }, { hover: false });
  await sw.click(); await page.waitForTimeout(900);
  // The popover's visible text box (its first input sits under the colour square and cannot be clicked)
  const hexBox = page.locator(".components-popover input:not([aria-hidden]):not([type=range])").last();
  await away(page); await snap(as + "-picker", { swatch: sw, hex: hexBox }, { hover: false });
  await hexBox.focus(); await hexBox.selectText().catch(() => {});
  await page.keyboard.press(process.platform === "darwin" ? "Meta+A" : "Control+A");
  await page.keyboard.type(hex.replace(/^#/, ""), { delay: 30 }); await page.keyboard.press("Tab"); await page.waitForTimeout(700);
  await away(page); await snap(as + "-picked", { swatch: sw, hex: hexBox }, { hover: false });
  // Escape closes the picker on every version tried (a second click on the colour closes it only on some), so the scene
  // shows the key: { press: "Escape", then: ... } on "<as>-picked"
  const picker = page.locator(".components-popover:visible").filter({ has: page.locator(".components-color-picker") });
  await hexBox.focus().catch(() => {}); await page.keyboard.press("Escape"); await page.waitForTimeout(700);
  if (await picker.count()) { await sw.click({ force: true }); await page.waitForTimeout(700); console.warn(`  setPaletteColor: here Escape did not close the picker, a second click did. In the scene: { click: "swatch", then: ... } on "${as}-picked"`); }
}

// The Site Editor saves in two steps: Save, then a panel ("Are you ready to save?") with its own Save.
// That panel shows only while the keyboard is in it, so it is snapped with focus kept (not hover: false).
// Snaps "<as>-before" (save: the button, before it is clicked), "<as>-review" and "<as>-saved" (places: save,
// confirm, notice).
export async function saveSiteEditor(page, snap, as = "save") {
  const save = page.locator(".edit-site-save-hub__button, .edit-site-save-hub button, .editor-header__settings button").filter({ hasText: /^Save|Review/ }).first();
  await away(page); await snap(as + "-before", { save }, { hover: false });
  await save.click(); await page.waitForTimeout(1200);
  const confirm = page.locator(".entities-saved-states__save-button, .editor-entities-saved-states__save-button").first();
  if (await confirm.count()) {
    await snap(as + "-review", { save, confirm }); // focus kept on purpose: without it the panel is not drawn
    await confirm.click();
  }
  const notice = page.locator(".components-snackbar").first();
  await notice.waitFor({ timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(800); await away(page);
  await snap(as + "-saved", { notice }, { hover: false });
}

// ── Blocks that ask a question first ────────────────────────────────────────────────────────────────────────

// A new Group block first asks for a layout (Group, Row, Stack, Grid). Snaps "<as>" with the choice as `layout`,
// then picks it. In the post editor the choices are inside the writing area, so pass the canvas.
export async function pickGroupLayout(page, canvas, snap, layout = "Group", as = "group-layout") {
  const choice = canvas.locator(".block-editor-block-variation-picker, .wp-block-group__placeholder, [class*=variation-picker]").getByRole("button", { name: new RegExp("^" + layout) }).first();
  await choice.waitFor({ timeout: 15000 });
  await away(page); await snap(as, { layout: choice }, { hover: false });
  await choice.click(); await page.waitForTimeout(900);
}

// The + inside an empty block (a group, a column) opens a small inserter, not a paragraph. Snaps "<as>" with the
// block to pick as `item`, then picks it. `appender` is that + (in the canvas). `block` is matched exactly, so
// "Heading" is never "Heading 2". It opens on six suggestions that change with use: a block that is not among
// them is searched for, and the run says so: "<as>-open" is then snapped first (search: type the name there), and "<as>"
// shows what it found (search, item). { before: "name" } also snaps the screen before the + is clicked, with `appender` marked.
// Returns true if it searched.
export async function quickInsert(page, snap, appender, block = "Paragraph", as = "quick-insert", { before, ...odd } = {}) {
  only("quickInsert", odd, "before");
  if (before) { await away(page); await snap(before, { appender }, { hover: false }); }
  await appender.click(); await page.waitForTimeout(900);
  const box = page.locator(".block-editor-inserter__quick-inserter").last();
  await box.waitFor({ timeout: 15000 });
  const exact = new RegExp("^\\s*" + block.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*$");
  const item = box.locator(".block-editor-block-types-list__item").filter({ hasText: exact }).first();
  const search = box.locator("input").first();
  const searched = !(await item.count()) && (await search.count()) > 0;
  if (searched) {
    await away(page); await snap(as + "-open", { search, appender });
    await search.fill(block); await page.waitForTimeout(900);
    console.log(`  quickInsert: "${block}" was not among the suggestions, so it was searched for. In the scene: { click: "appender", then: "${as}-open" }, { type: "${block}", at: "search", then: "${as}" }, { click: "item", then: ... }`);
  }
  await item.waitFor({ timeout: 8000 }).catch(async () => {
    const names = (await box.locator(".block-editor-block-types-list__item").allInnerTexts()).map((n) => n.trim());
    throw new Error(`quickInsert: no block called "${block}" in the small inserter. It offers: ${names.join(", ") || "nothing"}`);
  });
  await away(page); await snap(as, searched ? { item, appender, search } : { item, appender }, { hover: false });
  await item.click(); await page.waitForTimeout(700);
  return searched;
}

// A caption for the picture in an Image block. The Add caption button is in the block toolbar, so that is shown for the
// one step. Snaps, in order (places in brackets):
//   <as>-before  the image selected, its toolbar showing (add, img)
//   <as>-empty   the empty caption (cap): type on this one, { type: "...", into: "figcaption", canvas: true, then: "<as>" }
//   <as>         the caption written (cap, img)
// `figure` picks the block when there is more than one. Returns the caption.
export async function addCaption(page, canvas, snap, text, as = "caption", { figure = canvas.locator("figure.wp-block-image").first(), ...odd } = {}) {
  only("addCaption", odd, "figure");
  await steadyToolbar(page, false);
  const img = figure.locator("img").first(), cap = figure.locator("figcaption").first();
  await img.click();
  const add = page.getByRole("button", { name: "Add caption", exact: true }).first();
  await add.waitFor({ timeout: 15000 });
  await away(page); await snap(as + "-before", { add, img }, { hover: false });
  await add.click(); await steadyToolbar(page);
  await cap.waitFor({ timeout: 15000 }); await page.waitForTimeout(500);
  await away(page); await snap(as + "-empty", { cap, img });
  await cap.click(); await page.keyboard.type(text, { delay: 20 });
  await away(page); await snap(as, { cap, img });
  return cap;
}

// ── Lists in wp-admin ───────────────────────────────────────────────────────────────────────────────────────

// Add a category on its own screen, starting from Posts. The Add Category button is below the bottom edge, so Enter in
// the name box adds it: { press: "Enter", then: "<as>" } in the scene. Snaps, in order (places in brackets):
//   <as>-posts   the list of posts (categories: the menu item)
//   <as>-form    Categories (name): type the name on this one
//   <as>-typed   the name written (name)
//   <as>         the new category in the list (row, addPost)
// Run removeCategories first, so it can run twice.
export async function addCategory(page, WP, snap, category, as = "new-category") {
  const menu = page.locator("#menu-posts .wp-submenu"), name = page.locator("#tag-name");
  await page.goto(WP + "/wp-admin/edit.php", { waitUntil: "load" });
  const link = menu.getByRole("link", { name: "Categories" }).or(menu.locator('a[href*="taxonomy=category"]')).first();
  await away(page); await snap(as + "-posts", { categories: link }, { hover: false });
  await link.click(); await name.waitFor({ timeout: 30000 });
  // The keyboard goes to the name box without the page sliding down to it
  const top = () => page.evaluate(() => { document.querySelector("#tag-name").focus({ preventScroll: true }); window.scrollTo(0, 0); });
  await top(); await away(page); await snap(as + "-form", { name });
  await page.keyboard.type(category, { delay: 20 }); await top();
  await snap(as + "-typed", { name });
  await page.keyboard.press("Enter");
  const row = page.locator("#the-list tr").filter({ hasText: category }).first();
  await row.waitFor({ timeout: 30000 }); await page.waitForTimeout(1200);
  await page.evaluate(() => window.scrollTo(0, 0)); await away(page); await snap(as, { row, addPost: menu.locator('a[href="post-new.php"]') }, { hover: false });
}

// The list of posts or pages, then its Add button, then the empty editor. Snaps "<as>" with the button as `add`, and
// returns the editor's canvas. The editor is opened again by openEditor (same screen), which turns off its welcome
// guide and the "Choose a pattern" window. Pass openEditor and what it takes: { type: "page", site, user }.
export async function addNew(page, WP, snap, openEditor, { type = "post", ...options } = {}, as = type + "-list") {
  const q = type === "post" ? "" : "?post_type=" + type;
  await page.goto(WP + "/wp-admin/edit.php" + q, { waitUntil: "load" });
  const add = page.locator(".page-title-action").first();
  await away(page); await snap(as, { add }, { hover: false });
  await add.click(); await page.waitForSelector(".editor-header", { timeout: 90000 });
  return openEditor("/wp-admin/post-new.php" + q, options);
}

// ── Posts and pages as setup ─────────────────────────────────────────────────────────────────────────────────

// "post" and "page" mean "posts" and "pages"; anything else must be a REST name WordPress knows, or the error lists them.
async function restType(page, type) {
  await api(page);
  return page.evaluate(async (type) => {
    const all = Object.values(await wp.apiFetch({ path: "/wp/v2/types?context=edit" }));
    const hit = all.find((t) => t.rest_base === type) || all.find((t) => t.slug === type);
    return hit ? { base: hit.rest_base } : { known: all.filter((t) => t.viewable).map((t) => t.rest_base) };
  }, type).then((r) => { if (!r.base) throw new Error(`no post type called "${type}". type can be: ${r.known.join(", ")}`); return r.base; });
}

// Make a post or page the demo needs before it starts (setup, not snapped), or bring back the one an earlier run
// made: it is found by its exact title, in any status, and its content set again, so this is safe to run twice.
// type: "posts" or "pages" ("post" and "page" do too, and a plugin's own, such as "products"). content is block markup, e.g. '<!-- wp:paragraph --><p>Hi</p>
// <!-- /wp:paragraph -->'. featured: a media id (from uploadMedia), or 0 for none. Returns { id, link, edit }, where
// edit is the path for openEditor: await openEditor(post.edit) opens it in the editor.
// Call it from any wp-admin or editor page (it needs wp.apiFetch).
export async function ensurePost(page, { type = "posts", title, content = "", status = "publish", featured, ...more } = {}) {
  if (!title) throw new Error("ensurePost needs a title: it is how the post is found again on the next run");
  type = await restType(page, type);
  return page.evaluate(async ({ type, title, content, status, featured, more }) => {
    const found = (await wp.apiFetch({ path: `/wp/v2/${type}?search=${encodeURIComponent(title)}&status=any&context=edit&per_page=100` }))
      .filter((p) => (p.title.raw || "").trim() === title.trim());
    const data = { title, content, status, ...more };
    if (featured !== undefined) data.featured_media = featured;
    const post = await wp.apiFetch({ path: `/wp/v2/${type}` + (found[0] ? "/" + found[0].id : ""), method: "POST", data });
    // Two of the same title make the demo show both, so any extra ones go
    for (const p of found.slice(1)) await wp.apiFetch({ path: `/wp/v2/${type}/${p.id}?force=true`, method: "DELETE" });
    return { id: post.id, link: post.link, edit: `/wp-admin/post.php?post=${post.id}&action=edit` };
  }, { type, title, content, status, featured, more });
}

// Delete what earlier runs left behind (setup, not snapped), for good, not to the trash: a post the demo publishes
// shows up again next run in lists, the Site Editor's preview and the front page. Pass the titles the flow makes:
// removePosts(page, ["Opening hours"]). { type: "pages" } for pages. { all: true, keep: ["Garden"] } deletes every
// post of that type except those, which also clears WordPress's own "Hello world!". Returns how many went.
export async function removePosts(page, titles = [], options = {}) {
  // removePosts(page, { all: true }) means the same as removePosts(page, [], { all: true })
  if (titles && !Array.isArray(titles) && typeof titles === "object") (options = titles), (titles = options.titles || []);
  if (typeof titles === "string") titles = [titles];
  const { all = false, keep = [] } = options;
  const odd = Object.keys(options).filter((k) => !["type", "all", "keep", "titles"].includes(k));
  if (odd.length) throw new Error("removePosts: no option called " + odd.join(", ") + ". It takes type, all and keep.");
  const type = await restType(page, options.type || "posts");
  return page.evaluate(async ({ titles, type, all, keep }) => {
    const list = await wp.apiFetch({ path: `/wp/v2/${type}?status=any&context=edit&per_page=100` });
    const trashed = await wp.apiFetch({ path: `/wp/v2/${type}?status=trash&context=edit&per_page=100` }).catch(() => []);
    const name = (p) => (p.title.raw || "").trim();
    const gone = [...list, ...trashed].filter((p) => all ? !keep.includes(name(p)) : titles.includes(name(p)));
    for (const p of gone) await wp.apiFetch({ path: `/wp/v2/${type}/${p.id}?force=true`, method: "DELETE" });
    return gone.length;
  }, { titles, type, all, keep });
}

// Delete categories an earlier run made (setup, not snapped), by their exact names: removeCategories(page, ["Recipes"]).
// Their posts stay, moved to the site's default category. Returns how many went.
export async function removeCategories(page, names = []) {
  await api(page);
  return page.evaluate(async (names) => {
    const gone = (await wp.apiFetch({ path: "/wp/v2/categories?per_page=100&context=edit" })).filter((c) => names.includes(c.name));
    for (const c of gone) await wp.apiFetch({ path: `/wp/v2/categories/${c.id}?force=true`, method: "DELETE" });
    return gone.length;
  }, names);
}

// One post inside a Query Loop, in the editor's canvas or on the front of the site: queryPost(canvas, "Sunday loaf"). Use
// it, not .first(): the editor keeps a hidden second copy of the post you are working in, and .first() can find that one.
// Its parts are inside: queryPost(canvas, "Sunday loaf").locator(".wp-block-post-featured-image").
export function queryPost(canvas, title) {
  return canvas.locator(".wp-block-post:visible").filter({ hasText: title }).first();
}

// Select a block inside one post of a Query Loop, in the editor, so its settings are in the sidebar. On any post but the one
// WordPress is working in, the first click selects the list's Post Template and only the second selects the block, so the
// video shows both. Snaps (each with `block`):
//   <as>-list   before anything is selected
//   <as>-post   after the first click. Left out when one click was enough: the function then returns false, not true
//   <as>        the block selected, its sidebar showing. Mark a setting there with `places`: { fallback: locator }
// `block` is a CSS selector (".wp-block-post-featured-image", ".wp-block-post-title"). In the scene:
// { screen: "<as>-list" }, { click: "block", then: "<as>-post" }, { click: "block", then: "<as>" }
export async function selectInQuery(page, canvas, snap, title, block, as = "in-list", { places = {}, ...odd } = {}) {
  places = placesIn("selectInQuery", places, odd, "places");
  const post = queryPost(canvas, title);
  await post.waitFor({ timeout: 30000 }).catch(() => { throw new Error(`selectInQuery: no post "${title}" in the list. It shows only published posts, and as many as its "items per page"`); });
  const target = () => queryPost(canvas, title).locator(block).first();
  await target().waitFor({ timeout: 30000 }); await page.waitForTimeout(1200);
  await page.evaluate(() => { wp.data.dispatch("core/block-editor").clearSelectedBlock(); try { wp.data.dispatch("core/edit-post").openGeneralSidebar("edit-post/block"); } catch (e) {} });
  await page.waitForTimeout(500); await steadyToolbar(page); // hidden: it lands on the posts and flashes between copies
  await away(page); await snap(as + "-list", { block: target() }, { hover: false });
  // Which block is selected, by its name: the one asked for has the class WordPress gives it
  const chosen = () => page.evaluate(() => { const b = wp.data.select("core/block-editor").getSelectedBlock(); return b && b.name.replace("core/", ""); });
  const template = async () => (await chosen()) === "post-template" || !(await chosen());
  await target().click(); await page.waitForTimeout(900);
  const two = await template();
  if (two) { await away(page); await snap(as + "-post", { block: target() }, { hover: false }); await target().click(); await page.waitForTimeout(900); }
  if (await template()) throw new Error(`selectInQuery: two clicks on ${block} did not select it. Explore the screen`);
  await away(page); await snap(as, { block: target(), ...places }, { hover: false });
  return two;
}
