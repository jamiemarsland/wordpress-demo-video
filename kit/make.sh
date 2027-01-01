#!/bin/bash
# Make (or remake) a demo video from a running WordPress.
#   make.sh <demo folder>            copy the screens, check, render and audit
#   make.sh --capture <demo folder>  copy the screens only (to see them and their places before writing the scene)
#   make.sh --explore <demo folder> run the flow and list what is on each screen it snaps (names, locators, a
#                                    numbered screenshot) in <demo folder>/explore/. Copies nothing. Use it on a screen you don't know.
#   make.sh --scene <demo folder>    no new copy: write the scene from steps.mjs, check, render and audit
#   VIDEO=<name>.mp4 names the video (default <folder>.mp4)
# Copies the screens the demo's flow.mjs asks for, checks the copies against the live screens,
# says which screens changed since last time, then checks and renders the video,
# and audits it for flashes, blinks, judder and loudness.
set -e
KIT="$(cd "$(dirname "$0")" && pwd)"
ONLY_CAPTURE=""; ONLY_SCENE=""; EXPLORE_ONLY=""; [ "$1" = "--explore" ] && { EXPLORE_ONLY=1; shift; }; [ "$1" = "--capture" ] && { ONLY_CAPTURE=1; shift; }; [ "$1" = "--scene" ] && { ONLY_SCENE=1; shift; }
PROJECT="$(cd "$1" 2>/dev/null && pwd)" || { echo "usage: make.sh <demo folder>"; exit 1; }
[ -f "$PROJECT/flow.mjs" ] || { echo "No flow.mjs in $PROJECT"; exit 1; }
# Look for room on the disk before anything else: exploring and copying go on with a warning, a render stops here
. "$KIT/disk.sh"
if low_disk "$PROJECT" "${TMPDIR:-/tmp}"; then [ -n "$ONLY_CAPTURE$EXPLORE_ONLY" ] || { echo "Free some space and run this again."; exit 1; }; fi
WP="${WP_URL:-http://127.0.0.1:${PORT:-9400}}"
export WP_URL="$WP" # capture.mjs reads WP_URL
if [ -n "$ONLY_SCENE" ]; then :
elif grep -q '^export const app' "$PROJECT/flow.mjs"; then
  # A desktop app flow (WordPress Studio): needs the separate copy that studio-start.sh starts
  PORT="${STUDIO_PORT:-9333}"
  ready() { curl -s -m 3 "http://127.0.0.1:$PORT/json/list" 2>/dev/null | grep -q '"type": "page"'; }
  for i in $(seq 1 15); do ready && break; sleep 2; done
  ready || { echo "No Studio copy listening on port $PORT. Start one first (in the background):"; echo "  $KIT/studio-start.sh"; exit 1; }
  sleep 3
else
  # Wait until WordPress is really up and signed in (it answers before it has finished starting)
  ready() { curl -s -L -m 20 -c /dev/null -b /dev/null "$WP/wp-admin/post-new.php" 2>/dev/null | grep -q 'block-editor'; }
  # start.sh writes how it is getting on here. While it is still trying, wait for it (up to 5 minutes: a first
  # download is slow, and it may be on its second try); if it gave up, stop at once and say why.
  WPPORT="$(echo "$WP" | sed -nE 's#^https?://[^/:]+:([0-9]+).*#\1#p')"; NOTE="${TMPDIR:-/tmp}/wp-demo-${WPPORT:-none}.status"
  starting() { [ -f "$NOTE" ] && [ "$(cut -d' ' -f1 "$NOTE")" = starting ] && kill -0 "$(cut -d' ' -f2 "$NOTE")" 2>/dev/null; }
  gave_up() { [ -n "$(find "$NOTE" -mmin -10 2>/dev/null)" ] && [ "$(head -1 "$NOTE")" = failed ]; }
  # Nothing answers at all, and start.sh is not at work: no server. One it started that has since gone says so in its note
  silent() { local c=0; curl -s -o /dev/null -m 5 "$WP/" 2>/dev/null || c=$?; [ "$c" = 7 ]; }
  stopped() { [ -f "$NOTE" ] && [ "$(cut -d' ' -f1 "$NOTE" | head -1)" != failed ] && ! kill -0 "$(head -1 "$NOTE" | cut -d' ' -f2)" 2>/dev/null; }
  UP=""
  for i in $(seq 1 100); do
    ready && { UP=1; break; }
    gave_up && { echo "WordPress did not start:"; sed 1d "$NOTE"; exit 1; }
    if silent && ! starting; then
      [ "$i" -ge 2 ] && stopped && { echo "The WordPress that start.sh ran on port $WPPORT has stopped (a plain & or nohup can end with the shell that started it)."; break; }
      [ "$i" -ge 5 ] && { echo "Nothing is running at $WP."
        # Started on another port, and PORT left off here: an easy slip
        for n in "${TMPDIR:-/tmp}"/wp-demo-*.status; do [ -f "$n" ] && kill -0 "$(head -1 "$n" | cut -d' ' -f2)" 2>/dev/null && { p="${n##*wp-demo-}"; echo "start.sh has one on port ${p%.status}: if it is yours, put PORT=${p%.status} before make.sh."; }; done; break; }
    fi
    [ "$i" -ge 20 ] && ! starting && break
    sleep 3
  done
  # It answers, but with errors: starting a second one on the same port would not help
  if [ -z "$UP" ]; then c="$(curl -s -L -m 20 -c /dev/null -b /dev/null -o /dev/null -w '%{http_code}' "$WP/wp-admin/" 2>/dev/null || true)"; case "$c" in 5*) echo "The WordPress at $WP is running but answers with an error ($c). Stop the start.sh you started and run it again."; exit 1;; esac; fi
  [ -n "$UP" ] || { echo "No signed-in WordPress at $WP. Start one first, in the background:"; echo "  \"$KIT/start.sh\" ${WPPORT:-9400}"; exit 1; }
