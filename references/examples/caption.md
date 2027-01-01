# An image, its caption, and a sidebar setting

Captured on WordPress 7.2 with Gutenberg 24.7 and rendered as written here. The helpers' snaps and places are in the table in `SKILL.md`.

About 35 seconds. Needs a wide picture, `loaves.png`, beside `flow.mjs` (`kit/picture.mjs <demo folder> bread` draws one: rename it), and the Gutenberg plugin: the caption's Overlay setting is not in WordPress 7.2 itself. Note the zoom on the setting and the caption together.

`flow.mjs`:

```js
import path from "node:path";
import { fileURLToPath } from "node:url";
import { away, uploadMedia, pickFromLibrary, steadyToolbar, inserterShot, closeInserter, addNew, addCaption, sidebarTab, removePosts, frontPage } from "./.kit/helpers.mjs";
const here = path.dirname(fileURLToPath(import.meta.url));
export const name = "caption-on-image";
export const address = "rye.blog"; // what the video shows in place of the test site's address

export default async function ({ page, snap, openEditor, WP }) {
  const who = { site: "Rye", user: "Maya Ferreira" };
  // Setup, not shown
  await openEditor("/wp-admin/post-new.php", who);
  await removePosts(page, ["Our loaves", "Sample Page"], { type: "pages" });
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
