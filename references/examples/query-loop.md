# A setting on a list of posts, then the category page

Captured on WordPress 7.2 with Gutenberg 24.7 and rendered as written here. The helpers' snaps and places are in the table in `SKILL.md`.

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
