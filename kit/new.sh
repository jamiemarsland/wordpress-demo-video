#!/bin/bash
# Start a new demo from the working "write and publish a post" example.
#   new.sh <new demo folder>            a widescreen demo
#   new.sh --short <new demo folder>    a vertical Short (YouTube Shorts, Reels, TikTok)
set -e
KIT="$(cd "$(dirname "$0")" && pwd)"
FROM=template; SCENE=editor
[ "$1" = "--short" ] && { FROM=template-short; SCENE=short; shift; }
[ -n "$1" ] || { echo "usage: new.sh [--short] <new demo folder>"; exit 1; }
# A folder made by hand first is fine, also with a blueprint.json, pictures or a log in it. One that already holds
# a demo, or anything else this would write over, is left alone
if [ -d "$1" ]; then
  for f in $(ls -A "$KIT/../$FROM") steps.mjs .kit; do [ -e "$1/$f" ] && { echo "$1 already has a $f in it: pick another folder"; exit 1; }; done
elif [ -e "$1" ]; then echo "$1 is a file, not a folder"; exit 1; fi
mkdir -p "$1"
cp -R "$KIT/../$FROM/." "$1"
NAME="$(basename "$1")"
ln -s "$KIT" "$1/.kit" # flows import the kit's helpers as "./.kit/helpers.mjs"
sed -i.bak "s/wp-demo-real/$NAME/g" "$1/package.json" "$1/meta.json" && rm -f "$1"/*.bak
if [ "$SCENE" = short ]; then EDIT="compositions/short.html"; else cp "$1/steps.example.mjs" "$1/steps.mjs"; EDIT="steps.mjs"; fi
echo "Created $1. Edit flow.mjs and $EDIT, then run: PORT=<the port WordPress is on> \"$KIT/make.sh\" \"$1\""
