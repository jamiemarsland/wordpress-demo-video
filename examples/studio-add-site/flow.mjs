// Add a site in WordPress Studio (the desktop app).
//
// Studio is built on web technology, so its window can be copied like a WordPress screen.
// Start a separate, empty copy of Studio first (see "Desktop apps" in SKILL.md); this flow
// attaches to it and never touches the person's own Studio or their sites.
export const name = "studio-add-site";
export const app = { connect: process.env.STUDIO_DEBUG || "http://127.0.0.1:9333", match: "renderer-ui", viewport: { width: 1280, height: 720 } };

export const copy = { site: "Atlas & Ink" };

// The folder Studio shows is the temporary one this copy runs in; show a believable one
export const replace = [[/\/private\/tmp\/[^"<]*?\/Studio\//g, "~/Studio/"]];

export default async function flow({ page, snap }) {
  const button = (label) => page.getByRole("button", { name: label, exact: true });

  // A first run opens on a sign-in offer; skip it without signing in
  if (await button("Not now").isVisible().catch(() => false)) await button("Not now").click();
  await page.waitForTimeout(800);
  if (await button("Close Add site").isVisible().catch(() => false)) await button("Close Add site").click();
  await page.waitForTimeout(800);

  await snap("empty", { start: button("Start here") });

  await button("Start here").click();
  await page.getByRole("button", { name: "Start with Blank site" }).waitFor();
  await page.waitForTimeout(1200);
  await snap("picker", { blank: page.getByRole("button", { name: "Start with Blank site" }) });

  await page.getByRole("button", { name: "Start with Blank site" }).click();
  const nameField = page.getByRole("dialog").getByRole("textbox").first(); // its greyed example name changes every time
  await nameField.waitFor();
  await snap("form", { name: nameField, add: button("Add site").last() });

  await nameField.fill(copy.site);
  await page.waitForTimeout(500);
  await snap("named", { name: nameField, add: button("Add site").last() });

  await button("Add site").last().click();
  await page.waitForTimeout(700);
  await snap("creating");

  // Studio installs WordPress and starts the site here; this is the real wait
  const started = Date.now();
  await nameField.waitFor({ state: "detached", timeout: 240000 });
  const seconds = Math.round((Date.now() - started) / 1000);

  // A first run offers a short tour; skip it so the new site is in view
  const skip = button("Skip");
  await skip.waitFor({ timeout: 12000 }).then(() => skip.click()).catch(() => {});
  await page.waitForTimeout(6000); // let the site preview finish loading
  await snap("ready", {
    site: page.getByText(copy.site, { exact: true }).first(),
    publish: page.getByRole("button", { name: /Publish/ }),
    preview: page.locator("webview"),
  });
  return { seconds };
}
