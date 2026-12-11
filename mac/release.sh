#!/bin/sh
# Builds the universal macOS app and zips it for a release (SPEC §10.21):
# dist/wallpapers-mac-<version>.zip and its .sha256. The app carries the
# screen saver. It checks what it built before it zips, so a broken build
# never ships.
#
# Signing and notarizing follow the environment (CI sets it from the MAC_*
# secrets): MAC_SIGN_IDENTITY (or MAC_SIGN=auto) signs with a Developer ID
# (mac/build.sh), and MAC_NOTARY_KEY (a .p8 file) with MAC_NOTARY_KEY_ID and
# MAC_NOTARY_ISSUER_ID notarizes and staples it. With none of them it's
# ad-hoc signed and not notarized, as it always was.
set -e
cd "$(dirname "$0")/.."
VERSION=$(node -p "require('./web/manifest.json').version")
APP=dist/mac/Wallpapers.app
ZIP="dist/wallpapers-mac-$VERSION.zip"
fail() { echo "mac-release: $1" >&2; exit 1; }

if [ -n "${MAC_NOTARY_KEY:-}" ]; then
  [ -f "$MAC_NOTARY_KEY" ] || fail "MAC_NOTARY_KEY ($MAC_NOTARY_KEY) is not a file"
  [ -n "${MAC_NOTARY_KEY_ID:-}" ] && [ -n "${MAC_NOTARY_ISSUER_ID:-}" ] || fail "MAC_NOTARY_KEY needs MAC_NOTARY_KEY_ID and MAC_NOTARY_ISSUER_ID"
  [ -n "${MAC_SIGN_IDENTITY:-}" ] || [ "${MAC_SIGN:-}" = auto ] || fail "notarizing needs a Developer ID: set MAC_SIGN_IDENTITY or MAC_SIGN=auto"
fi

ARCHS="arm64 x86_64" mac/build.sh

# Universal means both, for the app and for the saver it carries.
for binary in "$APP/Contents/MacOS/Wallpapers" "$APP/Contents/Resources/Wallpapers.saver/Contents/MacOS/WallpapersSaver"; do
  archs=$(lipo -archs "$binary")
  case "$archs" in *arm64*x86_64*|*x86_64*arm64*) ;; *) fail "$binary is $archs, not universal" ;; esac
done

# The version in both Info.plists is the manifest's, and the saver is the one the app expects.
for plist in "$APP/Contents/Info.plist" "$APP/Contents/Resources/Wallpapers.saver/Contents/Info.plist"; do
  [ "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$plist")" = "$VERSION" ] || fail "$plist is not version $VERSION"
done
[ -f "$APP/Contents/Resources/web/index.html" ] || fail "no web/ in the app"
# The updater's key (SPEC §4.10): without it every copy of this release would stop updating.
[ "$(/usr/libexec/PlistBuddy -c 'Print :WPUpdateKey' "$APP/Contents/Info.plist")" = "$(grep -v -- '-----' tools/update-key.pem | tr -d '\n')" ] || fail "the app doesn't carry tools/update-key.pem's key"
[ -f "$APP/Contents/Resources/Wallpapers.icns" ] || fail "no icon in the app"

codesign --verify --deep --strict "$APP" || fail "the app's signature is not valid"
codesign --verify --strict "$APP/Contents/Resources/Wallpapers.saver" || fail "the saver's signature is not valid"

# A Developer ID build: both bundles carry it, from the expected team, with
# the hardened runtime and a timestamp, or Apple's notary service refuses it.
SIGNER=$(codesign -dvv "$APP" 2>&1 | sed -n 's/^Authority=//p' | head -n 1)
case "$SIGNER" in
  "Developer ID Application: "*)
    for bundle in "$APP" "$APP/Contents/Resources/Wallpapers.saver"; do
      info=$(codesign -dvv "$bundle" 2>&1)
      echo "$info" | grep -q "^Authority=$SIGNER\$" || fail "$bundle is not signed by $SIGNER"
      echo "$info" | grep -q '^Timestamp=' || fail "$bundle has no secure timestamp"
      echo "$info" | grep -q 'flags=.*runtime' || fail "$bundle has no hardened runtime"
      [ -z "${MAC_TEAM_ID:-}" ] || echo "$info" | grep -q "^TeamIdentifier=$MAC_TEAM_ID\$" || fail "$bundle is not signed by team $MAC_TEAM_ID"
    done ;;
  "") [ -z "${MAC_NOTARY_KEY:-}" ] || fail "the app is ad-hoc signed, so it can't be notarized" ;;
  *) [ -z "${MAC_NOTARY_KEY:-}" ] || fail "the app is signed by $SIGNER, which can't be notarized (it takes a Developer ID Application)" ;;
