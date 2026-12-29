#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
dest=dist/pages
mkdir -p "$dest"
cp site/* ui/assets/{tile,icon,mark}.svg ui/assets/fonts/{Kashi-Variable,InterVariable}.woff2 licenses/{Inter-OFL,Kashi-OFL,Kashi-MIT,Kashi-font-NOTICES}.txt "$dest/"
cp docs/screenshots/connected-fa.png "$dest/desktop.png"
cp docs/screenshots/connected-en.png "$dest/desktop-en.png"
cp docs/screenshots/android/{persian-dark,english-dark,applications-light}.png "$dest/"
cp docs/branding/metro-fa.png "$dest/cover.png"
