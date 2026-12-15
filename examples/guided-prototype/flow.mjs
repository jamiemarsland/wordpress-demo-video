// The site editor on a brand-new site, plus the same screen with four of the theme's
// ready-made looks applied. Used by the "guided setup" prototype.
export const name = "site-editor";
export const looks = ["Sunrise", "Golden Hour", "Blue Hour", "After Hours"];
export const replace = [
  [/https?:\/\/127\.0\.0\.1:9400/g, "https://atlasandink.blog"],
  [/127\.0\.0\.1:9400/g, "atlasandink.blog"],
];

export default async function ({ page, snap, openEditor }) {
  const canvas = await openEditor("/wp-admin/site-editor.php?canvas=edit", { site: "My WordPress Website", user: "Maya Ferreira" });
  // Let the menu and post details finish loading
  await canvas.locator(".components-spinner").first().waitFor({ state: "detached", timeout: 12000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const left = await canvas.locator(".components-spinner").count();
  if (left) console.warn("  still loading on screen:", left, "spinner(s)");

  const marks = {
    siteTitle: canvas.locator(".wp-block-site-title").first(),
    canvas: page.locator('iframe[name="editor-canvas"]'),
    sidebar: page.locator(".interface-interface-skeleton__sidebar"),
    header: page.locator(".editor-header"),
    save: page.locator(".editor-header__settings .is-primary").first(),
  };
  await snap("edit", marks);

  // The theme's own looks, with the colours each one uses
  const found = await page.evaluate(async (wanted) => {
    const theme = wp.data.select("core").getCurrentTheme();
    const all = await wp.apiFetch({ path: "/wp/v2/global-styles/themes/" + theme.stylesheet + "/variations" });
    return { theme: theme.name.rendered, looks: wanted.map((t) => all.find((v) => v.title === t)).filter(Boolean) };
  }, looks);

  const out = [];
  for (const look of found.looks) {
    const slug = look.title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    await page.evaluate((v) => {
      const id = wp.data.select("core").__experimentalGetCurrentGlobalStylesId();
      wp.data.dispatch("core").editEntityRecord("root", "globalStyles", id, { styles: v.styles || {}, settings: v.settings || {} });
    }, look);
    await page.waitForTimeout(1200);
    const colours = await canvas.locator("body").evaluate((b) => {
      const cs = getComputedStyle(b);
      const link = b.querySelector(".wp-block-site-title a, a");
      const btn = b.querySelector(".wp-element-button, .wp-block-button__link");
      return { background: cs.backgroundColor, text: cs.color, accent: btn ? getComputedStyle(btn).backgroundColor : getComputedStyle(link).color, font: cs.fontFamily.split(",")[0].replace(/["']/g, "") };
    });
    await snap("look-" + slug, {});
    out.push({ title: look.title, state: "look-" + slug, ...colours });
  }
  return { theme: found.theme, looks: out };
}
