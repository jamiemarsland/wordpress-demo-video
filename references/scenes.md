# The scene: camera, framing, and writing one by hand

Most demos need none of this: `steps.mjs` writes the scene. Read it to change
how strong the zooms are, to fill the whole picture (full screen), to show
WordPress as a selected object, or to write part of a scene by hand.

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
