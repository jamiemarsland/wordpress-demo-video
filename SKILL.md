---
name: wordpress-demo-video
description: Make a WordPress demo, tutorial or walkthrough video without recording a screen. A script does the task in a real WordPress and saves a copy of each screen as HTML; the video is rendered from those copies with typing, a pointer, zooms, click ripples, step captions and branding already in it, and optionally clicks, music and an AI voice-over. Use when someone asks for a demo or educational video of something in WordPress ("show how to add a gallery block", "make a video of publishing a post"), wants an existing demo changed or re-made for a new WordPress version, wants a vertical version for YouTube Shorts, Reels or TikTok ("make a Short of this"), or wants a concept prototype drawn over the real WordPress interface.
---

# WordPress demo videos without screen recording

WordPress is a web app, so every screen it shows is already HTML in the browser.
This skill lifts those screens out of a real, running WordPress and plays them back
as a video. Nobody records anything and nobody redraws WordPress.

A demo is a folder with two files that matter:

- `flow.mjs` does the task in the real WordPress and says when to copy the screen.
- `steps.mjs` plays the copies back: what is typed, where the pointer and
  camera go, the captions.

`kit/make.sh <demo folder>` does the rest: copy the screens, compare the copies
with the live screens, write the scene (`compositions/editor.html`), check,
render, audit. Read the `hyperframes` skill only before editing a scene by hand.

## What the person needs installed

- Node 20 or later, and `ffmpeg`.
- A Chrome for the copy step: `npx playwright-core install chromium` (once).
- For Studio demos only: WordPress Studio installed (macOS path assumed; set `STUDIO_APP` otherwise).
- The `hyperframes` skill.

Check these before the first demo and tell the person which is missing. Do not
install software for them without asking.

## Making a demo

1. **Start a WordPress to copy from**, as a background task that stays running:

   ```bash
   <this skill>/kit/start.sh 9400
   ```

   Use your tool's own background option, not `&` or `nohup`: those can end
   with the shell. It is a throwaway WordPress (Playground), and tries again by
   itself if the newest release will not install or comes up broken. Several
   can run at once, each on its own port: they take turns to start. **Go straight on: `make.sh`
   waits until it is up and signed in**, and says why if it is not. Don't
   write your own check. On another port, give the same one to `make.sh` as
   `PORT=<port>`. When the demo is done, stop only the one you started, by its
   task or process id. To copy from another site set `WP_URL`: it must already
   be signed in for the browser the kit starts, so a local or test site only.

2. **Start from the working example**: `<this skill>/kit/new.sh <demo folder>`
   (a folder that already holds a picture or `blueprint.json` is fine). For a
   vertical Short, `new.sh --short`, and read `references/shorts.md`. The
   first time the kit is used on a machine, run `make.sh` on it unchanged, to
   prove the setup works. After that, skip this.

   **Then read the finished demo nearest to the task**, and only that one (two
   when the task joins two):

   | Demo in `references/examples/` | It shows |
   | --- | --- |
   | `caption.md` | An image from the library, its caption, a sidebar setting seen with what it changes |
   | `category.md` | A new category, a Quote block, the category ticked, published, then the category's page |
   | `colours-columns.md` | A colour in the Site Editor, then a page with two columns |
   | `query-loop.md` | A setting on a list of posts, then links followed on the site |
   | `box.md` | A Group with a heading and paragraph in it: background colour, padding, rounded corners. Published, then opened with View Page |

   For a task that joins two of them, put one flow after the other in one
   file, give the screens names that don't clash, and cut across with
   `{ caption: "..." }, { screen: "first-of-the-second" }`.

3. **Write the flow** in `flow.mjs`: `export default async function ({ page,
   snap, drag, openEditor, explore, WP })`. Do the task as a person would,
   with real clicks and typing, and call `snap("name", { places })` at each
   moment the video needs a screen. Write addresses as `WP + "/wp-admin/"`, so
   the flow works on any port. Name a screen for what it shows; the capture
   stops if a name is one of the scene's own (`caption`, `pointer`, `bg`).

   **When the examples and helpers below cover the task, go straight to step 4,
   then `make.sh`.** Don't explore first to be sure: that runs the whole task
   an extra time, a minute or more, and the capture does the same checks. If a
   flow fails, the capture stops there and writes that screen to
   `explore/explore-failed.txt`: read it first.

   **Explore only for a screen neither covers**, rather than guess names or
   write probe scripts. Write the flow up to that screen with a `snap` on it
   and run `make.sh --explore <demo folder>`, which copies nothing.
   `explore/explore-<snap>.txt` lists every button, link, field and tab in view
   with its exact name, state and a checked Playwright locator, and the blocks
   as a tree; the `.png` has the same numbers on it.

