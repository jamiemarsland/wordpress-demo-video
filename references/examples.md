# Whole demos to copy from

Four finished demos, each captured on WordPress 7.2 with Gutenberg 24.7 and
rendered as written here, in one go. Take the one nearest to the task and change
the words. The helpers' snaps and places are in the table in `SKILL.md`.

- An image, its caption, and a sidebar setting seen with what it changes
- A new category, then a post put in it
- A colour in the Site Editor, then a new page with two columns
- A setting on a list of posts (Query Loop), then the category page

## An image, its caption, and a sidebar setting

About 35 seconds. Needs a wide picture, `loaves.png`, beside `flow.mjs` (`kit/picture.mjs <demo folder> bread` draws one: rename it), and the Gutenberg plugin: the caption's Overlay setting is not in WordPress 7.2 itself. Note the zoom on the setting and the caption together.

`flow.mjs`:

```js
import path from "node:path";
import { fileURLToPath } from "node:url";
import { away, uploadMedia, pickFromLibrary, steadyToolbar, inserterShot, closeInserter, addNew, addCaption, sidebarTab, removePosts, frontPage } from "./.kit/helpers.mjs";
const here = path.dirname(fileURLToPath(import.meta.url));
export const name = "caption-on-image";
// export const replace = ...: keep the template's, with your own site address in it

export default async function ({ page, snap, openEditor, WP }) {
  const who = { site: "Rye", user: "Maya Ferreira" };
  // Setup, not shown
  await openEditor("/wp-admin/post-new.php", who);
  await removePosts(page, ["Our loaves"], { type: "pages" });
  await uploadMedia(page, path.join(here, "loaves.png"), { title: "Two loaves", alt: "Two scored loaves" });

  const canvas = await addNew(page, WP, snap, openEditor, { type: "page", ...who }, "pages");
  const title = canvas.locator(".editor-post-title");
  await away(page); await snap("empty", { title });
  await title.click(); await page.keyboard.type("Our loaves", { delay: 15 });

  const item = await inserterShot(page, snap, "find", "image", "Image", { before: "titled" });
  await item.click(); await steadyToolbar(page); // hidden: it floats over the title and flashes between copies
  const library = canvas.getByRole("button", { name: "Media Library" }); await library.waitFor();
  await closeInserter(page, snap, "added");
  await away(page); await snap("placed", { library }, { hover: false });
  await library.click(); await pickFromLibrary(page, snap, "Two loaves", "media");

  const cap = await addCaption(page, canvas, snap, "Morning light", "cap");
  await sidebarTab(page, "Settings", snap, { before: "settings-tab" });
  // Both the setting and the caption are marked on both screens, so the zoom can hold the two together
  const overlay = page.getByRole("radio", { name: "Overlay" });
  await away(page); await snap("below", { overlay, cap }, { hover: false });
  await overlay.click(); await page.waitForTimeout(700);
  await away(page); await snap("overlaid", { overlay, cap, publish: page.locator(".editor-header__settings .editor-post-publish-button__button") }, { hover: false });

  await page.locator(".editor-header__settings .editor-post-publish-button__button").click();
  const notice = page.locator(".components-snackbar").first(); await notice.waitFor({ timeout: 30000 }); await page.waitForTimeout(900);
  const view = notice.getByRole("link");
  await away(page); await snap("published", { view }, { hover: false });
  await frontPage(page, snap, await view.getAttribute("href"), "live");
}
```

`steps.mjs`:

```js
export const card = { title: "Put a caption on the image", kicker: "WordPress in {seconds} seconds", end: "Your turn." };
export const steps = [
  { screen: "pages" }, { caption: "Add a page" },
  { click: "add", then: "empty" }, { click: "title@0.16,0.55" },
  { type: "Our loaves", into: ".editor-post-title", canvas: true, then: "titled" },
  { caption: "Add an image" },
  { click: "plus", then: "find-open" }, { type: "image", at: "search", then: "find" },
  { click: "item", then: "added" }, { click: "close", then: "placed" },
  { click: "library", then: "media-library" }, { click: "thumb", then: "media-picked" }, { click: "select", then: "cap-before" },
  { caption: "Write its caption" },
  { click: "add", then: "cap-empty" },
  { zoom: "cap", scale: 1.5 },
  { type: "Morning light", into: "figcaption", canvas: true, then: "cap" }, { wait: 1.4 },
  { caption: "Move it onto the image" },
  { screen: "settings-tab" }, { click: "tab", then: "below" },
  { zoom: ["overlay", "cap"] }, { wait: 0.8 }, { click: "overlay", then: "overlaid" }, { wait: 3 },
  { caption: "Publish" },
  { click: "publish", then: "published" }, { click: "view", then: "live" }, { wait: 2 },
];
```

