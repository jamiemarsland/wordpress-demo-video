#!/bin/bash
# Start a separate, empty copy of WordPress Studio to copy screens from.
#
#   studio-start.sh [data folder]      (run it in the background; it stays up until stopped)
#
# Uses Studio's own test mode, so this copy keeps its sites and settings in the data
# folder and never reads or changes the person's real Studio, which can stay open.
# The copy listens for the kit on port 9333 (set STUDIO_PORT to change it).
set -e
APP="${STUDIO_APP:-/Applications/Studio.app/Contents/MacOS/Studio}"
[ -x "$APP" ] || { echo "WordPress Studio is not installed at $APP"; exit 1; }
D="${1:-${TMPDIR:-/tmp}/studio-demo-copy}"
case "$D" in *studio*) ;; *) echo "Data folder must have 'studio' in its name: $D"; exit 1;; esac
rm -rf "$D"; mkdir -p "$D/appdata" "$D/home" "$D/config" "$D/userdata"
cd "$D"
E2E=true E2E_APP_DATA_PATH="$D/appdata" E2E_HOME_PATH="$D/home" \
E2E_SHARED_CONFIG_PATH="$D/config" E2E_CLI_CONFIG_PATH="$D/config" \
exec "$APP" --remote-debugging-port="${STUDIO_PORT:-9333}" --user-data-dir="$D/userdata"
