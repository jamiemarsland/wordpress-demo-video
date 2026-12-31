# A new category, then a post put in it

Captured on WordPress 7.2 with Gutenberg 24.7 and rendered as written here. The helpers' snaps and places are in the table in `SKILL.md`.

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