## A new category, then a post put in it

About 35 seconds. Note `press: "Enter"` (the Add Category button is below the edge of the screen) and `scroll:` in the sidebar.

`flow.mjs`:

```js
import { away, addCategory, removeCategories, removePosts, steadyToolbar, inserterShot, closeInserter, tickCategory, frontPage } from "./.kit/helpers.mjs";
export const name = "allb";
// export const replace = ...: keep the template's, with your own site address in it
export default async function ({ page, snap, openEditor, WP }) {
  const who = { site: "Rye", user: "Maya Ferreira" };
  await openEditor("/wp-admin/post-new.php", who);
  await removePosts(page, ["Sunday loaf"]); await removeCategories(page, ["Recipes"]);
  await addCategory(page, WP, snap, "Recipes", "cat-new");
  const canvas = await openEditor("/wp-admin/post-new.php", who);
  const title = canvas.locator(".editor-post-title");
  await away(page); await snap("empty", { title });
  await title.click(); await page.keyboard.type("Sunday loaf", { delay: 15 });
  await steadyToolbar(page);
  const item = await inserterShot(page, snap, "inserter", "quote", "Quote", { before: "titled" });
  await item.click(); await page.waitForTimeout(900);
  await closeInserter(page, snap, "quote-added"); await steadyToolbar(page);
  await away(page); await snap("quote-empty");
  await page.keyboard.type("Good bread takes time.", { delay: 15 });
  await snap("quoted");
  await tickCategory(page, snap, "Recipes", "cat");
  await page.locator(".editor-header__settings .editor-post-publish-button__button").click();
  const notice = page.locator(".components-snackbar").first(); await notice.waitFor({ timeout: 30000 }); await page.waitForTimeout(900); await away(page);
  const view = notice.getByRole("link"); await snap("published", { view });
  await frontPage(page, snap, await view.getAttribute("href"), "live", { h: page.locator("h1").first() });
}
```

`steps.mjs`:

```js
export const card = { title: "Make a category", kicker: "{seconds} seconds", end: "Your turn." };
export const steps = [
  { screen: "cat-new-posts" }, { caption: "Add a category" }, { click: "categories", then: "cat-new-form" }, { type: "Recipes", at: "name", then: "cat-new-typed" },
  { press: "Enter", then: "cat-new" }, { zoom: "row@0.25,0.5", scale: 1.35, seconds: 1.3, hold: true }, { click: "addPost", then: "empty" },
  { caption: "Write a post" }, { click: "title@0.16,0.55" }, { type: "Sunday loaf", into: ".editor-post-title", canvas: true, then: "titled" },
  { click: "plus", then: "inserter-open" }, { type: "quote", at: "search", then: "inserter" }, { click: "item", then: "quote-added" }, { click: "close", then: "quote-empty" },
  { type: "Good bread takes time.", into: "blockquote p", canvas: true, then: "quoted" },
  { caption: "Tick it" }, { screen: "cat-before" }, { click: "postTab", then: "cat-tab" }, { scroll: "cat-panel" }, { click: "panel", then: "cat-open" }, { click: "box", then: "cat" },
  { click: "publish", then: "published" }, { click: "view", then: "live" }, { wait: 1 },
];
```

## A colour in the Site Editor, then a page with two columns

About 40 seconds. The colour picker closes with Escape. A second column is clicked once to select it before its + works, and the video shows that click. `screen: "pages"` is the cut from one part of WordPress to another.

`flow.mjs`:

