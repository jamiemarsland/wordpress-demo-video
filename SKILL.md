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

Read the `hyperframes` skill before editing a scene. It holds the rules the
renderer enforces. This skill only adds what is specific to WordPress demos.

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
   npx @wp-playground/cli@latest server --port=9400 --login
   ```

   It is a throwaway WordPress on this machine. When the demo is done, stop
   it: only the one you started, by its task or process id. To copy from another site
   instead, set `WP_URL`; that site must already be signed in for the browser
   the kit starts, so a local or test site only.

2. **Start from the working example.**

   ```bash
   <this skill>/kit/new.sh <new demo folder>
   ```

   For a vertical Short, use `new.sh --short <new demo folder>` and read
   "Vertical Shorts" below.

   The new folder is the "write and publish a post" demo, complete. Run
   `kit/make.sh` on it once, unchanged, to prove the setup works before
   changing anything.

3. **Write the flow** in `flow.mjs`. Do the task exactly as a person would, with
   real clicks and real typing, and call `snap("name", { places })` at each
   moment the video needs a screen. Rules for flows are below.

4. **Write the scene** in `compositions/editor.html`. Keep the helpers at the
   top of the script as they are and change the story: the list of screens, the
   times in `T`, what is typed where, the pointer path, the zooms, the captions.

5. **Make it.**

   ```bash
   <this skill>/kit/make.sh <demo folder>
   ```

6. **Look before you reply.** `npx hyperframes snapshot --at <seconds>` in the
   demo folder at every moment you changed, and read the frames. A passing
   check does not show how it looks.

## Rules for flows

- **Only real steps.** The flow must actually do the thing in WordPress. If a
  step fails, the product does not work that way, and the demo must not
  pretend it does. A failing flow is information; report it.
- **One snap per visible state.** Typing does not need a snap per letter. Snap
  the screen once with the text in place; the scene types it letter by letter
  into that copy. That screen needs its own snap, taken with the full text
  typed: the template's `title` screen is the example. Snap again whenever the interface itself changes: a panel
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
  mouse stays where it last clicked, so move it first
  (`page.mouse.move(0, 0)`) if the video's pointer will be somewhere else, or
  pass `snap(name, places, { hover: false })` to leave these looks out.
- **A menu or tooltip that opens on hover** needs its own snap: hover the
  thing with `locator.hover()`, wait for it to show, then snap.
- **Flows must be safe to run twice.** `make.sh` is run again for every
  change, often on the same WordPress. Setup that adds something (a picture,
  a page, a plugin) checks whether it is already there first, as
  `stockLibrary` does in the image examples. A flow whose result cannot be
  repeated (a second post with the same title gets a different address, a
  plugin is already installed) either undoes it at the start, or needs a
  fresh WordPress: stop the test WordPress, start it again, and say so in a
  comment at the top of the flow.
- **Another language.** Start the test WordPress in that language and
  WordPress draws its own translated screens:

  ```bash
  echo '{ "steps": [ { "step": "setSiteLanguage", "language": "es_ES" } ] }' > blueprint.json
  npx @wp-playground/cli@latest server --port=9400 --login --blueprint=blueprint.json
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
- `openEditor` works for the post editor and the site editor
  (`/wp-admin/site-editor.php?canvas=edit`). It dismisses the welcome guides.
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

## Vertical Shorts

For YouTube Shorts, Reels and TikTok: 1080x1920, one big line of text per step
with WordPress underneath. Start one with:

```bash
<this skill>/kit/new.sh --short <new demo folder>
```

The new folder is a complete Short: a post written, given a photo and
published, 18 seconds. The flow is `flow.mjs` as usual and the scene is
`compositions/short.html`.

**Never shrink or crop a widescreen demo.** The flow exports
`viewport = { width: 432, height: 520 }`, so WordPress is opened in a narrow
window and rearranges itself to fit, as it does on a phone. The scene draws
that at twice the size. A Short therefore needs its own copy of the screens,
even when a widescreen demo of the same task exists. If you change the size in
the flow, change `#rs-stage`, `.rs-screen`, `#rs-window`, `W` and `H` in the
scene to match.

