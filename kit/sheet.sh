#!/bin/bash
# A contact sheet of a video: one picture with a frame every few seconds, to look the whole thing over at once.
#   sheet.sh <video.mp4> [seconds between frames, default 1.5]
# Writes <video>-sheet.png beside it. Frames read left to right, five to a row.
set -e
[ -f "$1" ] || { echo "usage: sheet.sh <video.mp4> [seconds between frames]"; exit 1; }
EVERY="${2:-1.5}"; OUT="${1%.*}-sheet.png"
LEN="$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$1")"
ROWS="$(awk -v l="$LEN" -v e="$EVERY" 'BEGIN { n = int(l / e) + 1; print int((n + 4) / 5) }')"
ffmpeg -v error -y -i "$1" -vf "fps=1/$EVERY,scale=480:-2,tile=5x$ROWS:padding=6:color=white" -frames:v 1 "$OUT"
echo "Contact sheet: $OUT (a frame every $EVERY s)"
