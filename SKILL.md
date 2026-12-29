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
- `compositions/editor.html` plays the copies: what is typed, where the pointer
  and camera go, the captions, the branding.

`kit/make.sh <demo folder>` does the rest: copy the screens, compare the copies
with the live screens, say which screens changed since last time, check, render.

A demo written as a list of steps (`steps.mjs`) needs nothing more. Read the
`hyperframes` skill only before editing a scene by hand: it holds the rules
the renderer enforces, and its own workflow (Studio preview, story options) is
for other kinds of video, not these demos.

## What the person needs installed

- Node 20 or later, and `ffmpeg`.
- A Chrome for the copy step: `npx playwright-core install chromium` (once).
- For Studio demos only: WordPress Studio installed (macOS path assumed; set `STUDIO_APP` otherwise).
- The `hyperframes` skill.

Check these before the first demo and tell the person which is missing. Do not
install software for them without asking.

## Making a demo

1. **Start a WordPress to copy from.** Run it in the background and leave it
   running while you work:

   ```bash
   <this skill>/kit/start.sh 9400
   ```

   It is a throwaway WordPress on this machine (WordPress Playground). If the
   newest Playground will not install, `start.sh` tries again by itself, then
   uses the release before. **Go straight on: `make.sh` waits until it is up
   and signed in**, and says why if it gave up. Don't write your own check: a plain
   `curl` never gets past the login redirect. On another port, pass the same
   port to `make.sh` as `PORT=<port>` (or the whole address as `WP_URL`). When the demo is done, stop
   it: only the one you started, by its task or process id. To copy from another site
   instead, set `WP_URL`; that site must already be signed in for the browser
   the kit starts, so a local or test site only.

2. **Start from the working example.**

   ```bash
   <this skill>/kit/new.sh <new demo folder>
   ```

   For a vertical Short, use `new.sh --short <new demo folder>` and read
   `references/shorts.md`.

   The new folder is the "write and publish a post" demo, complete. The first
   time the kit is used on a machine, run `kit/make.sh` on it once, unchanged,
   to prove the setup works. After that, skip this: it costs a full copy and
   render.

3. **Write the flow** in `flow.mjs`. To see the screens and the pointer's
   places before writing the scene, copy them without rendering:
   `make.sh --capture <demo folder>`. Do the task exactly as a person would, with
   real clicks and real typing, and call `snap("name", { places })` at each
   moment the video needs a screen. Rules for flows are below.

   The flow is `export default async function ({ page, snap, drag, openEditor,
   explore, WP })`. `WP` is the test WordPress's address, from `PORT` or
   `WP_URL`: `page.goto(WP + "/wp-admin/")`. Use it rather than writing the
   address into the flow, so the flow works on any port.

   **Screen names the scene already uses** can't be snap names: `caption`,
   `caption-text`, `pointer`, `window`, `view`, `stage`, `cam`, `frame`, `bg`,
   `band`, `arrow`, `dots`, `select`, `select-label`, `ripple`, `ibeam`,
   `resize`, `intro`, `intro-title`, `intro-kicker`, `outro`, `outro-title`,
   `outro-link`, and in a Short also `heads` and `steps`. Name a screen for
   what it shows instead (`captioned`, `overlay-on`). `steps.mjs` stops on a
   clash, but only after the capture, so it costs a capture again.

   **On a screen you don't know, explore it first: don't guess names or write
   probe scripts.** Write the flow as far as you know it, with a `snap` where
   you are unsure, and run `make.sh --explore <demo folder>` (about 15
   seconds, copies nothing). For each snap it writes
   `explore/explore-<snap>.txt`: every button, link, field, tab and menu item
   that can be seen, grouped by where it sits (a window open on top, the top
   bar, the sidebar, the block toolbar, the editor canvas), each with its exact
   name, its state and a Playwright locator checked to find exactly that one,
   plus the blocks in the canvas as a tree. `explore-<snap>.png` is the screen
   with the same numbers drawn on. Only a line about each screen is printed:
   read or search the .txt files you need. Copy the locators from them. Inside a flow,
   `await explore("label")` does the same at any point. **When a flow fails,
   the capture explores the screen it stopped on by itself**
   (`explore/explore-failed.txt`): read it before changing anything, as it
   usually shows the window that took the click or the real name of the
   button. Things it has caught: a new page's "Choose a pattern" window
   (`openEditor` now turns it off; `patterns: true` keeps it), the Columns
   layout buttons ("Two columns; equal split"), and an empty column's +
   ("Add block"). Choosing a layout selects the first column, so click its +
   straight away. The other columns take the click themselves until selected,
   even with their + on screen: click the column first, then its +.