**Tell it differently from a widescreen demo:**

- Open on the finished result with the `hook` line over it. The first frame is
  often the thumbnail, so never start on a logo or an empty screen.
- Three or four steps, 15 to 25 seconds in all. Leave out everything else.
- One line per step in `heads`, two to four words: what the person is doing.
  Up to about 30 letters fits, on two lines. `bars` has one entry per step.
- End on the same screen it opened on, so it loops without a jump.
- Add clicks and typing as under Sound, and suggest music: a silent Short
  feels unfinished. With music, put the changes of step on the beat as well as
  the clicks. The names are the template's own, from `T`:

  ```bash
  node <this skill>/kit/beats.mjs <demo> --moments start,clickTitle,enter,line,clickImage,clickLibrary,clickPhoto,clickSelect,toPublish,clickPublish,published,clickView,live,outro
  ```

**What is different in a narrow window:**

- WordPress always asks "Are you ready to publish?" there, even with that
  preference turned off. The template makes the window wide for the click on
  Publish and narrow again after it, so one click publishes, as in the other
  demos. Keep it that way unless the person asks to see that step.
- Buttons move, hide or lose their words, and the Settings panel covers the
  whole post. Look at each copy before writing the scene.
- The list of blocks changes with every letter typed after `/`, so the
  template copies it once per key.
- If a step needs two things side by side (dragging from a panel to the page,
  comparing two columns), it will not make a good Short. Say so, and suggest a
  simpler task.

**Keep clear of the app's own buttons.** Everything that matters in the
template is between 210 and 1555 pixels from the top and left of 975. YouTube
publishes no figures for ordinary Shorts. Measured on youtube.com on a
computer: its play controls cover the top 170 pixels, and the channel name and
title start at about 1715. The phone app has not been measured, and puts its
like and share buttons over the right-hand side. For adverts Google asks for more: 288 pixels clear at the top, 672 at
the bottom, 192 on the right and 48 on the left. The template does not meet
that, so for an advert move and shrink the window. Ask the person to look at
it once in the app, as an unlisted or private upload, before they publish.

**Branding a Short:** `brandColor`, `brandDeep`, `hook`, `doneLine`,
`endLine`, `postTitle` and `postBody` are variables. The step lines are in
`heads`. There is no logo or opening card. `zoom` and `frame` do nothing here.

**In the report**, also say that the screens are WordPress in a narrow window,
that Publish was pressed at normal width, that the bar signed-in people see
was hidden on the finished page, and that the picture is a drawn stand-in if
it was not replaced.

## Branding

Branding is a set of variables on the scene, so one demo can be re-rendered
for another brand or language without touching the story:

| Variable | What it sets |
| --- | --- |
| `brandColor`, `brandDeep` | The background gradient and the click ripple |
| `videoTitle`, `videoKicker` | The opening card |
| `endTitle`, `endLink` | The closing card. `endLink` is empty to start with, and the card then shows no link |
| `assets/brand/logo.svg` | The logo on both cards |
| `zoom` | How much the camera moves: `none`, `calm`, `standard` or `lively` (see Rules for scenes) |
| `frame` | `window` on the brand background, `full` for full screen with a still camera, or `selected` for a picked object on white |
| `frameLabel` | The tag under the window when `frame` is `selected` |

Use the person's real logo file. Do not draw a logo from memory.

Ask what link the video should end on, and set `endLink` to it. If they do not
want one, leave it empty. Never choose a link for them.

## Changing a demo later

- **Different words** (title, body, captions, brand): edit the variables or
  the scene, then render by hand. No need to copy the screens again:

  ```bash
  npx hyperframes render --workers 1 --quality looks --output <demo>.mp4
  node <this skill>/kit/judder.mjs <demo>.mp4
  ```

  Always use `--workers 1`. With several workers taking turns, one can draw an
  element slightly differently from the rest, and text that should be still
  shivers, usually just after something grows or the camera zooms. `judder.mjs`
  finds it: it is too small to see in single frames or in a whole-picture
  comparison. `make.sh` does both for you.