fi
[ -d "$KIT/node_modules/playwright-core" ] || (cd "$KIT" && npm install --silent)

if [ -n "$EXPLORE_ONLY" ]; then
  # The last look is kept, one back, to compare with
  if [ -d "$PROJECT/explore" ]; then rm -rf "$PROJECT/explore-previous"; mv "$PROJECT/explore" "$PROJECT/explore-previous"; fi
  EXPLORE=1 node "$KIT/capture.mjs" "$PROJECT/flow.mjs" || true
  # How long the video would be, when steps.mjs is written already
  [ -f "$PROJECT/steps.mjs" ] && [ -f "$PROJECT/explore/run/states.json" ] && { node "$KIT/steps.mjs" --length "$PROJECT" "$PROJECT/explore/run/states.json" || true; }
  echo "What is on each screen: $PROJECT/explore/explore-<snap name>.txt and .png (and explore-failed.* if the flow broke)."
  exit 0
fi
NAME=$(node -e "import('file://$PROJECT/flow.mjs').then(m => console.log(m.name))")
OUT="$PROJECT/assets/captured/$NAME"
# The video must load the screens this flow copies. A new demo starts as a copy of another, and a flow that was
# given a new name while the video still loads the old screens would quietly render the old demo.
if [ -z "$ONLY_CAPTURE" ] && [ ! -f "$PROJECT/steps.mjs" ] && ! grep -q "assets/captured/$NAME/" "$PROJECT/index.html" "$PROJECT"/compositions/*.html 2>/dev/null; then
  echo "The video does not load this flow's screens. flow.mjs is named \"$NAME\", so these must say \"$NAME\" too:"
  echo "  index.html             <script src=\"assets/captured/$NAME/states.js\">"
  echo "  compositions/*.html    every <iframe src=\"assets/captured/$NAME/...html\">, and window.__captured[\"$NAME\"]"
  exit 1
fi
# Screens copied under a name this demo no longer uses are only clutter
for old in "$PROJECT"/assets/captured/*/; do
  old="${old%/}"
  [ -f "$old/states.json" ] && [ "$old" != "$OUT" ] && ! grep -q "assets/captured/$(basename "$old")/" "$PROJECT/index.html" "$PROJECT"/compositions/*.html 2>/dev/null && echo "Not used by this demo any more (safe to delete): $old"
done
# The last copy is kept only while this run compares with it (cp -c shares the disk space on a Mac)
PREV="$PROJECT/.previous"
rm -rf "$PREV"
if [ -z "$ONLY_SCENE$ONLY_CAPTURE" ] && [ -d "$OUT" ]; then cp -Rc "$OUT" "$PREV" 2>/dev/null || { rm -rf "$PREV"; cp -R "$OUT" "$PREV"; }; fi

if [ -z "$ONLY_SCENE" ]; then
node "$KIT/capture.mjs" "$PROJECT/flow.mjs" "$OUT"
node "$KIT/verify.mjs" "$OUT"

# 0 means identical pixels; under 0.5 is invisible
diff_of() {
  ffmpeg -v error -i "$1" -i "$2" -filter_complex "[0][1]scale2ref[a][b];[a][b]blend=all_mode=difference,format=gray,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-" -f null - 2>/dev/null | grep -o 'YAVG=.*' | cut -d= -f2 | head -1
}
echo "Copy against the live screen (0 = identical):"
LOOK=""
for live in "$OUT"/*.png; do
  case "$live" in *.copy.png) continue;; esac
  name=$(basename "$live" .png)
  case "$name" in view-*) continue;; esac
  d=$(diff_of "$live" "$OUT/$name.copy.png")
  echo "  $name: $d"
  awk -v d="${d:-9}" 'BEGIN { exit !(d >= 0.5) }' && LOOK="$LOOK $name"
done
if [ -n "$LOOK" ]; then
  echo "These copies do not match the live screen:$LOOK"
  echo "  Open <name>.png (live) beside <name>.copy.png (the copy) in $OUT and find what differs before using the video."
  echo "  Usual causes: something shown only while the mouse or keyboard is on it, a screen copied before it finished loading."
fi
if [ -n "$ONLY_CAPTURE" ]; then echo "Screens copied to $OUT (open the .png files; places are in states.json). Not rendered."; [ -f "$PROJECT/steps.mjs" ] && { node "$KIT/steps.mjs" --length "$PROJECT" || true; }; exit 0; fi
# How much of the screen is different, and where. An average over the whole picture cannot tell a clock that
# ticked from a button that moved, so this counts the pixels that clearly differ and finds the area they are in.
change_of() {
  ffmpeg -v info -i "$1" -i "$2" -filter_complex "[0][1]scale2ref[a][b];[a][b]blend=all_mode=difference,format=gray,lutyuv=y='if(gt(val,32),255,0)',bbox=min_val=128,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-" -f null - 2>&1 \
    | awk '
      match($0, /x1:[0-9]+ x2:[0-9]+ y1:[0-9]+ y2:[0-9]+/) { split(substr($0, RSTART, RLENGTH), b, /[: ]/); x1 = b[2]; x2 = b[4]; y1 = b[6]; y2 = b[8]; box = 1 }
      match($0, /in0.*s:[0-9]+x[0-9]+/) && !W { if (match($0, /s:[0-9]+x[0-9]+/)) { split(substr($0, RSTART + 2, RLENGTH - 2), d, "x"); W = d[1]; H = d[2] } }
      /YAVG=/ { split($0, v, "="); pct = v[2] / 255 * 100 }
      END {
        if (!box || pct < 0.005) { print "unchanged"; exit }
        cx = (x1 + x2) / 2 / (W ? W : 2560); cy = (y1 + y2) / 2 / (H ? H : 1440)
        wide = (x2 - x1) / (W ? W : 2560) > 0.6 && (y2 - y1) / (H ? H : 1440) > 0.6
        where = wide ? "across the screen" : (cy < 0.34 ? "top" : cy > 0.66 ? "bottom" : "middle") " " (cx < 0.34 ? "left" : cx > 0.66 ? "right" : "centre")
        if (pct < 0.3) printf "nearly the same (%.2f%% of the screen differs, %s)\n", pct, where
        else printf "CHANGED (%.1f%% of the screen differs, %s)\n", pct, where
      }'
}
if [ -d "$PREV" ]; then
  echo "Changes since the last copy:"
  SMALL=""
  for new in "$OUT"/*.png; do
    case "$new" in *.copy.png) continue;; esac
    name=$(basename "$new" .png); old="$PREV/$name.png"
    case "$name" in view-*) continue;; esac
    if [ ! -f "$old" ]; then echo "  $name: new screen"; continue; fi
    c=$(change_of "$old" "$new")
    echo "  $name: $c"
    case "$c" in nearly*) SMALL=1;; esac
  done
  [ -n "$SMALL" ] && echo "  \"Nearly the same\" is usually a time shown on screen, a caret, or something still easing in. Look only if that area matters."
  rm -rf "$PREV"
fi

fi # end of the copy (skipped with --scene)
# A demo written as a list of steps gets its scene written from them
[ -f "$PROJECT/steps.mjs" ] && { node "$KIT/steps.mjs" "$PROJECT" || exit 1; }
cd "$PROJECT"
# The video is <folder>.mp4 unless VIDEO=<name>.mp4 says otherwise
VIDEO="${VIDEO:-$(basename "$PROJECT").mp4}"
[ -d node_modules ] || npm install --silent
# NO_WARM_CHECK: without it the check leaves a browser running for five more minutes, to be quicker next time.
# The check's own verdict is the first "ok" in its report; the report has others further down for its parts
HYPERFRAMES_NO_WARM_CHECK=1 npx hyperframes check --json 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{let ok=false;try{ok=JSON.parse(s.slice(s.indexOf("{"))).ok===true}catch(e){}process.exit(ok?0:1)})' && echo "Check passed" || { echo "Check FAILED: run npx hyperframes check in $PROJECT"; exit 1; }
RENDER_LOG="$(mktemp)"
# One worker: with several taking turns, one can draw an element slightly differently, and it judders in the video
npx hyperframes render --workers 1 --quality looks --output "$VIDEO" > "$RENDER_LOG" 2>&1 || true
if grep -q 'rendered in' "$RENDER_LOG"; then
  grep -E 'rendered in' "$RENDER_LOG"
  grep -q 'warning(s)' "$RENDER_LOG" && echo "  (for the lint warnings: npx hyperframes lint in $PROJECT)"
else
  echo "Render FAILED:"; grep -vE '^\s*$' "$RENDER_LOG" | tail -12; rm -f "$RENDER_LOG"; exit 1
fi
rm -f "$RENDER_LOG"
# Flashes, blinks, judder and loudness, the way a viewer would notice them
if [ -f .camera-moves.json ]; then node "$KIT/audit.mjs" "$VIDEO" --camera "$PROJECT/.camera-moves.json" || true; else node "$KIT/audit.mjs" "$VIDEO" || true; fi
echo "Video: $PROJECT/$VIDEO"
"$KIT/sheet.sh" "$PROJECT/$VIDEO" || true
