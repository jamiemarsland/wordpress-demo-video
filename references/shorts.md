# Vertical Shorts

Part of the wordpress-demo-video skill: read SKILL.md first.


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

