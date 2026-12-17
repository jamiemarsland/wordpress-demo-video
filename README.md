# WordPress demo videos without screen recording

A skill for Claude that makes WordPress demo and tutorial videos. Claude does the task in a real WordPress site, keeps an HTML copy of each screen, and makes the video from those copies. Typing, the pointer, zooms, captions and branding are added by the video. Click sounds, music and an AI voice-over are optional.

**See the videos:** https://wp-demo-videos.space.fast/

## Install

Ask Claude, in the Code tab of the desktop app or in Claude Code:

> Install the skill at https://github.com/jamiemarsland/wordpress-demo-video into my Claude skills folder. Read its SKILL.md and follow it. Check what it needs on my computer and help me install anything that is missing. Then make a WordPress demo video of adding a gallery block to a post.

Or do it yourself:

```bash
git clone https://github.com/jamiemarsland/wordpress-demo-video.git ~/.claude/skills/wordpress-demo-video
```

To update later:

```bash
git -C ~/.claude/skills/wordpress-demo-video pull
```

## What it needs

- Node 20 or later, and ffmpeg
- The HyperFrames skill, which turns the copies into a video
- A browser for the copy step: `npx playwright-core install chromium`
- For music or a voice-over only: audio files from any service you use, such as Artlist. Or have the skill make them with ElevenLabs, which needs your own key in `ELEVENLABS_API_KEY` and uses your credits.

It has only been run on a Mac so far.

## What is here

| Path | What it is |
| --- | --- |
| `SKILL.md` | The instructions Claude follows |
| `kit/` | The scripts that copy screens, compare copies with the live screens, add sound, time a demo to its music and make the video |
| `template/` | A complete demo, "write and publish a post", that new demos start from |
| `template-short/` | The same for a vertical Short, for YouTube Shorts, Reels and TikTok |
| `examples/` | Dragging and resizing, a prototype drawn over the site editor, one post in four theme styles, and adding a site in WordPress Studio |

The examples hold each demo's script and scene. Run `kit/make.sh` on a copy of one to copy its screens and make its video. The Studio example also needs WordPress Studio and `kit/studio-start.sh`; see `SKILL.md`.

## What to know

- The screens are real. The motion between them is added, so a video is not proof of how the product behaves.
- The test WordPress runs on your own computer in WordPress Playground and is thrown away afterwards.

## Licence

Copyright 2026 jamiemarsland. Free software under the GNU General Public License, version 2 or (at your option) any later version. See [LICENSE](LICENSE).

The WordPress logo in the `assets/brand/` folders is not covered by it: it is a trademark of the WordPress Foundation.

The click and typing sounds are public-domain (CC0) recordings from Freesound, listed in [kit/sounds/CREDITS.md](kit/sounds/CREDITS.md).
