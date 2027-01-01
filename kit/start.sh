#!/bin/bash
# Start a throwaway WordPress to copy from, signed in. Run it in the background and leave it running.
#   start.sh [port] [more options for the Playground CLI, e.g. --blueprint=blueprint.json]
# If the newest Playground CLI will not install (a release still going out, or two installs at once tripping over
# npm's shared folder), it tries again with a folder of its own, then with the release before.
# Starts take their turn: two at once write over each other in npm's shared folder, and a WordPress that loads in the
# middle of that comes up with its file locks broken (EBADF in the log, error 500 on its screens). One that still
# comes up like that is started again.
# make.sh reads how it is getting on, so it can be run straight away.
PORT=9400; case "$1" in [0-9]*) PORT="$1"; shift;; esac
NOTE="${TMPDIR:-/tmp}/wp-demo-$PORT.status"; LOG="$(mktemp)"; OWN="${TMPDIR:-/tmp}/wp-demo-npm-$PORT"; CHILD=""
answers() { curl -s -o /dev/null -m 5 "http://127.0.0.1:$PORT/"; }
answers && { echo "Something is already running on port $PORT. Use it, or pick another port: start.sh <port>"; exit 1; }
KIT="$(cd "$(dirname "$0")" && pwd)"; . "$KIT/disk.sh"
if LOW="$(low_disk "${TMPDIR:-/tmp}" "$HOME")"; then { echo "failed"; echo "$LOW"; } > "$NOTE"; echo "$LOW"; echo "WordPress was not started. Free some space and run this again."; exit 1; fi
echo "starting $$" > "$NOTE"
# The turn is a link that holds the process id of whoever has it, so it is made in one go, and one left by a start.sh
# that was killed can be told from one in use
TURN="${TMPDIR:-/tmp}/wp-demo-npm.turn"
turn_of() { readlink "$TURN" 2>/dev/null; }
in_use() { ps -p "$1" -o command= 2>/dev/null | grep -q 'start\.sh'; }
my_turn_over() { [ "$(turn_of)" = "$$" ] && rm -f "$TURN"; return 0; }
take_turn() { # waits up to 4 minutes (a first download is slow), then goes ahead anyway
  local who told="" i
  [ "$(turn_of)" = "$$" ] && return 0
  for i in $(seq 1 240); do
    if ln -s "$$" "$TURN" 2>/dev/null; then sleep 0.2; [ "$(turn_of)" = "$$" ] && return 0; fi
    who="$(turn_of)"
    if [ -n "$who" ] && ! in_use "$who"; then [ "$(turn_of)" = "$who" ] && rm -f "$TURN"; continue; fi
    [ -z "$told" ] && { told=1; echo "Another WordPress is starting. This one waits its turn."; }
    sleep 1
  done
  return 0
}
# Ready, but is it sound? Broken file locks show in the log before it says it is ready; a screen that answers with an
# error says the same from the other side
sound() {
  grep -q "EBADF" "$LOG" && return 1
  local c; c="$(curl -s -L -m 60 -c /dev/null -b /dev/null -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/wp-admin/")"
  case "$c" in 5*) return 1;; esac
  ! grep -q "EBADF" "$LOG"
}
# Stopping this script stops the WordPress it started, and nothing else
trap '[ -n "$CHILD" ] && kill "$CHILD" 2>/dev/null; my_turn_over; rm -f "$NOTE" "$LOG"; exit 0' TERM INT HUP
try() { # try <package> [npx options]: runs until stopped. Returns 1 only if it never came up
  local pkg="$1" up="" again=0; shift
  while :; do
    take_turn
    : > "$LOG" # or the last try's "Ready!" would count for this one
    npx --yes "$@" "$pkg" server --port="$PORT" --login --mount-dir "$KIT/mu-plugins" /wordpress/wp-content/mu-plugins "${MORE[@]}" > >(tee "$LOG") 2>&1 &
    CHILD=$!; up=""; local redo=""
    while kill -0 "$CHILD" 2>/dev/null; do
      # It can answer for a moment and still fail before WordPress is ready: only "Ready!" counts as up
      if [ -z "$up" ] && grep -q "Ready!" "$LOG"; then
        if [ "$again" -lt 2 ] && ! sound; then
          redo=1; again=$((again + 1)); echo "WordPress came up broken. Starting it again."; kill "$CHILD" 2>/dev/null; break
        fi
        up=1; echo "up $$" > "$NOTE"; my_turn_over
      fi
      sleep 1
    done
    wait "$CHILD" 2>/dev/null; CHILD=""
    [ -n "$redo" ] || break
    # Its port has to be free before the next one can have it
    for i in $(seq 1 15); do answers || break; sleep 1; done
  done
  [ -n "$up" ]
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
my_turn_over; echo "WordPress did not start. The last lines above say why."; rm -f "$LOG"; exit 1
