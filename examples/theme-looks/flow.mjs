// One post in several of the theme's own ready-made styles (Appearance > Editor > Styles in WordPress).
// Each look is applied in the real editor and copied; the colour dots that switch between them are drawn by the video.
export const name = "theme-looks";
export const looks = ["Sunrise", "Blue Hour", "After Hours"];

export const copy = {
  site: "Atlas & Ink",
  author: "Maya Ferreira",
  title: "Notes from a week in Lisbon",
  body: "We landed with no plan beyond good coffee and a long walk. By Friday, Lisbon had rearranged our idea of a holiday.",
};

// The local test site's address never appears in the video
export const replace = [
  [/https?:\/\/127\.0\.0\.1:\d+\/(?!wp-)[^"'<\s&]+/g, "https://atlasandink.blog/notes-from-a-week-in-lisbon/"],
  [/https?:\/\/127\.0\.0\.1:\d+/g, "https://atlasandink.blog"],
  [/127\.0\.0\.1:\d+/g, "atlasandink.blog"],
];

export default async function ({ page, snap, openEditor }) {
  /* ── Setup (not snapped): a stand-in picture and a draft post with that picture and a paragraph ── */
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
      `<!-- wp:image {"id":${m.id},"sizeSlug":"large","linkDestination":"none"} -->\n<figure class="wp-block-image size-large"><img src="${url}" alt="Hills at sunset" class="wp-image-${m.id}"/></figure>\n<!-- /wp:image -->\n\n` +
      `<!-- wp:paragraph -->\n<p>${body}</p>\n<!-- /wp:paragraph -->`;
    const p = await wp.apiFetch({ path: "/wp/v2/posts", method: "POST", data: { title, content, status: "draft" } });
    return p.id;
  }, copy);
  canvas = await openEditor(`/wp-admin/post.php?post=${postId}&action=edit`);
  await canvas.locator(".wp-block-image img").waitFor();
  await page.waitForTimeout(800);

  const colours = () => canvas.locator("body").evaluate((b) => ({ background: getComputedStyle(b).backgroundColor, text: getComputedStyle(b).color }));
  const out = [{ title: "Default", state: "default", ...(await colours()) }];
  await snap("default");

  // The theme's own styles, applied as the Styles panel does. They are not saved, so the test site stays as it was.
  const found = await page.evaluate(async (wanted) => {
    const theme = await wp.data.resolveSelect("core").getCurrentTheme();
    const all = await wp.apiFetch({ path: "/wp/v2/global-styles/themes/" + theme.stylesheet + "/variations" });
    return wanted.map((t) => all.find((v) => v.title === t) || { missing: t });
  }, looks);
  for (const look of found) {
    if (look.missing) throw new Error(`This theme has no style called "${look.missing}"`);
    await page.evaluate((v) => {
      const id = wp.data.select("core").__experimentalGetCurrentGlobalStylesId();
      wp.data.dispatch("core").editEntityRecord("root", "globalStyles", id, { styles: v.styles || {}, settings: v.settings || {} });
    }, look);
    await page.waitForTimeout(1500);
    const now = await colours();
    if (now.background === out[out.length - 1].background) throw new Error(`"${look.title}" did not change the post's background`);
    const state = look.title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    await snap(state);
    out.push({ title: look.title, state, ...now });
  }
  return { looks: out };
}
