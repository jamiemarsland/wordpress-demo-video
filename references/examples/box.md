# A box with a colour, padding and rounded corners

Captured on WordPress 7.2 with Gutenberg 24.7 and rendered as written here. The helpers' snaps and places are in the table in `SKILL.md`.

About 40 seconds. A Group's sidebar has no Settings and Styles tabs in 7.2: `sidebarTab` says so, and its panels are simply there. The words go in first, so the box is big enough to show its colour. Choosing "Group" in the path at the bottom of the editor selects the box itself.

`flow.mjs`:

```js
import { away, addNew, inserterShot, closeInserter, steadyToolbar, pickGroupLayout, sidebarTab, pickColor, openPanel, field, fillField, quickInsert, removePosts, activateTheme, resetStyles, frontPage } from "./.kit/helpers.mjs";
export const name = "notice-box";
// export const replace = ...: keep the template's, with your own site address in it
export default async function ({ page, snap, openEditor, WP }) {
  const who = { site: "Rye", user: "Maya Ferreira" };
  await activateTheme(page, WP, "twentytwentyfive");
  await openEditor("/wp-admin/post-new.php", who);
  await resetStyles(page); // Accent 1 as the theme has it, whatever an earlier demo did
  await removePosts(page, ["Visit us"], { type: "pages" });

  const canvas = await addNew(page, WP, snap, openEditor, { type: "page", ...who }, "pages");
  const title = canvas.locator(".editor-post-title");
  await away(page); await snap("empty", { title });
  await title.click(); await page.keyboard.type("Visit us", { delay: 15 });
  const item = await inserterShot(page, snap, "find", "group", "Group", { before: "titled" });
  await item.click(); await steadyToolbar(page); // hidden: it would sit over the title
  await closeInserter(page, snap, "added");
  await pickGroupLayout(page, canvas, snap, "Group", "layouts");

  // Write in it first: the box is then tall enough to show its colour and corners
  const group = canvas.locator(".wp-block-group").first();
  await quickInsert(page, snap, group.getByRole("button", { name: "Add block" }), "Heading", "head", { before: "group" });
  await away(page); await snap("head-empty");
  await page.keyboard.type("Open all weekend", { delay: 15 });
  await away(page); await snap("headed");
  await page.keyboard.press("Enter"); await page.waitForTimeout(400);
  await away(page); await snap("para-empty");
  await page.keyboard.type("Bread from 8, coffee until 4.", { delay: 15 });

  // The box itself, from the path at the bottom of the editor
  const crumb = page.locator(".block-editor-block-breadcrumb").getByRole("button", { name: "Group" });
  await away(page); await snap("written", { crumb }, { hover: false });
  await crumb.click(); await page.waitForTimeout(500);
  await sidebarTab(page, "Styles");
  await pickColor(page, snap, "Background", "Accent 1", "tint", { before: "chosen" });
  // Room round the words: the two Padding sliders, top and bottom, then left and right
  const pad = (await openPanel(page, "Dimensions")).getByRole("slider");
  await away(page); await snap("tinted", { tall: pad.nth(0), wide: pad.nth(1) }, { hover: false });
  const half = async (slider) => { const b = await slider.boundingBox(); await slider.click({ position: { x: b.width * 0.5, y: b.height / 2 } }); await page.waitForTimeout(400); };
  await half(pad.nth(0)); await away(page); await snap("taller", { wide: pad.nth(1) }, { hover: false });
  await half(pad.nth(1)); await away(page); await snap("padded", {}, { hover: false });
  const border = await openPanel(page, "Border", { add: "Radius" });
  const radius = await field(border, "Radius");
  await away(page); await snap("square", { radius, group }, { hover: false });
  await fillField(page, radius, "24"); await page.waitForTimeout(500);
  const publish = page.locator(".editor-header__settings .editor-post-publish-button__button");
  await away(page); await snap("rounded", { radius, group, publish }, { hover: false });

  await publish.click();
  const notice = page.locator(".components-snackbar").first(); await notice.waitFor({ timeout: 30000 }); await page.waitForTimeout(900);
  const view = notice.getByRole("link");
  await away(page); await snap("published", { view }, { hover: false });
  await frontPage(page, snap, await view.getAttribute("href"), "live");
}
```

`steps.mjs`:

```js
export const card = { title: "Make a notice box", kicker: "WordPress in {seconds} seconds", end: "Your turn." };
export const limit = 45;
export const steps = [
  { screen: "pages" }, { caption: "Add a page" },
  { click: "add", then: "empty" }, { click: "title@0.16,0.55" },
  { type: "Visit us", into: ".editor-post-title", canvas: true, then: "titled" },
  { caption: "Add a Group" },
  { click: "plus", then: "find-open" }, { type: "group", at: "search", then: "find" },
  { click: "item", then: "added" }, { click: "close", then: "layouts" }, { click: "layout", then: "group" },
  { caption: "Write inside it" },
  { click: "appender", then: "head" }, { click: "item", then: "head-empty" },
  { type: "Open all weekend", into: ".wp-block-group h2", canvas: true, then: "headed" },
  { press: "Enter", then: "para-empty" },
  { type: "Bread from 8, coffee until 4.", into: ".wp-block-group p", canvas: true, then: "written" },
  { caption: "Give the box a colour" },
  { click: "crumb", then: "chosen" }, { click: "item", then: "tint" }, { click: "swatch", then: "tint-picked" },
  { press: "Escape", then: "tinted" },
  { caption: "Add room round the words" },
  { click: "tall", then: "taller" }, { click: "wide", then: "padded" }, { wait: 0.6 },
  { caption: "Round its corners" },
  { screen: "square" }, { click: "radius" }, { type: "24", at: "radius", then: "rounded" }, { wait: 1.2 },
  { caption: "Publish" },
  { click: "publish", then: "published" }, { click: "view", then: "live" }, { wait: 2 },
];
```
