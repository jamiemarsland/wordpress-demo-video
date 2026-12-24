# Desktop apps: WordPress Studio

Part of the wordpress-demo-video skill: read SKILL.md first.


Studio is built on web technology, so its window can be copied the same way.
`examples/studio-add-site` is a finished demo of adding a site.

1. Start a separate, empty copy of Studio in the background:

   ```bash
   <this skill>/kit/studio-start.sh
   ```

   It uses Studio's own test mode: the copy keeps its sites and settings in a
   temporary folder and never reads or changes the person's real Studio, which
   can stay open. Never attach to, restart or add sites to the person's own
   Studio for a demo.
2. In the flow, export `app = { connect: "http://127.0.0.1:9333", match: "renderer-ui" }`
   and drive the window with the `page` you are given. There is no `openEditor`.
3. `kit/make.sh <demo folder>` as usual. Stop the copy afterwards (only that
   one: its command line contains the data folder).

What is different from a WordPress flow:

- Every run must start from a fresh copy, because a flow such as "add a site"
  cannot be repeated on a Studio that already has the site. Stop the copy and
  run `studio-start.sh` again before each `make.sh`.
- A first run shows a sign-in offer and a short tour. The example flow skips
  both without signing in. Do not sign in to an account in a demo copy.
- The live site preview inside Studio is a separate view with no markup in the
  window. The kit fills it with a picture of what it showed. It cannot be
  typed into or changed in the scene.
- The greyed example in the site name field is different on every run, so the
  "changed since last copy" report will always flag that screen.
- Check the folder shown in the form: add a `replace` rule so the temporary
  folder reads as a normal one.