```js
import { away, siteEditor, openStyles, setPaletteColor, saveSiteEditor, activateTheme, resetStyles, removePosts, addNew, inserterShot, closeInserter, steadyToolbar, quickInsert } from "./.kit/helpers.mjs";
export const name = "colours-columns";
// export const replace = ...: keep the template's, with your own site address in it
export default async function ({ page, snap, openEditor, WP }) {
  const who = { site: "Rye", user: "Maya Ferreira" };
  await activateTheme(page, WP, "twentytwentyfive");
  await openEditor("/wp-admin/post-new.php", who);
  await resetStyles(page); await removePosts(page, ["Opening hours"], { type: "pages" });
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

## A setting on a list of posts, then the category page

About 25 seconds. Needs the Gutenberg plugin ("Feature the first image" is not in WordPress 7.2 itself), and `bread.png`, `coffee.png` and `plant.png` from `kit/picture.mjs`. A block inside a list of posts takes two clicks to select: `selectInQuery` does both and snaps each.

`flow.mjs`:

```js
import path from "node:path";
import { fileURLToPath } from "node:url";
import { away, uploadMedia, steadyToolbar, removePosts, removeCategories, ensurePost, activateTheme, selectInQuery, followLink, frontPage } from "./.kit/helpers.mjs";
const here = path.dirname(fileURLToPath(import.meta.url));
export const name = "missing-picture";
// export const replace = ...: keep the template's, with your own site address in it
const para = (t) => `<!-- wp:paragraph --><p>${t}</p><!-- /wp:paragraph -->`;
export default async function ({ page, snap, openEditor, WP }) {
  const who = { site: "Rye", user: "Maya Ferreira" };
  // Setup, not shown: three posts, one with a picture only in its text, and a page that lists them
  await activateTheme(page, WP, "twentytwentyfive");
  await openEditor("/wp-admin/post-new.php", who);
  await removePosts(page, { all: true }); await removePosts(page, ["Journal"], { type: "page" }); await removeCategories(page, ["Recipes"]);
  const cat = await page.evaluate(async () => (await wp.apiFetch({ path: "/wp/v2/categories", method: "POST", data: { name: "Recipes" } })).id);
  const loaves = await uploadMedia(page, path.join(here, "bread.png"), { title: "Two loaves", alt: "Two loaves" });
  const coffee = await uploadMedia(page, path.join(here, "coffee.png"), { title: "Coffee", alt: "A cup of coffee" });
  const plant = await uploadMedia(page, path.join(here, "plant.png"), { title: "Plant", alt: "A plant" });
  await ensurePost(page, { title: "Coffee first", content: para("One cup before anything else."), featured: coffee.id, date: "2026-12-01T08:00:00" });
  await ensurePost(page, { title: "The window plant", content: para("It leans towards the light."), featured: plant.id, date: "2026-12-02T08:00:00" });
  await ensurePost(page, { title: "Sunday loaf", date: "2026-12-03T08:00:00", categories: [cat], content: `<!-- wp:image {"id":${loaves.id},"sizeSlug":"full","linkDestination":"none"} --><figure class="wp-block-image size-full"><img src="${loaves.url}" alt="Two loaves" class="wp-image-${loaves.id}"/></figure><!-- /wp:image -->` + para("Good bread takes time.") });
  const journal = await ensurePost(page, { title: "Journal", type: "page", content: `<!-- wp:query {"queryId":1,"query":{"perPage":3,"pages":0,"offset":0,"postType":"post","order":"asc","orderBy":"date","inherit":false},"align":"wide"} -->
<div class="wp-block-query alignwide"><!-- wp:post-template {"layout":{"type":"grid","columnCount":3}} -->
<!-- wp:post-featured-image {"aspectRatio":"4/3"} /-->
<!-- wp:post-title {"level":3,"isLink":true,"fontSize":"large"} /-->
<!-- /wp:post-template --></div>
<!-- /wp:query -->` });

  const canvas = await openEditor(journal.edit, who);
  const fallback = page.getByRole("checkbox", { name: "Feature the first image" });
  await selectInQuery(page, canvas, snap, "Sunday loaf", ".wp-block-post-featured-image", "pic", { places: { fallback } });
  await fallback.click(); await page.waitForTimeout(2000);
  const save = page.locator(".editor-header__settings .editor-post-publish-button__button");
  await away(page); await snap("pic-on", { fallback, save, block: canvas.locator(".wp-block-post-featured-image:visible").last() }, { hover: false });
  await save.click();
  const notice = page.locator(".components-snackbar").first(); await notice.waitFor({ timeout: 30000 }); await page.waitForTimeout(900);
  const view = notice.getByRole("link"); await away(page); await snap("saved", { view, save }, { hover: false });
  await frontPage(page, snap, await view.getAttribute("href"), "live");
  await followLink(page, snap, "Sunday loaf", "post");
  await followLink(page, snap, "Recipes", "archive");
}
```

`steps.mjs`:

```js
export const card = { title: "Fill in a missing picture", kicker: "WordPress in {seconds} seconds", end: "Your turn." };
export const steps = [
  { caption: "One post has no picture" }, { screen: "pic-list" }, { wait: 1 },
  { click: "block", then: "pic-post" }, { click: "block", then: "pic" },
  { caption: "Use the first image in the post" },
  { zoom: ["fallback", "block"] }, { wait: 0.8 }, { click: "fallback", then: "pic-on" }, { wait: 2 },
  { caption: "Save" }, { click: "save", then: "saved" }, { wait: 1.6 },
  { caption: "See it on your site" }, { click: "view", then: "live" }, { wait: 1.5 },
  { caption: "Follow it to its category" }, { screen: "post-before" }, { click: "link", then: "post" },
  { screen: "archive-before" }, { click: "link", then: "archive" }, { wait: 1.5 },
];
```