4. **Write the scene as steps** in `steps.mjs` (`new.sh` keeps the template's
   as `steps.example.mjs`). See "Steps" below.

5. **Make it**: `<this skill>/kit/make.sh <demo folder>` copies, checks,
   renders and audits. `VIDEO=demo.mp4` names the video (by default
   `<folder>.mp4`). It can take over 2 minutes: run it in the background.
   - `make.sh --capture`: only copies the screens. Places are in `states.json`.
   - `make.sh --scene`: no new copy, for a change to `steps.mjs` only (about 40 seconds).

6. **Look before you reply.** Open `<video>-sheet.png`, a frame every 1.5 s
   (`kit/sheet.sh <video.mp4> 0.5` for a closer one), then
   `npx hyperframes snapshot --at <seconds>` where you are unsure. Read what the
   audit at the end of `make.sh` says: fix every flash (a screen on for under
   half a second), and look at each blink (a pointer passing is fine, text or a
   panel is not). It leaves out what moves on purpose.

## Steps

```js
export const card = { title: "Publish a post", kicker: "WordPress in {seconds} seconds", end: "Your turn." };
export const limit = 40;   // only when the person gives a maximum length
export const steps = [
  { screen: "empty" },
  { caption: "Give your post a title" },
  { click: "title@0.16,0.55" },                         // a place from snap(); @ aims inside it
  { type: "Notes from a week in Lisbon", into: ".editor-post-title", canvas: true, then: "title" },
  { caption: "Write" },
  { screen: "paragraph-empty" },
  { type: "We landed with no plan beyond good coffee.", into: "p.wp-block-paragraph", canvas: true, then: "paragraph" },
  { zoom: "paragraph", scale: 1.35, hold: true },       // in, and back out
  { caption: "Publish" },
  { click: "publish", then: "published" },
  { wait: 1.5 },
];
```

| Step | What it does |
| --- | --- |
| `{ screen: "name" }` | Cuts to a screen |
| `{ caption: "..." }` | One short line, up until the next one (1.6 s at least). Say what the person is doing, in their words, not the control's name |
| `{ click: "place", then: "name" }` | Glides, clicks, shows the next screen. `{ point: "place" }` only glides |
| `{ type: "...", into: "css", canvas: true, then }` | Types in the writing area |
| `{ type: "24", at: "radius", then }` | Types in a form field, named by its place |
| `{ press: "Enter", then }` | Shows the key by the pointer |
| `{ zoom: "place", scale: 1.4 }` | The camera goes in. `zoom: ["setting", "what-it-changes"]` frames both |
| `{ scroll: "name" }` | Scrolls the sidebar to how it is on that screen |
| `{ wait: 1 }` | Holds |

Click, point, type and zoom steps take `on: "name"`, the screen their place is
marked on, when that is not the one showing. Every place must be given to
`snap()` on that screen; the tool names any that are missing.

- **Type on the screen from before the typing, and use `then:` for the one
  after it.** A copy that already holds the text gives it away: a title shows in
  the top bar, a search shows its results. A field keeps its old value until
  the first key; `start: ""` is only for a copy that already holds the text.
- **Leave `seconds` off.** Typing takes 0.055 s a letter, from 0.5 to 3 s, so
  `seconds:` usually makes it slower. A zoom stays while the next steps happen
  inside the picture, waits included, and comes back out for the next caption
  or a step outside it. `hold: true` waits for the camera to come back out: use
  it only when nothing is typed or clicked in the zoom.
- **Zooming on two places** needs both marked on the same screen. Name part of
  a large one: `"photo@0.7,0.9"`. Aimed near an edge or corner
  (`"photo@0.9,0.1"`), the zoom keeps that corner in the picture. Too far
  apart, the camera stays still and the run says so. Near the window's edge a zoom shows a strip of the
  background beside it: that is normal, and aiming further in avoids it.
- **The rest is done for you**: captions come up with their screen, a sidebar
  copied further down is shown scrolling there, nothing is typed while the
  camera moves, and the pointer moves off the words it would cover (`stay:
  true` on a step leaves it).
- **Length.** Over `limit`, nothing is rendered, and you are told the time each
  caption and the longest steps take: cut there, then `make.sh --scene`. A click
  that shows a new screen takes about 1 second; the two cards take 5.
- `{seconds}` in the kicker is filled in, to the nearest 5. A title fits on one
  line up to about 33 characters, two up to 60.

