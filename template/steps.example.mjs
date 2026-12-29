// The template's demo as a list of steps. To write a demo this way (the usual way), copy this file to steps.mjs:
// make.sh then writes the scene from it (kit/steps.mjs). Without a steps.mjs, the hand-written scene is used.
// Every place a step clicks must be given to snap() on that screen in flow.mjs.
export const card = { title: "Write and publish a post", kicker: "WordPress in {seconds} seconds", end: "Your turn." };
export const steps = [
  { screen: "empty" },
  { caption: "Give your post a title" },
  { click: "title@0.16,0.55" },
  // Typed on the empty screen, then the one with the title: its top bar shows the title only once it is written
  { type: "Notes from a week in Lisbon", into: ".editor-post-title", canvas: true, then: "title" },
  { caption: "Write" },
  { screen: "paragraph-empty" },
  { type: "We landed with no plan beyond good coffee and a long walk.", into: "p.wp-block-paragraph", canvas: true, on: "paragraph" },
  { zoom: "paragraph", on: "paragraph", scale: 1.35, seconds: 2.5, hold: true },
  { caption: "Publish" },
  { click: "publish", on: "paragraph", then: "published" },
  { caption: "Your post is live" },
  { zoom: "notice", on: "published", scale: 1.35, seconds: 2, hold: true },
];
