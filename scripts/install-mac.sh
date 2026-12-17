#!/bin/bash
# Builds Content Desk on this Mac, puts it in /Applications and adds an alias on the Desktop.
set -euo pipefail
cd "$(dirname "$0")/.."

npm ci --no-audit --no-fund
npm run dist:mac

APP_SRC=$(ls -d release/mac*/"Content Desk.app" | head -1)
if [ -z "$APP_SRC" ]; then echo "Build did not produce Content Desk.app"; exit 1; fi

osascript -e 'quit app "Content Desk"' 2>/dev/null || true
rm -rf "/Applications/Content Desk.app"
cp -R "$APP_SRC" "/Applications/Content Desk.app"
xattr -dr com.apple.quarantine "/Applications/Content Desk.app" 2>/dev/null || true

osascript <<'OSA' || true
tell application "Finder"
  if not (exists alias file "Content Desk" of desktop) then
    make new alias file at desktop to POSIX file "/Applications/Content Desk.app"
    set name of result to "Content Desk"
  end if
end tell
OSA

echo "Installed: /Applications/Content Desk.app (alias on the Desktop)"
open "/Applications/Content Desk.app"