Edit `compositions/editor.html` by hand only for what steps cannot say (a
button showing busy, a value that follows the typing elsewhere).

## Rules for flows

- **Only real steps.** If a step fails, the product does not work that way,
  and the demo must not pretend it does. Report it.
- **One snap per visible state**: before the typing and again with the text in
  place, and whenever a panel opens, a block goes in or a notice appears. Not
  one per letter.
- **Mark where the pointer goes**: pass a Playwright locator to `snap` for
  everything it will visit, on the screen *before* the click.
- **Call `away(page)` before a snap**, or pass `snap(name, places, { hover:
  false })`: a copy keeps the look of whatever the mouse is over and the
  keyboard is in. `hover: false` also drops focus, and a few panels show only
  while they have it. A menu that opens on hover needs `locator.hover()` and
  its own snap.
- **The window is 1280x720.** A place below the bottom edge gets a warning:
  scroll it into view, or press Enter in a form's field instead of its button.
- **Flows must be safe to run twice.** `make.sh` runs again for every change.
  Start with `removePosts(page, [the titles it makes])`; `uploadMedia` and
  `ensurePost` check for themselves. What can't be undone (a plugin installed)
  needs a fresh WordPress: say so in a comment at the top.
- **`openEditor(path, { site, user })`** is for the post editor and the site
  editor (`/wp-admin/site-editor.php?canvas=edit`): give it a believable site
  name and author. It dismisses the welcome guides, closes panels an earlier
  run left open, and makes Publish one click (`prepublish: true` keeps the
  "Are you ready?" step). An existing post: `openEditor(post.edit)`, from
  `ensurePost`. Other admin screens (Plugins, Settings, WooCommerce):
  `page.goto(WP + "/wp-admin/...")`.
- **The block toolbar** floats over the content and flashes between copies.
  Call `steadyToolbar(page)` as soon as the first block is in, and
  `steadyToolbar(page, false)` only around a step that clicks a toolbar button.
- **Hide only what a script causes**, with `page.addStyleTag`, and say in a
  comment what and why. Never something a real user would see.
- **Pictures go in as setup**, not snapped. Ask the person for theirs. If they
  have none, draw stand-ins, never download any: `node <this
  skill>/kit/picture.mjs <demo folder> coffee plant` (also `bread`, `jam`,
  `hills`, `books`, or your own SVG), and say so in the report. **A picture
  the person gave you goes in whole**, also a tall one that runs off the bottom
  of the screen. Crop it only when what the demo shows would be out of sight, as
  a caption beneath it is, to about 16:9 where the subject is, and say so:
  `ffmpeg -i in.png -vf "crop=iw:iw*9/16:0:(ih-oh)*0.3" wide.png` (0 keeps the top, 1 the bottom).
  Text that will lie over a picture needs a plain, dark area behind it.
- **Columns:** choosing a layout selects the first column, so click its +
  straight away. The others take the click themselves first: click the column,
  then its +.
- **A colour on a Group** has no padding round the words unless you add it, so
  they touch its edge. `box.md` shows padding; leave it out if time is short.
- **The front of the site** has WordPress's "Sample Page" in its menu:
  `removePosts(page, ["Sample Page"], { type: "pages" })` in the setup, as the
  examples do. The Site Editor's preview shows it too. The capture says at the
  end if it, or the name "My WordPress Website", is still on a screen.
- **Enter after a heading starts a paragraph**, in a column or group too. Snap
  after each.
- **A list of posts (Query Loop)** holds a hidden second copy of one post, so
  use `queryPost` and `selectInQuery`, not `.first()`.
- **Addresses are tidied for you**: `export const address = "rye.blog"` in the
  flow is what the video shows in place of the test site's `127.0.0.1`, and each
  post gets its own (`/our-menu/`). `export const replace = [[/pattern/g,
  "text"]]` is only for other text to swap.
- **A plugin, another language, an editor preference** ("spotlight mode") or a
  YouTube player: read `references/setup.md`. A plugin goes in when WordPress
  starts: `start.sh 9400 --blueprint=blueprint.json`, with `"login": true` in it.
- What a flow returns lands in `states.js` as `data`, for a scene written by hand.

## Helpers

In `kit/helpers.mjs`, tested on WordPress 7.2 and Gutenberg 24.7:
`import { away, uploadMedia } from "./.kit/helpers.mjs";`. This table is all you
need: no need to read the code. For anything not here, take the locators from
`--explore`.

