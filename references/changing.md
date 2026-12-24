# Changing a demo later

Part of the wordpress-demo-video skill: read SKILL.md first.


- **Different words** (title, body, captions, brand): edit the variables or
  the scene, then render by hand. No need to copy the screens again:

  ```bash
  npx hyperframes render --workers 1 --quality looks --output <demo>.mp4
  node <this skill>/kit/judder.mjs <demo>.mp4
  ```

  Always use `--workers 1`. With several workers taking turns, one can draw an
  element slightly differently from the rest, and text that should be still
  shivers, usually just after something grows or the camera zooms. `judder.mjs`
  finds it: it is too small to see in single frames or in a whole-picture
  comparison. `make.sh` does both for you.
- **Different steps**: edit the flow and the scene, then `kit/make.sh`.
- **New WordPress version**: `kit/make.sh` again. It prints, screen by screen,
  `unchanged`, `nearly the same` or `CHANGED` against the last copy, with how
  much of the screen differs and where. Look at every changed screen
  before sending the new video on; if the flow fails, a button moved or was
  renamed, and the tutorial's steps need updating, not just its pictures.

