# Dragging and resizing

Part of the wordpress-demo-video skill: read SKILL.md first.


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

