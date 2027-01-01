# A colour in the Site Editor, then a page with two columns

Captured on WordPress 7.2 with Gutenberg 24.7 and rendered as written here. The helpers' snaps and places are in the table in `SKILL.md`.

About 40 seconds. The colour picker closes with Escape. A second column is clicked once to select it before its + works, and the video shows that click. `screen: "pages"` is the cut from one part of WordPress to another.

`flow.mjs`:

```js
import { away, siteEditor, openStyles, setPaletteColor, saveSiteEditor, activateTheme, resetStyles, removePosts, addNew, inserterShot, closeInserter, steadyToolbar, quickInsert } from "./.kit/helpers.mjs";
export const name = "colours-columns";
export const address = "rye.blog"; // what the video shows in place of the test site's address
export default async function ({ page, snap, openEditor, WP }) {
  const who = { site: "Rye", user: "Maya Ferreira" };
  await activateTheme(page, WP, "twentytwentyfive");
  await openEditor("/wp-admin/post-new.php", who);
  await resetStyles(page); await removePosts(page, ["Opening hours", "Sample Page"], { type: "pages" });
  await siteEditor(page, WP, who);
  await openStyles(page, snap, { before: "menu" });
  await setPaletteColor(page, snap, "Accent 1", "#E5482D", "palette");
  await saveSiteEditor(page, snap, "save");
  const canvas = await addNew(page, WP, snap, openEditor, { type: "page", ...who }, "pages");
  const title = canvas.locator(".editor-post-title");
  await away(page); await snap("empty", { title });
  await title.click(); await page.keyboard.type("Opening hours", { delay: 15 });
  const item = await inserterShot(page, snap, "find", "columns", "Columns", { before: "titled" });
  await item.click(); await steadyToolbar(page); // hidden: it would sit over the title
  await closeInserter(page, snap, "added");
  const two = canvas.getByRole("button", { name: "Two columns; equal split" });
  await away(page); await snap("layouts", { two }, { hover: false });
  await two.click(); await page.waitForTimeout(800);
  const column = (i) => canvas.locator(".wp-block-column").nth(i), plus = (i) => column(i).getByRole("button", { name: "Add block" });
  await quickInsert(page, snap, plus(0), "Paragraph", "left", { before: "columns" });
  await away(page); await snap("left-empty");
  await page.keyboard.type("Weekdays, 8 to 4", { delay: 15 });
  // The second column takes the click itself until it is selected: click the column, then its +
  await away(page); await snap("left-done", { column: column(1) }, { hover: false });
  await column(1).click({ position: { x: 20, y: 8 } }); await page.waitForTimeout(400);
  await quickInsert(page, snap, plus(1), "Paragraph", "right", { before: "right-plus" });
  await away(page); await snap("right-empty");
  await page.keyboard.type("Saturdays, 9 to 1", { delay: 15 });
  await away(page); await snap("done", { publish: page.locator(".editor-post-publish-button__button").first() }, { hover: false });
}
```

`steps.mjs`:

```js
export const card = { title: "A new colour and two columns", kicker: "WordPress in {seconds} seconds", end: "Your turn." };
export const steps = [
  { screen: "menu" }, { caption: "Open Styles" }, { click: "styles", then: "palette-colors" }, { click: "colors", then: "palette-palette" },
  { caption: "Change a colour" }, { click: "edit", then: "palette-swatches" }, { click: "swatch", then: "palette-picker" },
  { type: "E5482D", at: "hex", then: "palette-picked" }, { press: "Escape", then: "save-before" },
  { caption: "Save" }, { click: "save", then: "save-review" }, { click: "confirm", then: "save-saved" }, { wait: 1 },
  { caption: "Add a page" }, { screen: "pages" }, { click: "add", then: "empty" }, { click: "title@0.16,0.55" },
  { type: "Opening hours", into: ".editor-post-title", canvas: true, then: "titled" },
  { caption: "Add two columns" }, { click: "plus", then: "find-open" }, { type: "columns", at: "search", then: "find" },
  { click: "item", then: "added" }, { click: "close", then: "layouts" }, { click: "two", then: "columns" },
  { caption: "Fill them in" }, { click: "appender", then: "left" }, { click: "item", then: "left-empty" },
  { type: "Weekdays, 8 to 4", into: ".wp-block-column:nth-child(1) p", canvas: true, then: "left-done" },
  { click: "column@0.1,0.3", then: "right-plus" },
  { click: "appender", then: "right" }, { click: "item", then: "right-empty" },
  { type: "Saturdays, 9 to 1", into: ".wp-block-column:nth-child(2) p", canvas: true, then: "done" }, { wait: 1.5 },
];
```
