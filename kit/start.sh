#!/bin/bash
# Start a throwaway WordPress to copy from, signed in. Run it in the background and leave it running.
#   start.sh [port] [more options for the Playground CLI, e.g. --blueprint=blueprint.json]
# If the newest Playground CLI will not install (a release still going out, or two installs at once tripping over
# npm's shared folder), it tries again with a folder of its own, then with the release before.
# make.sh reads how it is getting on, so it can be run straight away.
PORT=9400; case "$1" in [0-9]*) PORT="$1"; shift;; esac
NOTE="${TMPDIR:-/tmp}/wp-demo-$PORT.status"; LOG="$(mktemp)"; OWN="${TMPDIR:-/tmp}/wp-demo-npm-$PORT"; CHILD=""
answers() { curl -s -o /dev/null -m 5 "http://127.0.0.1:$PORT/"; }
answers && { echo "Something is already running on port $PORT. Use it, or pick another port: start.sh <port>"; exit 1; }
KIT="$(cd "$(dirname "$0")" && pwd)"; . "$KIT/disk.sh"
if LOW="$(low_disk "${TMPDIR:-/tmp}" "$HOME")"; then { echo "failed"; echo "$LOW"; } > "$NOTE"; echo "$LOW"; echo "WordPress was not started. Free some space and run this again."; exit 1; fi
echo "starting $$" > "$NOTE"
# Stopping this script stops the WordPress it started, and nothing else
trap '[ -n "$CHILD" ] && kill "$CHILD" 2>/dev/null; rm -f "$NOTE" "$LOG"; exit 0' TERM INT HUP
try() { # try <package> [npx options]: runs until stopped. Returns 1 only if it never came up
  local pkg="$1"; shift
  npx --yes "$@" "$pkg" server --port="$PORT" --login --mount-dir "$KIT/mu-plugins" /wordpress/wp-content/mu-plugins "${MORE[@]}" > >(tee "$LOG") 2>&1 &
  CHILD=$!
  local up=""
  while kill -0 "$CHILD" 2>/dev/null; do [ -z "$up" ] && answers && { up=1; echo "up $$" > "$NOTE"; }; sleep 2; done
  wait "$CHILD"; CHILD=""
  # It can answer for a moment and still fail before WordPress is ready: that counts as never having come up
  [ -n "$up" ] && grep -q "Ready!" "$LOG"
}
MORE=("$@")
PKG=@wp-playground/cli
try "$PKG@latest" && { rm -f "$NOTE" "$LOG"; exit 0; }
echo "The newest Playground CLI did not start. Trying again with an npm folder of its own."
try "$PKG@latest" --cache "$OWN" && { rm -f "$NOTE" "$LOG"; exit 0; }
BEFORE="$(npm view "$PKG" versions --json 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const v=JSON.parse(s).filter(x=>!x.includes("-"));console.log(v[v.length-2]||"")}catch(e){}})')"
if [ -n "$BEFORE" ]; then
  echo "Still no luck. Trying the release before it, $BEFORE."
  try "$PKG@$BEFORE" --cache "$OWN" && { rm -f "$NOTE" "$LOG"; exit 0; }
fi
{ echo "failed"; tail -8 "$LOG"; } > "$NOTE"
echo "WordPress did not start. The last lines above say why."; rm -f "$LOG"; exit 1