esac

# Notarize: Apple scans the zip and issues a ticket, which is stapled to the
# app so Gatekeeper accepts it offline too (SPEC §10.21).
if [ -n "${MAC_NOTARY_KEY:-}" ]; then
  SUBMIT=$(mktemp -d)
  ditto -c -k --sequesterRsrc --keepParent "$APP" "$SUBMIT/Wallpapers.zip"
  echo "mac-release: submitting to Apple's notary service (a few minutes)"
  status=0
  xcrun notarytool submit "$SUBMIT/Wallpapers.zip" --key "$MAC_NOTARY_KEY" --key-id "$MAC_NOTARY_KEY_ID" \
    --issuer "$MAC_NOTARY_ISSUER_ID" --wait --timeout 30m --output-format json > "$SUBMIT/result.json" || status=$?
  id=$(node -p "try { JSON.parse(require('fs').readFileSync(process.argv[1], 'utf8')).id || '' } catch { '' }" "$SUBMIT/result.json")
  verdict=$(node -p "try { JSON.parse(require('fs').readFileSync(process.argv[1], 'utf8')).status || '' } catch { '' }" "$SUBMIT/result.json")
  echo "mac-release: notary submission ${id:-(none)}: ${verdict:-no answer} (exit $status)"
  if [ "$verdict" != Accepted ]; then
    cat "$SUBMIT/result.json" >&2
    [ -z "$id" ] || xcrun notarytool log "$id" --key "$MAC_NOTARY_KEY" --key-id "$MAC_NOTARY_KEY_ID" --issuer "$MAC_NOTARY_ISSUER_ID" >&2 || true
    fail "notarization failed"
  fi
  rm -rf "$SUBMIT"
  xcrun stapler staple "$APP" || fail "stapling the ticket failed"
  NOTE="signed by $SIGNER, notarized"
elif [ -n "$SIGNER" ]; then
  NOTE="signed by $SIGNER, NOT notarized (no MAC_NOTARY_KEY): Gatekeeper will block a downloaded copy"
else
  NOTE="ad-hoc signed, NOT notarized (no Developer ID): Gatekeeper will block a downloaded copy (README)"
fi

rm -f "$ZIP" "$ZIP.sha256"
# ditto keeps the signature, the stapled ticket, symlinks and attributes that
# plain zip can lose.
ditto -c -k --sequesterRsrc --keepParent "$APP" "$ZIP"
(cd dist && shasum -a 256 "wallpapers-mac-$VERSION.zip" > "wallpapers-mac-$VERSION.zip.sha256")

# What a person gets: unzip somewhere else and check it still verifies, and
# a notarized one passes Gatekeeper with its ticket.
CHECK=$(mktemp -d)
ditto -x -k "$ZIP" "$CHECK"
codesign --verify --deep --strict "$CHECK/Wallpapers.app" || fail "the unzipped app's signature is not valid"
if [ -n "${MAC_NOTARY_KEY:-}" ]; then
  xcrun stapler validate "$CHECK/Wallpapers.app" || fail "the unzipped app has no valid ticket"
  spctl --assess --type execute -vv "$CHECK/Wallpapers.app" || fail "Gatekeeper rejects the unzipped app"
fi
rm -rf "$CHECK"

echo "built $ZIP ($(du -h "$ZIP" | cut -f1)), $(cut -d' ' -f1 "$ZIP.sha256")"
echo "mac-release: $NOTE"