**Put `await` before every one** except `queryPost`. Each does the real step on
the selected block and leaves it selected. Two leave the click to you:
`inserterShot` returns the block to click, and `sidebarTab` opens the tab but not
its panels. A misspelt option stops the flow and says what the helper takes.

**Steps that are shown.** Snaps are in the order they happen, each with its
places in brackets; `<as>` is the name you pass. `{ before: "name" }` also snaps
the screen before the first click, with that click's place on it.

| Helper | Snaps (places) |
| --- | --- |
| `addNew(page, WP, snap, openEditor, { type: "page", site, user }, as)`: the list of posts or pages, its Add button, the empty editor. Returns the canvas | `<as>` (`add`) |
| `inserterShot(page, snap, as, "image", "Image", { before })`: the block inserter, searched. Returns the item: click it | `before` (`plus`), `<as>-open` (`plus`, `search`), `<as>` (`plus`, `search`, `item`) |
| `closeInserter(page, snap, name)`: after clicking the item. WordPress leaves the inserter open; the keyboard goes back to the new block | `name` (`close`) |
| `quickInsert(page, snap, appender, "Paragraph", as, { before })`: the + in an empty column or group. Exact name: "Heading" is not "Heading 2" | `before` (`appender`), `<as>` (`item`). If the block was not among the suggestions the run says so, and `<as>-open` (`search`) comes first |
| `pickGroupLayout(page, canvas, snap, "Group", as)`: a new Group asks for Group, Row, Stack or Grid. Colour it straight away with `pickColor`, or write in it first | `<as>` (`layout`) |
| `pickFromLibrary(page, snap, title, as)`: in the media window | `<as>-upload` (`tab`) only if it opened on Upload, `<as>-library` (`thumb`, `select`, `tab`), `<as>-picked` (`thumb`, `select`) |
| `addCaption(page, canvas, snap, text, as)`: a caption for an Image block | `<as>-before` (`add`, `img`), `<as>-empty` (`cap`, `img`), `<as>` (`cap`, `img`) |
| `sidebarTab(page, "Styles", snap, { before })`: the block sidebar's icon tabs (colours, borders and sizes are under Styles). Returns the tab, or null when the block has no tabs (a Group) | `before` (`tab`) |
| `pickColor(page, snap, "Background", "Accent 1", as, { before })`: a block's colour, `"Text"` or `"Background"` | `before` (`item`), `<as>` (`item`, `swatch`), `<as>-picked` (`item`, `swatch`). It then presses Escape itself; show that with `{ press: "Escape", then: "<your next screen>" }` |
| `tickCategory(page, snap, "Recipes", as)`: Post tab, down to Categories, tick it | `<as>-before` (`postTab`), `<as>-tab`, `<as>-panel` (`panel`), `<as>-open` (`box`), `<as>` (`box`, `publish`) |
| `addCategory(page, WP, snap, "Recipes", as)`: a new category on its own screen, added with Enter | `<as>-posts` (`categories`), `<as>-form` (`name`), `<as>-typed` (`name`), `<as>` (`row`, `addPost`) |
| `openStyles(page, snap, { before })`: the Site Editor's Styles | `before` (`styles`) |
| `setPaletteColor(page, snap, "Accent 1", "#E5482D", as)`: after `openStyles` | `<as>-colors` (`colors`), `<as>-palette` (`edit`), `<as>-swatches` (`swatch`), `<as>-picker` (`swatch`, `hex`: type here, without `start`), `<as>-picked` (`swatch`, `hex`). It then presses Escape itself, as `pickColor` does |
| `saveSiteEditor(page, snap, as)`: Save, then the panel that asks again | `<as>-before` (`save`), `<as>-review` (`save`, `confirm`), `<as>-saved` (`notice`) |
| `selectInQuery(page, canvas, snap, "Sunday loaf", ".wp-block-post-featured-image", as, { places })`: a block inside one post of a Query Loop. It takes two clicks: the first selects the Post Template | `<as>-list` (`block`), `<as>-post` (`block`), `<as>` (`block`, and your places) |
| `openPanel(page, "Dimensions", { add: "Minimum height", snap, as })`: turns on a setting its panel hides, shown. Nothing is snapped if it is there already | `<as>-before` (`options`), `<as>-menu` (`add`), `<as>-added`, then Escape as above |
| `publishIt(page, snap, as, { before, places })`: Publish, or Save on a post already published, and its notice. Returns the address | `before` (`publish`, and your places), `<as>` (`view`, `publish`). Places can also go straight in: `{ before: "rounded", radius }` |
| `followLink(page, snap, "Recipes", as, { from: url, before: "live", places: { post: locator } })`: a link on the front of the site, by its words: a post's category, a menu item. `from` opens the page it is on, so no `frontPage` first | `before`, or `<as>-before` (`link`), `<as>` (your `places`, on the page it leads to) |
| `frontPage(page, snap, url, as, places, y, { toolbar })`: the site as a visitor sees it, pictures loaded, admin toolbar hidden unless `toolbar: true` | `<as>` (your places) |

