// Resize an image in a post by dragging its handle, then drag the image above the paragraph.
export const name = "resize-drag";

export const copy = {
  site: "Atlas & Ink",
  author: "Maya Ferreira",
  title: "Notes from a week in Lisbon",
  body: "We landed with no plan beyond good coffee and a long walk. By Friday, Lisbon had rearranged our idea of a holiday.",
};

// The local test site's address never appears in the video (any port: this demo was copied from 9411)
export const replace = [
  [/https?:\/\/127\.0\.0\.1:\d+\/(?!wp-)[^"'<\s&]+/g, "https://atlasandink.blog/notes-from-a-week-in-lisbon/"],
  [/https?:\/\/127\.0\.0\.1:\d+/g, "https://atlasandink.blog"],
  [/127\.0\.0\.1:\d+/g, "atlasandink.blog"],
];

export default async function ({ page, snap, drag, openEditor }) {
  /* ── Setup (not snapped): a stand-in picture and a draft post with a paragraph and that picture under it ── */
  let canvas = await openEditor("/wp-admin/post-new.php", { site: copy.site, user: copy.author });
  const postId = await page.evaluate(async ({ title, body }) => {
    // STAND-IN PICTURE: drawn here, not a real photo. Replace with the person's own picture.
    const c = document.createElement("canvas");
    c.width = 1600; c.height = 900;
    const g = c.getContext("2d");
    const sky = g.createLinearGradient(0, 0, 0, 900);
    sky.addColorStop(0, "#f6b26b"); sky.addColorStop(0.6, "#f9d9a8"); sky.addColorStop(1, "#fbeedb");
    g.fillStyle = sky; g.fillRect(0, 0, 1600, 900);
    g.fillStyle = "#fff4d6"; g.beginPath(); g.arc(1150, 330, 110, 0, 7); g.fill();
    const hill = (col, y, a, f, p) => {
      g.fillStyle = col; g.beginPath(); g.moveTo(0, 900);
      for (let x = 0; x <= 1600; x += 10) g.lineTo(x, y + Math.sin(x * f + p) * a + Math.sin(x * f * 2.3 + p) * a * 0.3);
      g.lineTo(1600, 900); g.fill();
    };
    hill("#d98a5f", 520, 50, 0.004, 1); hill("#b5603f", 620, 60, 0.005, 3); hill("#7a3b2e", 740, 45, 0.007, 5);
    const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.9));
    const fd = new FormData();
    fd.append("file", blob, "lisbon-sunset.jpg");
    fd.append("alt_text", "Hills at sunset");
    const m = await wp.apiFetch({ path: "/wp/v2/media", method: "POST", body: fd });
    const url = (m.media_details.sizes.large || m.media_details.sizes.full).source_url;
    const content =
      `<!-- wp:paragraph -->\n<p>${body}</p>\n<!-- /wp:paragraph -->\n\n` +
      `<!-- wp:image {"id":${m.id},"sizeSlug":"large","linkDestination":"none"} -->\n<figure class="wp-block-image size-large"><img src="${url}" alt="Hills at sunset" class="wp-image-${m.id}"/></figure>\n<!-- /wp:image -->`;
    const p = await wp.apiFetch({ path: "/wp/v2/posts", method: "POST", data: { title, content, status: "draft" } });
    return p.id;
  }, copy);

  canvas = await openEditor(`/wp-admin/post.php?post=${postId}&action=edit`);
  const frame = page.locator('iframe[name="editor-canvas"]');
  const image = canvas.locator(".wp-block-image img");
  const figure = canvas.locator("figure.wp-block-image");
  const paragraph = canvas.locator("p.wp-block-paragraph");
  const handle = canvas.locator(".components-resizable-box__handle-right");
  await image.waitFor();
  // What the editor itself says, read while the mouse is held
  const size = () =>
    page.evaluate(() => {
      const fig = document.querySelector('iframe[name="editor-canvas"]').contentDocument.querySelector("figure.wp-block-image");
      const box = fig.querySelector(".components-resizable-box__container");
      const img = fig.querySelector("img").getBoundingClientRect();
      return { w: box ? parseFloat(box.style.width) : Math.round(img.width), h: box ? parseFloat(box.style.height) : Math.round(img.height) };
    });
  const dropLine = () =>
    page.evaluate(() => {
      const fig = document.querySelector('iframe[name="editor-canvas"]').contentDocument.querySelector("figure.wp-block-image");
      const line = document.querySelector(".block-editor-block-list__insertion-point-indicator");
      const r = line && line.getBoundingClientRect();
      return {
        dragging: fig.classList.contains("is-dragging"),
        line: line ? Math.round(r.y + r.height / 2) : null,
        easing: !!line && line.style.opacity !== "1" && line.style.opacity !== "",
      };
    });
  const blocks = () => page.evaluate(() => wp.data.select("core/block-editor").getBlocks().map((b) => ({ name: b.name, width: b.attributes.width || null })));

  await snap("start", { image, paragraph });

  /* ── 1. Click the picture: its toolbar and resize handles appear ── */
  await image.click();
  await page.waitForTimeout(500);
  await snap("selected", { image, handle, paragraph });

  /* ── 2. Resize: press the right-hand handle and drag it 260px left, with the real mouse ── */
  // One copy is taken half way, with the button held: the scene resizes that copy to the sizes measured here
  const resize = await drag(handle, { dx: -260 }, { steps: 26, wait: 40, read: size, snapWhen: (r, i) => i >= 13, as: "resizing", marks: { image, handle } });
  if (!(await blocks()).find((b) => b.name === "core/image").width) throw new Error("Dragging the handle did not resize the image");
  await snap("resized", { image, handle, paragraph });

  /* ── 3. Drag the picture itself up, above the paragraph, with the real mouse ── */
  const pic = await image.boundingBox();
  const text = await paragraph.boundingBox();
  const drop = { x: pic.x + pic.width / 2 + 14, y: text.y + 4 };
  // A copy each time the screen changes: when the picture is picked up, and each time the blue drop line moves
  const move = await drag(image, drop, {
    steps: 24,
    wait: 90,
    read: dropLine,
    settled: (r) => !r.easing, // the drop line eases in: wait until it has stopped before reading or copying it
    snapWhen: (r) => (r.dragging ? "line at " + r.line : null),
  });
  if (!move.snaps.length) throw new Error("The picture did not start dragging");
  if ((await blocks())[0].name !== "core/image") throw new Error("Dropping did not move the image above the paragraph");
  // The mouse is still over the picture. Nudge it so the editor notices, as it would for a person's hand
  await page.mouse.move(drop.x + 1, drop.y + 1);
  await page.mouse.move(drop.x + 2, drop.y + 12, { steps: 4 });
  await page.waitForTimeout(300);
  await snap("moved", { image, paragraph });

  /* ── 4. Click the empty margin so the toolbar gets out of the way and the result can be seen ── */
  const fr = await frame.boundingBox();
  const away = { x: fr.x + 70, y: fr.y + 150 };
  await page.mouse.move(away.x, away.y);
  await page.mouse.click(away.x, away.y);
  await page.waitForTimeout(600);
  const end = await page.evaluate(() => ({
    selected: wp.data.select("core/block-editor").getSelectedBlockClientIds().length,
    blocks: wp.data.select("core/block-editor").getBlocks().map((b) => b.name),
  }));
  if (end.selected || end.blocks.join() !== "core/image,core/paragraph") throw new Error("Clicking away did not just deselect: " + JSON.stringify(end));
  await snap("done", { image, paragraph });

  // The scene replays both drags from these measurements
  return { resize, move, away };
}
