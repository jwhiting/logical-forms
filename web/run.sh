#!/bin/bash
# Open a page of the browser version in headless Chrome and wait for the file it posts back.
#   web/run.sh <page and query> <file under out/ to wait for> [seconds]
cd "$(dirname "$0")/.."
rm -f "out/$2"
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --user-data-dir="$(mktemp -d)" --window-size=1200,1200 "http://localhost:${PORT:-8377}/web/$1" >/dev/null 2>&1 &
pid=$!
for i in $(seq 1 $(( ${3:-120} * 5 ))); do [ -f "out/$2" ] && break; sleep 0.2; done
sleep 0.3; kill $pid 2>/dev/null
[ -f "out/$2" ] || { echo "timed out waiting for out/$2"; exit 1; }
