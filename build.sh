#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
out="wise-cart.xdc"
if [[ -e "$out" ]]; then trash "$out"; fi
zip -9 -r -X "$out" index.html manifest.toml icon.png LICENSE style.css script.js css data js \
  -x '*.DS_Store'
unzip -l "$out" | tail -3
