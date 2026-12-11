#!/bin/bash
# Builds the Windows app (SPEC §10.25.15): dist/win/Wallpapers.exe, self-contained and single-file,
# with web/ beside it. Cross-compiles from WSL or Linux with the .NET 10 SDK.
set -e
cd "$(dirname "$0")/.."
DOTNET=${DOTNET:-dotnet}
OUT=dist/win
VERSION=$(node -p "require('./web/manifest.json').version")
# The project page (About, Settings → Apps), stamped in here so no C# names it.
HOMEPAGE=$(node -p "require('./web/manifest.json').homepage_url")
# The build stamp makes every build's exe unique: Smart App Control judges unsigned exes by hash,
# so a refused build is fixed by building again (SPEC §10.25.13).
STAMP=$(date -u +%Y%m%d%H%M%S)
# The key the updater trusts (SPEC §4.10): tools/update-key.pem's base64, stamped in so no C# carries it.
# WP_UPDATE_KEY (a PEM file) swaps it for a test key.
UPDATE_KEY=$(grep -v -- '-----' "${WP_UPDATE_KEY:-tools/update-key.pem}" | tr -d '\n')
rm -rf "$OUT"
"$DOTNET" publish windows/Wallpapers -c Release -o "$OUT" --nologo -v q -clp:NoSummary \
  -p:Version="$VERSION" -p:InformationalVersion="$VERSION+$STAMP" -p:Homepage="$HOMEPAGE" -p:UpdateKey="$UPDATE_KEY"
rm -f "$OUT"/*.pdb "$OUT"/*.xml
# The same web/ the other hosts ship, less the web manifests and bing.json (the app answers it natively).
rsync -a --exclude bing.json --exclude manifest.json --exclude app.webmanifest web/ "$OUT/web/"
echo "built $OUT/Wallpapers.exe $VERSION+$STAMP ($(du -m "$OUT/Wallpapers.exe" | cut -f1) MB)"