**Places and fields, not snapped**

| Helper | What it does |
| --- | --- |
| `away(page)` | Moves the mouse where it leaves no hover look. Call it before a snap |
| `const border = await openPanel(page, "Border", { add: "Radius" })` | A sidebar panel by its heading, scrolled into view. `add` turns on a setting it hides, off camera: to show it, see above |
| `const radius = await field(border, "Radius")` | A box in a panel by its label (the Border panel's first box is the width). It may hold a value already: Radius starts at the theme's own, 5 in Twenty Twenty-Five on some blocks. Then `snap("border", { radius })` |
| `await fillField(page, radius, "24")` | Types over what a field already holds. In the scene: `{ click: "radius" }, { type: "24", at: "radius", then: "rounded" }` |
| `queryPost(canvas, "Sunday loaf")` | One post in a Query Loop, the visible one |
| `steadyToolbar(page)` | Hides the floating block toolbar; `steadyToolbar(page, false)` shows it again |

**Setup, not shown.** All are safe to run twice. Those marked * need an editor
screen (`openEditor` or `siteEditor` first): the lists in wp-admin (Posts,
Categories, Themes) and the front of the site can't run them, and say so.

| Helper | What it does |
| --- | --- |
| `uploadMedia(page, file, { title, alt })` * | A picture into the Media Library, once; replaced when the file has changed. Returns `{ id, url }` |
| `ensurePost(page, { title, content, type, status, featured })` * | A post or page the demo needs, found by title. `content` is block markup, `featured` a media id, `type` is `"posts"` (the default), `"pages"` or a plugin's own; `date` and `categories` (ids) work too. Returns `{ id, link, edit }` |
| `removePosts(page, ["Opening hours"], { type: "pages" })` * | Deletes what earlier runs made, for good. `{ all: true, keep: [...] }` clears the rest too, "Hello world!" included |
| `removeCategories(page, ["Recipes"])` * | The same for categories |
| `activateTheme(page, WP, "twentytwentyfive")` | The test WordPress may start on another theme ("Ipsum") |
| `resetStyles(page)` * | Colours and fonts back as the theme made them; on a WordPress from `start.sh`, the count of revisions in Styles starts again too |
| `siteEditor(page, WP, { site, user })` | Opens the Site Editor at its menu, where `openEditor` would wait for a canvas that isn't there |
| `siteIdentity(page, { site, user })` * | Site title and name, for a screen opened with `page.goto` |

## The look

Set in `index.html`, on the scene's element:
`data-variable-values='{"zoom":"calm","frame":"full"}'`. `zoom` is `none`,
`calm`, `standard` or `lively`; `frame` is `window`, `full` (full screen) or
`selected` (an outlined object on white). Before using `full`, `selected` or a
scene written by hand, read `references/scenes.md`.

## When the demo needs more

Read only the one that applies:

- A vertical Short (YouTube Shorts, Reels, TikTok): `references/shorts.md`
- Music, click sounds, a voice-over, or timing to the beat: `references/sound.md`
- The person's own colours, logo or font: `references/branding.md`
- Changing a demo later (new WordPress version, new words, another language): `references/changing.md`
- WordPress Studio (the desktop app): `references/studio.md`
- Dragging, resizing or anything measured while the mouse is held: `references/drag.md`
- A prototype drawn over the real interface: `references/prototypes.md`
- A plugin, another language, editor preferences: `references/setup.md`

## What this is not for

- Proof. For a claim such as "this takes three clicks", or a support case
  that must match one user's screen, record the real product.
- Things with no fixed result: AI output, live data, third-party services.

## Where this skill and `hyperframes` differ

Follow this skill where the two disagree. A demo here renders straight away
without a Studio preview stop, because a re-render takes a minute or two. It is silent
unless the person asks for sound (see `references/sound.md`), so offer sound rather than
adding it unasked.

## Report honestly

After `make.sh`, tell the person: the video's length, the "copy against the
live screen" numbers if any is above 0.5 (`make.sh` lists those: open the two
pictures it names and find the cause first), which screens changed since the last
copy, anything the flow hid, and anything in the video that is simulated
beyond typing, pointer and busy states.