4. **Write the scene as a list of steps** in `steps.mjs`, beside `flow.mjs`.
   Start from the template's own: `cp steps.example.mjs steps.mjs`.
   `make.sh` turns it into the scene (`kit/steps.mjs` works out every time, the
   pointer path, typing, zooms and captions; nothing is timed by hand):

   ```js
   export const steps = [
     { screen: "empty" },
     { caption: "Give your post a title" },
     { click: "title@0.16,0.55" },                         // a place from snap(); @ aims inside it
     { type: "Notes from a week in Lisbon", into: ".editor-post-title", canvas: true, then: "title" },
     { caption: "Write" },
     { screen: "paragraph-empty" },
     { type: "We landed with no plan beyond good coffee.", into: "p.wp-block-paragraph", canvas: true, on: "paragraph" },
     { zoom: "paragraph", on: "paragraph", scale: 1.4, seconds: 2.5 },  // in, and back out after 2.5 s
     { caption: "Publish" },
     { click: "publish", on: "paragraph", then: "published" },
     { wait: 1.5 },
   ];
   ```

   **Type on the screen from before the typing, and use `then:` for the one
   after it.** A copy that already holds the text gives it away: a title shows
   in the top bar and sidebar, a search shows its results. An empty title
   keeps its "Add title" until the first key.

   A zoom carries on while the next steps play, and comes back out after
   `seconds`; `hold: true` waits for it. A zoom never starts until the one
   before has come back out, so two in a row do not bounce. Leave `hold` off
   when the next step types or clicks inside the zoomed area: with `hold`, that
   step waits until the camera has pulled back out, so the typing is seen
   small.

   After changing only `steps.mjs`, re-render without copying the screens
   again: `make.sh --scene <demo folder>` (about 40 seconds). `VIDEO=demo.mp4`
   names the video; by default it is `<folder>.mp4`.

   `steps.mjs` can also set the cards' words:
   `export const card = { title: "…", kicker: "…", end: "Your turn." };`
   (apostrophes are fine). Write the length as `"WordPress in {seconds}
   seconds"`: it is filled in with the real one, rounded up to the next 5. A
   number written by hand that is more than 5 out stops the run before the
   render. When the person gives a maximum length, add
   `export const limit = 40;` and a longer video stops there too. To see the
   length early, run `kit/steps.mjs` (below) after a capture. A typed step into a form field (a box in a panel
   or picker) can name it by a place, `{ type: "24", at: "radius" }`, instead
   of a selector: ids such as `#inspector-input-control-2` change between
   copies. Text in the writing area (a heading, a paragraph) needs `into:` a
   selector and `canvas: true`.

   Other steps: `{ point: "place", on }` glides without clicking, and a typed
   step takes `seconds` to set its pace and `start: ""` to begin from an empty
   box. Use `start: ""` only when the copy already holds the typed text and
   nothing else on that screen gives it away. A box that held a value (a
   colour's hex, a radius) keeps it until the first key, so leave `start` out.

   With `at:`, the pointer goes to the field before the typing. With `into:`
   it stays where it was, so mark the field in `snap()` and use `at:` for any
   form field: `{ type: "image", at: "search", then: "inserter" }`.

   Every place a step clicks must be given to `snap()` on that screen; the
   tool stops and names any that are missing. `canvas: true` is for text
   inside the writing area. A screen never shows for under 0.6 s. Run
   `node <this skill>/kit/steps.mjs <demo folder>` to write the scene without
   rendering, then `npx hyperframes snapshot --at <seconds>` to look.

   Write the scene by hand in `compositions/editor.html` only for what the
   list cannot say (a button showing busy, a value that follows the typing
   elsewhere on screen). Keep the helpers at the top of the script as they are.

5. **Make it.**

   ```bash
   <this skill>/kit/make.sh <demo folder>
   ```

6. **Audit it.** `make.sh` ends with `kit/audit.mjs`, which reports any
   screen on for under half a second (it reads as flicker), anything that
   changes and changes back, judder, and loudness. Fix every flash. Look at
   each blink: a pointer passing is fine, text or a panel is not. Changes
   while the camera zooms (the picture sliding past) are left out by
   themselves when the scene came from `steps.mjs`, which writes the zoom
   times to `.camera-moves.json`; the audit says how many it left out.

7. **Look before you reply.** `npx hyperframes snapshot --at <seconds>` in the
   demo folder at every moment you changed, and read the frames. A passing
   check does not show how it looks.

## Rules for flows

- **Only real steps.** The flow must actually do the thing in WordPress. If a
  step fails, the product does not work that way, and the demo must not
  pretend it does. A failing flow is information; report it.
- **One snap per visible state.** Typing does not need a snap per letter. Snap
  the screen before the typing and again with the full text in place; the
  scene types letter by letter into the first and then shows the second: the
  template's `empty` and `title` screens are the example. Snap again whenever the interface itself changes: a panel
  opens, a block is inserted, a notice appears.
- **Mark where the pointer goes.** Pass Playwright locators to `snap` for
  every button or field the pointer will visit. The scene reads their
  positions from `states.js`, so nothing is placed by eye.
- **Hide the local address.** The template's `replace` patterns keep
  `127.0.0.1` out of the video on any port, in the screens and their styles.
  Capture warns if the address is still in a copy. Give the site a believable name and author with
  `openEditor(path, { site, user })`.
- **Giving the flow a new name.** `name` in `flow.mjs` is the folder the
  screens are copied to. Change it and three things must change with it: the
  `states.js` path in `index.html`, every `<iframe src>` in the scene, and
  `window.__captured["..."]` in the scene. `make.sh` stops and says so if
  they do not match.
- **Other admin screens.** Plugins, Settings and a plugin's own screens
  (WooCommerce) are copied too, with any text editor or pop-up window inside
  them. `openEditor` is only for the post and site editors: for these, use
  `page.goto(WP + "/wp-admin/...")`. A page scrolled down is copied scrolled.
- **Players from another site** (YouTube and other embeds) are copied as a
  still picture of what was on screen. Capture says so when it happens; say
  so in the report.
- **Hover and focus are copied.** Whatever the mouse is over and the keyboard
  is in when `snap` runs keeps that look in the copy: a hovered button, a
  focused field's ring, the outline on a selected thumbnail. The script's
  mouse stays where it last clicked, so move it first with `away(page)` from
  `kit/helpers.mjs` (not to 0,0: in wp-admin that is the WordPress logo, which
  opens its menu on hover), or
  pass `snap(name, places, { hover: false })` to leave these looks out.
- **`hover: false` also drops focus**, and some WordPress panels are drawn
  only while they have focus (the Site Editor's "Are you ready to save?"). Snap
  those with focus kept: `saveSiteEditor` does.
- **A menu or tooltip that opens on hover** needs its own snap: hover the
  thing with `locator.hover()`, wait for it to show, then snap.
- **wp-admin screens are copied at 1280x720**, so a form's submit button (Add
  Category, Save Changes) is often below the bottom edge. The capture warns
  when a place is outside the window; press Enter in the form's field instead
  of clicking a button the video can't show.
- **Flows must be safe to run twice.** `make.sh` is run again for every
  change, often on the same WordPress. Setup that adds something (a picture,
  a page, a plugin) checks whether it is already there first, as `uploadMedia`
  and `ensurePost` in `kit/helpers.mjs` do. What a run publishes stays: next
  run it shows up in post lists, on the front page and in the Site Editor's
  preview. Start the flow with `removePosts(page, [the titles it makes])`. A flow whose result cannot be
  repeated (a second post with the same title gets a different address, a
  plugin is already installed) either undoes it at the start, or needs a
  fresh WordPress: stop the test WordPress, start it again, and say so in a
  comment at the top of the flow.
- **A plugin the demo needs** (a Gutenberg release, WooCommerce) goes in when
  the test WordPress starts, not on screen unless the person asks for the
  install to be shown:

  ```bash
  echo '{ "login": true, "steps": [ { "step": "installPlugin", "pluginData": { "resource": "wordpress.org/plugins", "slug": "gutenberg" } } ] }' > blueprint.json
  <this skill>/kit/start.sh 9400 --blueprint=blueprint.json
  ```

  A blueprint must say `"login": true` itself: with one, the Playground CLI
  ignores `--login`, and every screen is the login page. That installs and
  activates the current release. Check its version on the
  Plugins screen before capturing, and say it in the report.
- **Another language.** Start the test WordPress in that language and
  WordPress draws its own translated screens:

  ```bash
  echo '{ "login": true, "steps": [ { "step": "setSiteLanguage", "language": "es_ES" } ] }' > blueprint.json
  <this skill>/kit/start.sh 9400 --blueprint=blueprint.json
  ```

  Then translate the words the demo itself adds: what is typed, the captions,
  the opening and closing cards, and any button a flow finds by its name
  (`getByRole("button", { name: "Publish" })` is "Publicar" in Spanish; a
  class or id works in every language). Check `<html lang>` in a copy to
  confirm the language took.
- **Keep it tidy.** Use `page.addStyleTag` to hide things that appear only
  because a script is driving (a block toolbar that lands over the title, a
  loading spinner). Say in a comment what you hid and why. Never hide
  something a real user would see at that step.
- **Pictures the demo needs go in as setup.** A gallery, image or cover demo
  needs media in the library before the first snap. Ask the person for the
  pictures they want shown. If they have none, upload simple stand-ins in the
  flow (drawn or plain coloured, never downloaded from the web) and say in
  your report that the pictures are stand-ins. Setup steps are not snapped.
  **Use wide pictures** (about 16:9) for anything shown in the editor. The
  copies are 1280x720, and a tall or square photo fills the canvas, so its
  caption, an overlay or the next block ends up below the bottom edge. When
  the person's picture is tall, upload a widescreen crop of it (for example
  `ffmpeg -i in.png -vf "crop=iw:iw*9/16" wide.png`) and say so in the report.
