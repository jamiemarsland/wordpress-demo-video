// A vertical Short: write a post, add a photo, publish it, and see it as a visitor does.
// WordPress is opened in a narrow window, where it rearranges itself to fit. Nothing is cropped.
export const name = "publish-short";
// The scene's window is this size, drawn twice as big. Change one and change the other.
export const viewport = { width: 432, height: 520 };

export const copy = {
  site: "Atlas & Ink",
  author: "Maya Ferreira",
  title: "A week in Lisbon",
  body: "We landed with no plan beyond good coffee and a long walk.",
};

export const replace = [
  [/https?:\/\/127\.0\.0\.1:\d+\/(?:\?(?:p|page_id)=\d+(?:&amp;[\w=;&-]*)?|\d{4}\/\d\d\/\d\d\/[\w-]+\/?)/g, "https://atlasandink.blog/a-week-in-lisbon/"],
  [/https?:\/\/127\.0\.0\.1:\d+/g, "https://atlasandink.blog"],
  [/https?%3A%2F%2F127\.0\.0\.1%3A\d+/gi, "https%3A%2F%2Fatlasandink.blog"], // the same address inside a link (log out)
  [/127\.0\.0\.1:\d+/g, "atlasandink.blog"],
];

const PHOTO = "lisbon-sunset";
// Setup, not part of the demo: put the photo in the media library, once.
async function stockLibrary(page) {
  const have = await page.evaluate(() => wp.apiFetch({ path: "/wp/v2/media?per_page=50" }).then((m) => m.map((x) => x.source_url)));
  if (have.some((u) => u.includes(PHOTO))) return;
  await page.evaluate(async (file) => {
    // STAND-IN PICTURE: drawn here, not a real photo. Replace with the person's own picture.
    const c = document.createElement("canvas");
    c.width = 1600; c.height = 900;
    const g = c.getContext("2d");
    const sky = g.createLinearGradient(0, 0, 0, 900);
    sky.addColorStop(0, "#f6b26b"); sky.addColorStop(0.6, "#f9d9a8"); sky.addColorStop(1, "#fbeedb");
    g.fillStyle = sky; g.fillRect(0, 0, 1600, 900);
    // The sun sits near the middle, because the media window shows the picture as a square cut from its centre
    g.fillStyle = "#fff4d6"; g.beginPath(); g.arc(960, 330, 110, 0, 7); g.fill();
    const hill = (col, y, a, f, p) => {
      g.fillStyle = col; g.beginPath(); g.moveTo(0, 900);
      for (let x = 0; x <= 1600; x += 10) g.lineTo(x, y + Math.sin(x * f + p) * a + Math.sin(x * f * 2.3 + p) * a * 0.3);
      g.lineTo(1600, 900); g.fill();
    };
    hill("#d98a5f", 520, 50, 0.004, 1); hill("#b5603f", 620, 60, 0.005, 3); hill("#7a3b2e", 740, 45, 0.007, 5);
    const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.9));
    const fd = new FormData();
    fd.append("file", blob, file);
    fd.append("alt_text", "Hills at sunset");
    await wp.apiFetch({ path: "/wp/v2/media", method: "POST", body: fd });
  }, PHOTO + ".jpg");
}

export default async function ({ page, snap, openEditor }) {
  const canvas = await openEditor("/wp-admin/post-new.php", { site: copy.site, user: copy.author });
  await stockLibrary(page);
  const title = canvas.locator(".editor-post-title");
  const publish = page.locator(".editor-header__settings .editor-post-publish-button__button");
  const para = canvas.locator("p.wp-block-paragraph");
  await snap("empty", { title, publish });

  await title.click();
  await page.keyboard.type(copy.title, { delay: 15 });
  await snap("title");
  await page.keyboard.press("Enter");
  await snap("paragraph-empty");
  await page.keyboard.type(copy.body, { delay: 8 });
  await snap("paragraph", { paragraph: para });

  await page.keyboard.press("Enter");
  await snap("line", { line: para.last() });
  // One copy per key, because the list of blocks changes with each one
  const option = page.getByRole("option", { name: "Image", exact: true });
  for (const [i, key] of [..."/image"].entries()) {
    await page.keyboard.type(key);
    await page.waitForTimeout(500);
    await snap("slash-" + i, i === 5 ? { option } : {});
  }

  await option.click();
  const library = canvas.getByRole("button", { name: /Media Library/i });
  await library.waitFor();
  await snap("placeholder", { library });

  await library.click();
  const photo = page.locator(`.media-modal .attachment:has(img[src*="${PHOTO}"])`);
  await photo.waitFor({ timeout: 30000 });
  // On a narrow screen WordPress cuts off the top of a chosen picture's frame and tick, so the list gets a little room
  await page.addStyleTag({ content: ".media-modal .attachments-wrapper .attachments{padding-top:16px!important}" });
  await page.waitForTimeout(1200);
  await snap("library", { photo });
  await photo.click();
  const select = page.locator(".media-modal .media-button-select");
  await page.waitForTimeout(500);
  await snap("picked", { select });

  await select.click();
  await canvas.locator(".wp-block-image img").waitFor({ timeout: 30000 });
  await page.waitForTimeout(1500);
  await snap("image", { image: canvas.locator(".wp-block-image"), publish });

  // One click publishes, as in the other demos: the kit turns off "Are you ready to publish?". WordPress ignores that
  // setting in a narrow window and always asks, so the window is made wide for this click and narrow again after it.
  await page.setViewportSize({ width: 1000, height: viewport.height });
  await page.waitForTimeout(500);
  await publish.click();
  const notice = page.locator(".components-snackbar").first();
  await notice.waitFor({ timeout: 30000 });
  await page.mouse.move(216, 300);
  await page.setViewportSize(viewport);
  await page.waitForTimeout(900);
  await snap("published", { notice, view: notice.locator("a") });

  // What a visitor sees: the same page, without the bar WordPress shows to people who are signed in
  const link = await page.evaluate(() => wp.data.select("core/editor").getPermalink());
  await page.goto(link, { waitUntil: "networkidle" });
  await page.addStyleTag({ content: "#wpadminbar{display:none!important}html{margin-top:0!important}" });
  await page.waitForTimeout(800);
  await snap("live", { photo: page.locator(".wp-block-image").first() });
}