- **Different steps**: edit the flow and the scene, then `kit/make.sh`.
- **New WordPress version**: `kit/make.sh` again. It prints, screen by screen,
  `unchanged`, `nearly the same` or `CHANGED` against the last copy, with how
  much of the screen differs and where. Look at every changed screen
  before sending the new video on; if the flow fails, a button moved or was
  renamed, and the tutorial's steps need updating, not just its pictures.

## Sound (optional)

Demos are silent unless the person asks for sound. Offer it once, in one line, when you deliver the first video: clicks and typing, music, a voice-over, or any mix. Add it after the picture is approved, because sound follows the timings in the scene.

```bash
# Music from a library (Artlist or any other): bring in the file they downloaded. Needs no key.
node $SKILL/kit/sound.mjs place <demo> --music ~/Downloads/track.wav

# Or make music with ElevenLabs: needs the person's own ELEVENLABS_API_KEY, and each call spends their credits. Say so before the first call.
node $SKILL/kit/sound.mjs music <demo> --seconds <video length> --style "soft felt piano, light marimba plucks, warm and friendly"

# Clicks, typing and the music bed: times are seconds in the finished video (the scene's T values plus INTRO)
node $SKILL/kit/sound.mjs place <demo> --clicks 3.15,10.85,12.45 --typing 3.45-5.35,6.1-9.6 --music
```

- **Clicks and typing need no key.** The sounds ship in `kit/sounds/`. One click per `press(...)` in the scene, at the same time. One typing stretch per run of typing, at most 8 s each.
- **`place` rewrites its own block** in `index.html` (between `sound:start` and `sound:end`), so run it again whenever timings change. With no options it removes all sound.
- **Ask which service they use** for music and voices before suggesting one. Many companies already have a licence, with Artlist for example. If a connector for that service is available in the session, you can find or make the audio through it; say first if that spends credits or uses a download.
- **A track from anywhere:** `place --music <file>` takes mp3, wav, m4a and similar, and brings it to the level the kit expects. After that, plain `--music` keeps using it. A track longer than the video fades out over the last 2 s. The person needs the right to use the track where the video will be shown.
- **No track and no ElevenLabs key:** add clicks and typing only, and say that music needs one or the other. Do not write music in code.
- **Levels:** music at 0.5, clicks 0.8, typing 0.5, which lands near −18 LUFS with no voice. With a voice-over the music drops to 0.2. Change the music with `--music-volume`; a level you set is kept the next time you run `place`.
- After rendering, run `npx hyperframes audio <video> --json` and report the loudness. You measured it; you did not hear it. Say so, and ask the person to listen.

### Voice-over

A spoken voice-over is one recording per sentence, each starting at a time you choose. The recordings can come from any service (Artlist, another AI voice, a person with a microphone), or the kit can make them with ElevenLabs. Show the person the script before anything is recorded.

1. **Write the script** in `<demo>/voice.txt`, one sentence per line: the second it starts, a colon, the words.

   ```
   0.4: Here is how to write and publish a post in WordPress.
   3.2: Start with a title.
   6.0: Then write your first paragraph.
   ```

   Start each line when its step starts on screen (the caption times in the scene, plus `INTRO`). Write for the ear: short sentences, what the person is doing and why, never the name of a control read aloud. About two and a half words fit in a second. Leave the closing card a line of its own or silence.
