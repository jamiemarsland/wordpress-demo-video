#!/bin/bash
# Start a new demo from the working "write and publish a post" example.
#   new.sh <new demo folder>
set -e
KIT="$(cd "$(dirname "$0")" && pwd)"
[ -n "$1" ] || { echo "usage: new.sh <new demo folder>"; exit 1; }
[ -e "$1" ] && { echo "$1 already exists"; exit 1; }
mkdir -p "$(dirname "$1")"
cp -R "$KIT/../template" "$1"
NAME="$(basename "$1")"
sed -i.bak "s/wp-demo-real/$NAME/g" "$1/package.json" "$1/meta.json" && rm -f "$1"/*.bak
echo "Created $1. Edit flow.mjs and compositions/editor.html, then run: \"$KIT/make.sh\" \"$1\""
