# Branding

Part of the wordpress-demo-video skill: read SKILL.md first.


Branding is a set of variables on the scene, so one demo can be re-rendered
for another brand or language without touching the story:

| Variable | What it sets |
| --- | --- |
| `brandColor`, `brandDeep` | The background gradient and the click ripple |
| `videoTitle`, `videoKicker` | The opening card |
| `endTitle`, `endLink` | The closing card. `endLink` is empty to start with, and the card then shows no link |
| `assets/brand/logo.svg` | The logo on both cards |
| `zoom` | How much the camera moves: `none`, `calm`, `standard` or `lively` (see Rules for scenes) |
| `frame` | `window` on the brand background, `full` for full screen with a still camera, or `selected` for a picked object on white |
| `frameLabel` | The tag under the window when `frame` is `selected` |

Use the person's real logo file. Do not draw a logo from memory.

Ask what link the video should end on, and set `endLink` to it. If they do not
want one, leave it empty. Never choose a link for them.