2. **Record it**, in one of two ways.

   **Anywhere else:** one audio file per line of `voice.txt`, named in order (`1.wav`, `2.wav`, ...), in one folder. Use the same voice and settings for every line. Then:

   ```bash
   node $SKILL/kit/sound.mjs voice <demo> --from <folder>
   ```

   It needs no key. It cuts the silence at both ends, brings every line to the same level and prints which file goes with which line. Check that list: it matches by file name order and cannot hear what is said. Run it again after replacing a file or changing a time.

   **With ElevenLabs:** needs the person's own `ELEVENLABS_API_KEY` and spends their credits by the character, so say so first.

   ```bash
   node $SKILL/kit/sound.mjs voice <demo>                # the default voice
   node $SKILL/kit/sound.mjs voices                      # the person's voices and their ids (spends nothing)
   node $SKILL/kit/sound.mjs voice <demo> --voice <id> --speed 1.05
   ```

   Both print when each line starts and ends, and flag any that runs into the next line or past the end. Fix `voice.txt` and run it again. With ElevenLabs only lines whose words changed are recorded again; with your own files, replace the recordings that changed.
3. **Place it** with everything else, then render: `node $SKILL/kit/sound.mjs place <demo> --voice --music --clicks ... --typing ...`.

- **If the words do not fit the picture**, change the words first. If a step truly needs longer, lengthen that step in the scene (`T`) and move the later lines; do not speed the voice past 1.1.
- **Captions stay.** Many people watch without sound, so the step captions remain with a voice-over unless the person asks to drop them.
- **Another language:** write `voice.txt` in that language. The default ElevenLabs model speaks it; pick a voice that suits it with `voices`.
- **Typing sound under a voice** is distracting: leave `--typing` out, keep the clicks.
- With ElevenLabs, changing the voice or speed records every line again.

### Timing to the beat

When a demo has music and no voice-over, the big moments can land on its beats. Offer it when the person adds music or asks for it to be "cut to the beat"; do not do it unasked.

```bash
node $SKILL/kit/beats.mjs <demo> --dry     # what would move, and by how much
node $SKILL/kit/beats.mjs <demo>           # move it, then render
node $SKILL/kit/beats.mjs <demo> --undo    # the original times back
```

It finds the beats in `assets/sound/music.mp3` and rewrites `INTRO` and `T` in the scene: the end of the opening card, every click, press and drop, the result appearing and the closing card go to the nearest beat. Typing, pointer moves, captions and zooms keep their place between them, and the video's length does not change. Clicks and typing sounds already in the demo are moved too.

- **Any track works** if it has a clear pulse. After changing the music, run it again: it starts from the times the demo had before.
- **Nothing moves more than 0.4 s** (`--max`). A moment with no beat that close is left alone and listed. This often happens to the closing card, because the music's last beat comes before it. Tell the person.
- **Choose the moments** with `--moments clickTitle,published`, using names from `T`.
- **`T` must hold plain numbers**, one entry per line, as in the template. New moments are picked up by name: `click…`, `press…`, `…Down`, `drop`, `published`, `ready`, `live`, `outro`.
- **With a voice-over it refuses**, because the picture should follow the words. `--with-voice` overrides that; check every spoken line still fits afterwards.
- Look at the frames around each moved moment. You measured the beats; you did not hear them. Say so.

## Desktop apps: WordPress Studio

Studio is built on web technology, so its window can be copied the same way.
`examples/studio-add-site` is a finished demo of adding a site.

1. Start a separate, empty copy of Studio in the background:

   ```bash
   <this skill>/kit/studio-start.sh
   ```

   It uses Studio's own test mode: the copy keeps its sites and settings in a
   temporary folder and never reads or changes the person's real Studio, which
   can stay open. Never attach to, restart or add sites to the person's own
   Studio for a demo.
2. In the flow, export `app = { connect: "http://127.0.0.1:9333", match: "renderer-ui" }`
   and drive the window with the `page` you are given. There is no `openEditor`.
3. `kit/make.sh <demo folder>` as usual. Stop the copy afterwards (only that
   one: its command line contains the data folder).

What is different from a WordPress flow:

- Every run must start from a fresh copy, because a flow such as "add a site"
  cannot be repeated on a Studio that already has the site. Stop the copy and
  run `studio-start.sh` again before each `make.sh`.
