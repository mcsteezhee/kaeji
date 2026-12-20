#!/bin/sh
# Run by Xcode on every build ("Copy web app" phase), so pressing Play always shows the current code.
# Plain rsync rather than node: Xcode doesn't see the shell's PATH.
set -eu
root="$SRCROOT/../.."
public="$SRCROOT/App/public"
if [ ! -f "$public/cordova.js" ] || [ ! -f "$SRCROOT/App/capacitor.config.json" ]; then
  echo "error: iOS project not set up yet. In the kaeji folder, run: npm install && npm run ios"
  exit 1
fi
rsync -a "$root/index.html" "$root/manifest.webmanifest" "$public/"
rsync -a --delete --delete-excluded --exclude __tests__ --exclude .DS_Store "$root/src" "$root/assets" "$public/"