- `openEditor` works for the post editor and the site editor
  (`/wp-admin/site-editor.php?canvas=edit`). It dismisses the welcome guides,
  and closes the sidebar panels an earlier run left open (Categories, Tags), so
  each starts closed: show the click that opens it.
  To open a post or page that already exists, pass its edit path:
  `openEditor("/wp-admin/post.php?post=" + id + "&action=edit")`, or
  `openEditor(post.edit)` with what `ensurePost` returned. Leaving an editor
  with unsaved changes is fine: the capture answers "Leave site?" itself.
- **Publishing is one click.** `openEditor` turns off WordPress's "Are you
  ready to publish?" step, so the demo does not press Publish twice. If the
  person wants that step shown, pass `prepublish: true`.
- **Editor preferences.** When the person asks for an editor setting ("fix the
  toolbar to the top", "hide the breadcrumbs", "spotlight mode"), pass it by
  its WordPress name:
  `openEditor(path, { preferences: { fixedToolbar: true } })`. Common names:
  `fixedToolbar`, `focusMode` (spotlight), `distractionFree`,
  `showBlockBreadcrumbs`, `showListViewByDefault`. A name with a slash sets
  another group, e.g. `"core/edit-post/fullscreenMode"`. Preferences stay on
  that WordPress until changed, so set back the ones the next demo should not
  inherit, or start a fresh WordPress.
- **The block toolbar comes and goes with the mouse.** It floats over the
  content and shows or hides depending on where the script's mouse is, so
  between copies it flashes on and off in the video, and right after a block
  is inserted it lands over the title. Call `steadyToolbar(page)` from
  `kit/helpers.mjs` as soon as the first block is inserted, with a comment
  saying so. It hides the whole toolbar, so for a step that clicks a toolbar
  button (Add caption, Align), call `steadyToolbar(page, false)` before that
  step and `steadyToolbar(page)` straight after it, so the toolbar is not left
  over the block in later shots.
- **A field that already holds something** (a 5 in a Radius box): a click does
  not select it, so typing adds to it ("524"). Use `fillField(page, field, text)`.
  In the scene, type into that field as usual: it shows the old value until
  the first key. A copy taken with `hover: false` has no focus ring; to show
  the field as clicked into, call `wear(node, "focus")` on it in the scene.
  `openPanel` scrolls the sidebar: if the video should show that scroll, snap
  before and after it.
- **Helpers for the block editor** (WordPress 7.x), in `kit/helpers.mjs`.
  A new demo has a link to the kit, so a flow imports them as
  `import { away, uploadMedia } from "./.kit/helpers.mjs";`. Each does a real
  step, tested on WordPress 7.2. Use them before writing your own selectors
  (and for anything they don't cover, take the selectors from `make.sh --explore`):
  - `away(page)`: move the mouse where it leaves no hover look.
  - `uploadMedia(page, file, { title, alt })`: put a picture from disk into the
    Media Library, once. Setup, not snapped. If the file has changed since (a
    new crop), it replaces the picture of that title in the library.
  - `pickFromLibrary(page, snap, title, as)`: in the media window, switch to
    the library if it opened on Upload, click the picture and press Select.
    Snaps `<as>-library` and `<as>-picked` (places: `tab`, `thumb`, `select`).
  - `sidebarTab(page, "Styles")`: the block sidebar's tabs are icons, found by
    label ("Settings", "Styles"). Colours, borders and sizes are under Styles.
    Some blocks have no tabs (a Group in 7.2): it then returns null and says so,
    and the panels are there without one.
  - `openPanel(page, "Border", { add: "Radius" })`: a sidebar panel by its
    heading, scrolled into view. `add` turns on a setting the panel hides.
  - `field(panel, "Radius")`: a box in a panel by its label. The Border
    panel's first box is the width, not the radius.
  - `inserterShot(page, snap, name, "image", "Image")`: the inserter opened and
    searched, with the block about to be picked. Returns the item to click.
    Use it so a block is seen being added, not appearing from nowhere. Snaps
    `<name>-open` (nothing searched yet) and `<name>` (the results): in the
    scene, `{ click: "plus", then: "<name>-open" }`, `{ type: "image", at:
    "search", then: "<name>" }`, `{ click: "item", then: ... }`. After clicking
    the item, `closeInserter(page, snap, "added")` snaps the new block with the
    inserter still open (place `close`) and closes it: WordPress leaves the inserter open (it also puts the
    keyboard back in the new block, so typing straight after it works).
  - `pickColor(page, snap, "Background", "Accent 1", as)`: a block colour. In
    7.x the text colour is in the Typography panel and the background in
    Background.
  - `tickCategory(page, snap, "Recipes", as)`: the Post tab, scrolled down to
    Categories (it starts below the bottom edge), opened, and the category
    ticked. Snaps `<as>-before` (place `postTab`), `-tab`, `-panel` (`panel`),
    `-open` (`box`) and `<as>` (`box`, `publish`). `removeCategories(page,
    ["Recipes"])` is the setup that clears an earlier run's.
  - `frontPage(page, snap, url, as, places, y)`: the site as a visitor sees it,
    every picture loaded and the admin toolbar hidden (`{ toolbar: true }` as
    the last argument keeps it).
  - `activateTheme(page, WP, "twentytwentyfive")`: setup. The test WordPress
    may start on another theme ("Ipsum"), and the REST API cannot switch one.
  - `resetStyles(page)`: setup. Puts colours and fonts back as the theme made
    them, so a flow that changes Styles can run twice.
  - `siteEditor(page, WP, { site, user })`: open the Site Editor at its menu
    (Styles, Navigation, Pages). Use it instead of `openEditor`, which waits
    for an editing canvas the menu does not have. Give it the same `site` and
    `user` as `openEditor`, or its preview shows "My WordPress Website".
    `siteIdentity(page, { site, user })` sets them for any other screen.
  - `ensurePost(page, { title, content, type, status, featured })`: setup. A
    post or page the demo needs before it starts, found by title so it is made
    once. `content` is block markup; `featured` a media id from `uploadMedia`.
    Returns `{ id, link, edit }`.
  - `removePosts(page, ["Opening hours"])`: setup. Deletes what earlier runs
    published, for good. `{ type: "pages" }` for pages; `{ all: true, keep:
    [...] }` clears every post but those (and "Hello world!" with them).
  - `openStyles(page, snap, { before: "menu" })`: the Site Editor's Styles. It
    remembers a panel left open last time, and clicking Styles would then close
    it. `before` snaps the menu first with the place `styles`, for the click.
  - `setPaletteColor(page, snap, "Accent 1", "#E5482D", as)`: Colors, Edit
    palette, the colour, its hex. Snaps every screen in order, with the place
    for each click: `<as>-colors`, `-palette`, `-swatches`, `-picker` (the old
    colour still showing: type the hex there with `{ type: "E5482D", at: "hex"
    }`, without `start`) and `-picked` (click `swatch` there to close the picker).
  - `saveSiteEditor(page, snap, as)`: the Site Editor saves in two steps; the
    "Are you ready to save?" panel is drawn only while it has focus, so it is
    snapped with focus kept. Snaps `<as>-before` (place `save`), `-review`
    (`confirm`) and `-saved` (`notice`).
  - **The screen before a click.** A step that clicks needs that place on the
    screen *before* the click. `inserterShot` and `pickColor` take
    `{ before: "name" }` to snap that screen too (with `plus` or `item`).
  - `pickGroupLayout(page, canvas, snap, "Group", as)`: a new Group block asks
    for a layout first (Group, Row, Stack, Grid).
  - `quickInsert(page, snap, appender, "Paragraph", as)`: the + inside an empty
    block opens a small inserter, not a paragraph. The name is matched exactly
    ("Heading" is not "Heading 2"); a block not among its suggestions is
    searched for.
- A flow can return data for the scene (see `examples/guided-prototype/flow.mjs`,
  which returns the theme's real colours). It lands in `states.js` as `data`.

## Rules for scenes

- Each copied screen is an `<iframe class="rs-screen">` pointing at
  `assets/captured/<flow name>/<state>.html`. The scene shows one at a time.
- Change what a copy says with `write()` (typed text with a caret) and
  `label()` (plain text), aimed at the same selectors WordPress uses. Do not
  restyle or rebuild WordPress's markup. `write()` also types into form
  fields: a search box, a price, a settings field
  (`write(find(page("search"), "#plugin-search-input"), text, caretOn)`).
- Typing speed is the two times given to `keyTimes(text, from, to, seed)`:
  the text is typed between `from` and `to`. Slower typing is a later `to`;
  move every later time in `T` by the same amount and lengthen the video to
  match.
- Pointer targets come from `at("<state>", "<place>")`. Pass the same point to
  `press(time, point)` so the click ripple lands on it.
- Zooms: `zoomOn(point, scale, start, end)`. Zoom in for reading and typing
  (1.4 to 1.6), come back out before the pointer crosses the screen.
- How strong the zooms are is one setting, the `zoom` variable. Write the
  scales for `standard` and let the level do the rest:

  | `zoom` | What it looks like |
  | --- | --- |
  | `none` | The camera stays still |
  | `calm` | A slow, gentle lean in, about half as close |
  | `standard` | As written in the scene |
  | `lively` | Closer and quicker |

  Set it on the scene's element in `index.html`, next to
  `data-composition-src`: `data-variable-values='{"zoom":"calm"}'` (add it to
  the list if other variables are already there), then render. Use `calm` when
  the person says slow, subtle or less movement, `none` when motion could
  bother viewers, `lively` for short social clips. Write `zoomOn` calls in the
  order they happen. At `lively`, look at the frames: what is being clicked or
  typed must still be in view.
- **Full screen:** set the `frame` variable to `full` and WordPress fills the
  whole picture, with no brand background, border or zooming. Set it the same
  way: `data-variable-values='{"frame":"full"}'`. The camera stays still
  whatever `zoom` says. The opening and closing cards, pointer, click ripples
  and step captions stay. Use it when the person says full screen, or wants it
  to look like a plain screen recording. Two things to check in the frames:
  - Captions sit over WordPress at the bottom left, not in their own strip.
    Make sure none covers something the step is about; if one does, move
    `.is-full #rs-caption` in the scene.
  - Nothing is enlarged, so small text stays small. For a video that will be
    watched on a phone, suggest a vertical Short, or `window` with zooms.

  `none` with the default `window` is different: the camera is still, but
  WordPress stays in its window on the background.
- **Selected object:** set `frame` to `selected` and WordPress sits on a white
  canvas like an object picked in a design tool: an outline with handles in
  the brand colour, and a tag underneath. Zooms work as usual, and the tag
  steps aside while the camera is in. `frameLabel` is the words on the tag:
  name the screen ("Post editor", "WooCommerce").
  - **Colour dots** are for a demo that switches between looks. Call
    `dots([[colour, time], ...])` in the scene, after `T`. The ring moves to
    each dot at its time, and the call returns where the pointer clicks each
    one. `examples/theme-looks` is a finished demo: one post in four of the
    theme's own styles, each applied in the real editor and copied.
  - Only show looks WordPress really has. Never recolour a copied screen to
    fill a dot. The dots themselves are drawn by the video and are not part of
    WordPress: say so in the report.
  - Keep the camera still (no `zoomOn`) while dots are being clicked, or they
    leave the picture.
  - Change looks with a wipe, as the example does. A fade shows two fonts on
    top of each other.
- Captions: one short line per step in the `captions` list. Say what the
  person is doing, in their words ("Give your post a title"), not the name of
  the control.
- Everything visible must be a function of the time `t` passed to `render`.
  No timers, no random numbers without a seed, no network.
- Changing the length: update `data-duration` on the clip in the scene and on
  both elements in `index.html`.

## When the demo needs more

Read only the one that applies:

- A vertical Short (YouTube Shorts, Reels, TikTok): `references/shorts.md`
- Music, click sounds, a voice-over, or timing to the beat: `references/sound.md`
- The person's own colours, logo or font: `references/branding.md`
- Changing a demo later (new WordPress version, new words, another language): `references/changing.md`
- WordPress Studio (the desktop app): `references/studio.md`
- Dragging, resizing or anything measured while the mouse is held: `references/drag.md`
- A prototype drawn over the real interface: `references/prototypes.md`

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