- A first run shows a sign-in offer and a short tour. The example flow skips
  both without signing in. Do not sign in to an account in a demo copy.
- The live site preview inside Studio is a separate view with no markup in the
  window. The kit fills it with a picture of what it showed. It cannot be
  typed into or changed in the scene.
- The greyed example in the site name field is different on every run, so the
  "changed since last copy" report will always flag that screen.
- Check the folder shown in the form: add a `replace` rule so the temporary
  folder reads as a normal one.

## Dragging and resizing

Both work, and the video replays them from what the real editor did.
`examples/drag-and-resize` is a finished demo: an image resized by its handle,
then dragged above a paragraph. Copy its `flow.mjs` and scene into a new demo
and run `make.sh` to see it.

**In the flow**, `drag(from, to, options)` presses, moves and lets go with the
real mouse. `from` and `to` are places on the page (a locator, a point, or for
`to` a distance such as `{ dx: -260 }`).

- `read` measures the live page at every step: the image's width, where the
  drop line is.
- `snapWhen` takes a copy with the button still held, each time the value it
  returns changes. Return something that only changes when the screen really
  changes. The copies are called `<as>-0`, `<as>-1`, and so on, and each needs
  its own `<iframe>` in the scene.
- `settled` waits for something WordPress eases in before it is read or copied.
- Return what `drag()` gives back from the flow, so the scene gets it as data.

**In the scene**, the template has the matching helpers:

- `hold(down, up, place)` presses and keeps the pointer down. Move it with
  `glide()` in between.
- `dragStep(d)` says how far along the recorded drag the pointer is,
  `measured(d, "w", step)` gives a recorded number at that point, and
  `dragScreen(d, step)` says which mid-drag copy to show.
- `pointerAt()` is where the pointer is, in the live screen's own pixels, and
  `S(point)` turns a point the flow measured into a place for the pointer.
- Set the size or position on the copied element itself each frame, in
  `render`. In WordPress 7.2 a dragged block is the real element moved by
  inline `left` and `top`, so the copy already contains it.
- `cursor("resize")` shows the left-right resize cursor.

A copy keeps the hover and focus looks of the moment it was taken, but the
video's pointer moves on while the copy stays the same. To give a look to
something else, or take it off, use `wear(node, "hover")`,
`wear(node, "focus")` and `wear(node, "hover", false)`: the line on a resize
handle as the pointer reaches it, the outline on a block once it is clicked.
A look the copy itself carries is an attribute, removed with
`node.removeAttribute("data-look-hover")`.

Things to know:

- The sizes and positions between the measured steps are filled in. Say so in
  the report.
- Picking up and dropping are cuts. WordPress's short settle animations are
  not shown.
- Clicking the empty space under the last block adds a paragraph. Click the
  left margin to deselect.
- "Changes since the last copy" can call a mid-drag copy "nearly the same"
  when nothing has changed, because the editor does not redraw at the same
  instant every run.

## Prototypes

To show an idea that does not exist yet, copy the real screens it would live
on and draw only the new part over them, as `examples/guided-prototype` does
for a guided first run of the site editor. Where the idea changes the site
itself (a different look, a new block), have the flow make that change in the
real WordPress and copy the result, so the "after" is real too. Always put a
visible "concept" label in a prototype video.

## What this is not for

- Proof. For a claim such as "this takes three clicks", or a support case
  that must match one user's screen, record the real product.
- Things with no fixed result: AI output, live data, third-party services.

## Where this skill and `hyperframes` differ

Follow this skill where the two disagree. A demo here renders straight away
without a Studio preview stop, because a re-render takes a minute or two. It is silent
unless the person asks for sound (see Sound above), so offer sound rather than
adding it unasked.

## Report honestly

After `make.sh`, tell the person: the video's length, the "copy against the
live screen" numbers if any is above 0.5 (`make.sh` lists those: open the two
pictures it names and find the cause first), which screens changed since the last
copy, anything the flow hid, and anything in the video that is simulated
beyond typing, pointer and busy states.
