// What is on this screen, and how a flow can click it.
//
//   import { explore } from "./.kit/explore.mjs";
//   await explore(page, "after-add-page");          // in a flow, anywhere
//
// Lists every button, link, field, tab and menu item that can be seen right now, grouped by where it sits
// (a window that is open on top, the top bar, the sidebar, the editor canvas...), each with its exact name and
// a Playwright locator that was checked to find exactly that one thing. Blocks in the editor canvas are listed
// as a tree. Saves the list as explore-<label>.txt and a screenshot with the numbers drawn on it as
// explore-<label>.png, in the folder given (default: the current one).
//
// The capture runs it by itself when a flow fails, and for every snap with EXPLORE=1 (make.sh --explore),
// so an unfamiliar screen can be learned in one run instead of by trial and error.
import fs from "node:fs";
import path from "node:path";

// Runs inside a page or the editor's frame. Finds what can be used, names it, and tags it with data-explore.
function scan({ start, inCanvas }) {
  const SEL = "button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=link], [role=tab], [role=menuitem], [role=menuitemradio], [role=menuitemcheckbox], [role=option], [role=checkbox], [role=radio], [role=switch], [role=combobox], [role=textbox], [role=treeitem], [role=gridcell][tabindex], [role=slider], [role=spinbutton], [contenteditable=true]";
  const implicit = (el) => {
    const t = el.tagName.toLowerCase(), type = (el.getAttribute("type") || "").toLowerCase();
    if (t === "a") return "link";
    if (t === "button" || t === "summary") return "button";
    if (t === "select") return el.multiple || el.size > 1 ? "listbox" : "combobox";
    if (t === "textarea") return "textbox";
    if (t === "input") return { checkbox: "checkbox", radio: "radio", range: "slider", number: "spinbutton", button: "button", submit: "button", reset: "button", search: "searchbox" }[type] || "textbox";
    if (el.isContentEditable) return "textbox";
    return "generic";
  };
  const clip = (s) => (s || "").replace(/\s+/g, " ").trim().slice(0, 70);
  const nameOf = (el) => {
    const by = el.getAttribute("aria-labelledby");
    if (by) { const t = by.split(/\s+/).map((id) => el.ownerDocument.getElementById(id)?.textContent || "").join(" "); if (clip(t)) return clip(t); }
    if (el.getAttribute("aria-label")) return clip(el.getAttribute("aria-label"));
    if (el.id) { const l = el.ownerDocument.querySelector(`label[for="${CSS.escape(el.id)}"]`); if (l && clip(l.textContent)) return clip(l.textContent); }
    const wrap = el.closest("label"); if (wrap && wrap !== el && clip(wrap.textContent)) return clip(wrap.textContent);
    if (el.tagName === "INPUT" && /^(submit|button|reset)$/i.test(el.type)) return clip(el.value);
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable) return clip(el.getAttribute("placeholder") || el.getAttribute("aria-placeholder") || el.dataset.placeholder || el.getAttribute("title") || "");
    return clip(el.innerText || el.textContent || el.getAttribute("title") || el.getAttribute("alt") || el.querySelector("img")?.alt || "");
  };
  const regionOf = (el) => {
    if (inCanvas) return "editor canvas";
    const d = el.closest("[role=dialog], [role=alertdialog], .media-modal, .components-modal__frame");
    if (d) {
      const t = d.getAttribute("aria-label") || d.querySelector("h1, h2, .components-modal__header-heading")?.textContent || "";
      return 'window "' + clip(t) + '"';
    }
    if (el.closest("#wpadminbar")) return "admin bar";
    if (el.closest(".block-editor-block-contextual-toolbar, .block-editor-block-toolbar")) return "block toolbar";
    if (el.closest(".components-popover, .components-dropdown__content, [role=menu], [role=listbox]")) return "open menu / popover";
    if (el.closest(".editor-inserter-sidebar, .block-editor-inserter__menu")) return "inserter";
    if (el.closest(".editor-list-view-sidebar")) return "list view";
    if (el.closest(".interface-complementary-area, .editor-sidebar, .edit-site-sidebar, .editor-global-styles-sidebar")) return "sidebar";
    if (el.closest(".editor-header, .edit-site-header-edit-mode, .edit-post-header")) return "top bar";
    if (el.closest("#wpadminbar")) return "admin bar";
    if (el.closest("#adminmenuwrap")) return "admin menu";
    if (el.closest(".edit-site-sidebar-navigation-screen, .edit-site-layout__sidebar")) return "site editor menu";
    if (el.closest(".edit-site-snackbar, .components-snackbar")) return "notice";
    return "page";
  };
  const seen = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return null;
    const v = el.ownerDocument.defaultView;
    if (r.bottom < 0 || r.right < 0 || r.top > v.innerHeight || r.left > v.innerWidth) return null;
    const cs = v.getComputedStyle(el);
    // A toggle switch or styled checkbox is a see-through input laid over its drawn track: list it when the track shows
    const drawn = el.matches("input[type=checkbox], input[type=radio]") && el.parentElement && v.getComputedStyle(el.parentElement).opacity !== "0";
    if (cs.visibility === "hidden" || (cs.opacity === "0" && !drawn) || el.closest("[aria-hidden=true], [inert]")) return null;
    const cx = Math.min(Math.max(r.left + r.width / 2, 0), v.innerWidth - 1), cy = Math.min(Math.max(r.top + r.height / 2, 0), v.innerHeight - 1);
    const top = el.ownerDocument.elementFromPoint(cx, cy);
    const covered = !(top && (top === el || el.contains(top) || top.contains(el) || top.closest("label") === el.closest("label") || (drawn && el.parentElement.contains(top))));
    return { r, covered };
  };
  for (const old of document.querySelectorAll("[data-explore]")) old.removeAttribute("data-explore");
  const items = [];
  let n = start;
  const nodes = [...document.querySelectorAll(SEL)];
  for (const el of nodes) {
    // A button inside a button-like thing (an icon inside a link) is listed once, as the outer one
    if (el.parentElement && el.parentElement.closest(SEL) && !el.matches("input, select, textarea") && el.parentElement.closest(SEL).getAttribute("role") !== "toolbar") {
      const outer = el.parentElement.closest(SEL);
      if (!outer.matches("[contenteditable=true]")) continue;
    }
    if (inCanvas && el.isContentEditable && el.parentElement?.closest("[contenteditable=true]")) continue;
    // The admin menu's top level only, unless a submenu is open
    if (el.querySelector("iframe")) continue; // the frame around the editor canvas: its content is listed instead
    const s = seen(el);
    if (!s) continue;
    const role = el.getAttribute("role") || implicit(el);
    const name = nameOf(el);
    const state = [];
    if (el.disabled || el.getAttribute("aria-disabled") === "true") state.push("disabled");
    if (el.getAttribute("aria-pressed") === "true") state.push("pressed");
    if (el.getAttribute("aria-expanded") === "true") state.push("open");
    if (el.getAttribute("aria-selected") === "true" || el.getAttribute("aria-current")) state.push("current");
    if ((el.checked || el.getAttribute("aria-checked") === "true") && !el.closest(".components-form-toggle")) state.push("checked");
    if (el.matches("input[type=checkbox], input[type=radio]")) { if (el.closest(".components-form-toggle")) state.push(el.checked ? "a switch, on" : "a switch, off"); else if (!el.checked) state.push("not checked"); }
    else if (/^(INPUT|TEXTAREA)$/.test(el.tagName) && el.value) state.push('value "' + clip(el.value).slice(0, 30) + '"');
    if (s.covered) state.push("covered by something on top");
    const blk = inCanvas ? el.closest("[data-type]") : null;
    el.setAttribute("data-explore", String(n));
    items.push({
      n, role, name, state, region: regionOf(el), block: blk ? blk.getAttribute("data-type") : null,
      tag: el.tagName.toLowerCase(), id: el.id || null, aria: el.getAttribute("aria-label"),
      box: { x: Math.round(s.r.left), y: Math.round(s.r.top), w: Math.round(s.r.width), h: Math.round(s.r.height) },
    });
    n++;
  }
  // The blocks in the canvas, as a tree
  let blocks = [];
  if (inCanvas) {
    const walk = (root, depth) => {
      for (const b of root.querySelectorAll(":scope [data-type]")) {
        if (b.parentElement.closest("[data-type]") !== (root.matches?.("[data-type]") ? root : null)) continue;
        const r = b.getBoundingClientRect();
        const kids = b.querySelectorAll("[data-type]").length;
        const text = kids ? "" : clip(b.innerText).slice(0, 40);
        const st = [];
        if (b.classList.contains("is-selected")) st.push("selected");
        if (b.classList.contains("has-child-selected")) st.push("a block inside is selected");
        if (!kids && !text && !b.querySelector("img")) st.push("empty");
        blocks.push({ depth, type: b.getAttribute("data-type"), text, state: st, box: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) } });
        if (kids) walk(b, depth + 1);
      }
    };
    const root = document.querySelector(".is-root-container") || document.body;
    walk(root, 0);
  }
  const title = clip(document.querySelector("h1")?.innerText || document.title);
  return { items, blocks, title };
}

