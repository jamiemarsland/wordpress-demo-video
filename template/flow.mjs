// Write a post and publish it.
export const name = "publish";

export const copy = {
  site: "Atlas & Ink",
  author: "Maya Ferreira",
  title: "Notes from a week in Lisbon",
  body: "We landed with no plan beyond good coffee and a long walk. By Friday, Lisbon had rearranged our idea of a holiday.",
};

// The local test site's address never appears in the video, whichever port it runs on.
// The post's own address (?p=12) becomes the address it would have on a real site.
export const replace = [
  [/https?:\/\/127\.0\.0\.1:\d+\/\?(?:p|page_id)=\d+(&amp;[\w=;&-]*)?/g, "https://atlasandink.blog/notes-from-a-week-in-lisbon/"],
  [/https?:\/\/127\.0\.0\.1:\d+/g, "https://atlasandink.blog"],
  [/https?%3A%2F%2F127\.0\.0\.1%3A\d+/gi, "https%3A%2F%2Fatlasandink.blog"], // the same address inside a link (log out)
  [/127\.0\.0\.1:\d+/g, "atlasandink.blog"],
];

export default async function ({ page, snap, openEditor }) {
  const canvas = await openEditor("/wp-admin/post-new.php", { site: copy.site, user: copy.author });
  const title = canvas.locator(".editor-post-title");
  const publish = page.locator(".editor-header__settings .editor-post-publish-button__button");
  await snap("empty", { title, publish });

  await title.click();
  await page.keyboard.type(copy.title, { delay: 15 });
  await snap("title");

  await page.keyboard.press("Enter");
  await snap("paragraph-empty");

  await page.keyboard.type(copy.body, { delay: 8 });
  await snap("paragraph", { publish, paragraph: canvas.locator("p.wp-block-paragraph") });

  // Moving the mouse brings up the paragraph's toolbar, which sits over the title. Left out of the video on purpose.
  await page.addStyleTag({ content: ".block-editor-block-list__block-popover{display:none!important}" });
  // One click publishes: the kit turns off WordPress's "Are you ready to publish?" step (openEditor's prepublish option brings it back)
  await publish.click();
  const notice = page.locator(".components-snackbar").first();
  await notice.waitFor({ timeout: 30000 });
  await page.waitForTimeout(900);
  // The script's mouse is still on the button. In the video the pointer has moved on by now, so move the mouse off
  // first: a copy keeps the hover look of whatever the mouse is over.
  await page.mouse.move(640, 620);
  await snap("published", { notice, publish });
}
