# A new category, a post put in it, then the category's page

Captured on WordPress 7.2 with Gutenberg 24.7 and rendered as written here. The helpers' snaps and places are in the table in `SKILL.md`.

About 35 seconds. Note `press: "Enter"` (the Add Category button is below the edge of the screen) and `scroll:` in the sidebar.

`flow.mjs`:

```js
import { away, addCategory, removeCategories, removePosts, steadyToolbar, inserterShot, closeInserter, tickCategory, activateTheme, publishIt, followLink } from "./.kit/helpers.mjs";
export const name = "allb";
export const address = "rye.blog"; // what the video shows in place of the test site's address
export default async function ({ page, snap, openEditor, WP }) {
  const who = { site: "Rye", user: "Maya Ferreira" };
  await activateTheme(page, WP, "twentytwentyfive");
  await openEditor("/wp-admin/post-new.php", who);
  await removePosts(page, ["Sunday loaf"]); await removePosts(page, ["Sample Page"], { type: "pages" }); // WordPress's own, in the site's menu
  await removeCategories(page, ["Recipes"]);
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
  const url = await publishIt(page, snap, "published");
  // The post as a visitor sees it ("live"), then the category's page, from the post's own link
  await followLink(page, snap, "Recipes", "archive", { from: url, before: "live" });
}
```

`steps.mjs`:

```js
export const card = { title: "Make a category", kicker: "{seconds} seconds", end: "Your turn." };
export const steps = [
  { screen: "cat-new-posts" }, { caption: "Add a category" }, { click: "categories", then: "cat-new-form" }, { type: "Recipes", at: "name", then: "cat-new-typed" },
  { press: "Enter", then: "cat-new" }, { zoom: "row@0.25,0.5", scale: 1.35, seconds: 1.3, hold: true }, { click: "addPost", then: "empty" },
  { caption: "Write a post" }, { click: "title@0.16,0.55" }, { type: "Sunday loaf", into: ".editor-post-title", canvas: true, then: "titled" },
  { caption: "Add a quote" }, { click: "plus", then: "inserter-open" }, { type: "quote", at: "search", then: "inserter" }, { click: "item", then: "quote-added" }, { click: "close", then: "quote-empty" },
  { type: "Good bread takes time.", into: "blockquote p", canvas: true, then: "quoted" },
  { caption: "Tick its category" }, { screen: "cat-before" }, { click: "postTab", then: "cat-tab" }, { scroll: "cat-panel" }, { click: "panel", then: "cat-open" }, { click: "box", then: "cat" },
  { caption: "Publish" }, { click: "publish", then: "published" }, { click: "view", then: "live" }, { wait: 0.6 },
  { caption: "See it in Recipes" }, { click: "link", then: "archive" }, { wait: 1.5 },
];
```