const q = (s) => JSON.stringify(s);

export async function explore(page, label = "screen", { dir = ".", print = false } = {}) {
  const out = [];
  const main = await page.evaluate(scan, { start: 1, inCanvas: false });
  const frameEl = page.locator('iframe[name="editor-canvas"]');
  let canvas = null, offset = { x: 0, y: 0 };
  if ((await frameEl.count()) && (await frameEl.first().isVisible())) {
    const f = page.frame({ name: "editor-canvas" });
    const fb = await frameEl.first().boundingBox();
    if (f && fb) { canvas = await f.evaluate(scan, { start: main.items.length + 1, inCanvas: true }).catch(() => null); offset = fb; }
  }
  // A locator for each thing, checked to find exactly that one
  const scope = { page: page, canvas: page.frameLocator('iframe[name="editor-canvas"]') };
  const check = async (where, expr, build, n) => {
    try {
      const loc = build(scope[where]);
      if ((await loc.count()) !== 1) return false;
      return (await loc.getAttribute("data-explore", { timeout: 500 })) === String(n);
    } catch (e) { return false; }
  };
  const SCOPE = { "admin menu": "#adminmenu", "admin bar": "#wpadminbar", "top bar": ".editor-header", "sidebar": ".interface-complementary-area", "block toolbar": ".block-editor-block-toolbar", "inserter": ".editor-inserter-sidebar", "list view": ".editor-list-view-sidebar", "open menu / popover": ".components-popover", "page": "#wpbody-content" };
  const locate = async (it, where) => {
    const W = where;
    const roleOk = !["generic", "gridcell"].includes(it.role) && it.name;
    const tries = [];
    if (roleOk) tries.push([`${W}.getByRole(${q(it.role)}, { name: ${q(it.name)}, exact: true })`, (s) => s.getByRole(it.role, { name: it.name, exact: true })]);
    if (roleOk && SCOPE[it.region] && where === "page") tries.push([`${W}.locator(${q(SCOPE[it.region])}).getByRole(${q(it.role)}, { name: ${q(it.name)}, exact: true })`, (s) => s.locator(SCOPE[it.region]).getByRole(it.role, { name: it.name, exact: true })]);
    if (it.region.startsWith("window") && roleOk) tries.push([`${W}.getByRole("dialog").getByRole(${q(it.role)}, { name: ${q(it.name)}, exact: true })`, (s) => s.getByRole("dialog").getByRole(it.role, { name: it.name, exact: true })]);
    if (it.id && /^[A-Za-z][\w-]*$/.test(it.id)) tries.push([`${W}.locator("#${it.id}")`, (s) => s.locator("#" + it.id)]);
    if (it.aria) tries.push([`${W}.locator(${q(`${it.tag}[aria-label="${it.aria}"]`)})`, (s) => s.locator(`${it.tag}[aria-label="${it.aria.replace(/"/g, '\\"')}"]`)]);
    if (it.name && it.role !== "textbox") tries.push([`${W}.getByText(${q(it.name)}, { exact: true })`, (s) => s.getByText(it.name, { exact: true })]);
    for (const [expr, build] of tries) if (await check(where, expr, build, it.n)) return expr;
    // Several things share the name: say which one
    if (roleOk) {
      const all = scope[where].getByRole(it.role, { name: it.name, exact: true });
      const count = await all.count().catch(() => 0);
      for (let k = 0; k < count && k < 12; k++) {
        if ((await all.nth(k).getAttribute("data-explore", { timeout: 500 }).catch(() => null)) === String(it.n)) return `${W}.getByRole(${q(it.role)}, { name: ${q(it.name)}, exact: true }).nth(${k})  (${count} share this name)`;
      }
    }
    return `(no locator found by name: click it by its place, page.mouse.click(${it.box.x + Math.round(it.box.w / 2)}, ${it.box.y + Math.round(it.box.h / 2)}), or use its CSS classes)`;
  };

  const head = `Screen "${main.title}" · ${page.url().replace(/^https?:\/\/[^/]+/, "")}`;
  out.push(head);
  const all = [...main.items.map((i) => ({ ...i, where: "page" })), ...((canvas && canvas.items) || []).map((i) => ({ ...i, where: "canvas", box: { ...i.box, x: i.box.x + Math.round(offset.x), y: i.box.y + Math.round(offset.y) } }))];
  const windows = [...new Set(all.filter((i) => i.region.startsWith("window")).map((i) => i.region))];
  // The editor's frame does not know a window is open over it
  if (windows.length) for (const i of all) if (i.where === "canvas" && !i.state.includes("covered by something on top")) i.state.push("behind the window");
  if (windows.length) out.push(`On top: ${windows.join(", ")}. It takes the clicks: close it (or choose in it) before using anything behind it.`);
  if (canvas) out.push(`canvas = page.frameLocator('iframe[name="editor-canvas"]')  (the editor's content is inside this frame)`);
  const order = (r) => (r.startsWith("window") ? 0 : r === "open menu / popover" ? 1 : r === "block toolbar" ? 2 : 3);
  const regions = [...new Set(all.map((i) => i.region))].sort((a, b) => order(a) - order(b));
  for (const r of regions) {
    const list = all.filter((i) => i.region === r);
    out.push("", `[${r}]`);
    for (const it of list) {
      const loc = await locate(it, it.where);
      const st = it.state.length ? "  (" + it.state.join(", ") + ")" : "";
      const inBlock = it.block ? `  in ${it.block}` : "";
      out.push(`  ${String(it.n).padStart(3)} ${it.role} ${q(it.name)}${st}${inBlock}  at ${it.box.x},${it.box.y} ${it.box.w}×${it.box.h}`);
      out.push(`      ${loc}`);
    }
  }
  if (canvas && canvas.blocks.length) {
    out.push("", "[blocks in the canvas]");
    for (const b of canvas.blocks) out.push(`  ${"  ".repeat(b.depth)}${b.type}${b.text ? ' "' + b.text + '"' : ""}${b.state.length ? "  (" + b.state.join(", ") + ")" : ""}`);
    const cols = canvas.blocks.filter((b) => b.state.includes("empty") && b.type === "core/column");
    const ready = cols.some((b) => b.state.includes("selected")), waiting = cols.some((b) => !b.state.includes("selected"));
    if (ready) out.push("  The selected empty column is ready: click its + (Add block) straight away. A click on the column itself would land on that +.");
    if (waiting) out.push(`  ${ready ? "The other empty columns take" : "An empty column takes"} a click ${ready ? "themselves" : "itself"} until selected: click the column first, then its + (Add block).`);
  }

  // The screenshot, with the numbers drawn on
  const marks = all.map((i) => ({ n: i.n, ...i.box }));
  await page.evaluate((marks) => {
    const layer = document.createElement("div");
    layer.id = "__explore";
    layer.style.cssText = "position:fixed;inset:0;z-index:2147483647;pointer-events:none";
    for (const m of marks) {
      const b = document.createElement("div");
      b.style.cssText = `position:fixed;left:${m.x}px;top:${m.y}px;width:${m.w}px;height:${m.h}px;outline:1.5px solid #e5482d;`;
      const t = document.createElement("span");
      t.textContent = m.n;
      t.style.cssText = "position:absolute;left:-1px;top:-1px;background:#e5482d;color:#fff;font:600 10px/12px -apple-system,sans-serif;padding:0 2px";
      b.appendChild(t); layer.appendChild(b);
    }
    document.body.appendChild(layer);
  }, marks);
  fs.mkdirSync(dir, { recursive: true });
  const base = path.join(dir, "explore-" + label.replace(/[^\w-]+/g, "-"));
  await page.screenshot({ path: base + ".png" });
  await page.evaluate(() => document.getElementById("__explore")?.remove());
  // Leave the page as it was
  for (const f of page.frames()) await f.evaluate(() => document.querySelectorAll("[data-explore]").forEach((e) => e.removeAttribute("data-explore"))).catch(() => {});
  out.push("", `Screenshot with these numbers: ${base}.png`);
  const text = out.join("\n");
  fs.writeFileSync(base + ".txt", text + "\n");
  // The whole list is long (up to 100 KB over a flow), so only a line about each screen is printed. print: true prints it all
  if (print) console.log("\n── explore: " + label + " ──\n" + text + "\n");
  else console.log(`  explored "${label}": ${all.length} things${windows.length ? ", " + windows.join(", ") + " on top" : ""} → ${base}.txt`);
  return { text, items: all, blocks: canvas ? canvas.blocks : [], file: base };
}
