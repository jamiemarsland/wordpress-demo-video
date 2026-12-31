# Setting up the test WordPress and the editor

Read the part that applies: a plugin or another language, an editor
preference, players from other sites, and renaming a scene written by hand.

- **A plugin the demo needs** (a Gutenberg release, WooCommerce) goes in when
  the test WordPress starts, not on screen unless the person asks for the
  install to be shown:

  ```bash
  echo '{ "login": true, "steps": [ { "step": "installPlugin", "pluginData": { "resource": "wordpress.org/plugins", "slug": "gutenberg" } } ] }' > blueprint.json
  <this skill>/kit/start.sh 9400 --blueprint=blueprint.json
  ```

  A blueprint must say `"login": true` itself: with one, the Playground CLI
  ignores `--login`, and every screen is the login page. That installs and
  activates the current release. Check its version on the
  Plugins screen before capturing, and say it in the report.
- **Another language.** Start the test WordPress in that language and
  WordPress draws its own translated screens:

  ```bash
  echo '{ "login": true, "steps": [ { "step": "setSiteLanguage", "language": "es_ES" } ] }' > blueprint.json
  <this skill>/kit/start.sh 9400 --blueprint=blueprint.json
  ```

  Then translate the words the demo itself adds: what is typed, the captions,
  the opening and closing cards, and any button a flow finds by its name
  (`getByRole("button", { name: "Publish" })` is "Publicar" in Spanish; a
  class or id works in every language). Check `<html lang>` in a copy to
  confirm the language took.
- **Editor preferences.** When the person asks for an editor setting ("fix the
  toolbar to the top", "hide the breadcrumbs", "spotlight mode"), pass it by
  its WordPress name:
  `openEditor(path, { preferences: { fixedToolbar: true } })`. Common names:
  `fixedToolbar`, `focusMode` (spotlight), `distractionFree`,
  `showBlockBreadcrumbs`, `showListViewByDefault`. A name with a slash sets
  another group, e.g. `"core/edit-post/fullscreenMode"`. Preferences stay on
  that WordPress until changed, so set back the ones the next demo should not
  inherit, or start a fresh WordPress.
- **Players from another site** (YouTube and other embeds) are copied as a
  still picture of what was on screen. Capture says so when it happens; say
  so in the report.
- **Giving the flow a new name.** `name` in `flow.mjs` is the folder the
  screens are copied to. With a `steps.mjs`, change it freely: the rest follows.
  In a scene written by hand three things must change with it: the
  `states.js` path in `index.html`, every `<iframe src>` in the scene, and
  `window.__captured["..."]` in the scene. `make.sh` stops and says so if
  they do not match.
