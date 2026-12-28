# wallpapers: every task the project needs is a target here. Run `make` to list them.

.DEFAULT_GOAL := help
PORT ?= 8000

# Android: the SDK where Android Studio puts it, and its bundled JDK unless
# JAVA_HOME says otherwise. CI sets both.
ANDROID_HOME ?= $(HOME)/Library/Android/sdk
JAVA_HOME ?= $(shell /usr/libexec/java_home 2>/dev/null || echo "/Applications/Android Studio.app/Contents/jbr/Contents/Home")
export ANDROID_HOME JAVA_HOME
ADB ?= $(ANDROID_HOME)/platform-tools/adb
AVD ?= $(firstword $(shell $(ANDROID_HOME)/emulator/emulator -list-avds 2>/dev/null))
GRADLE = cd android && ./gradlew --quiet
APP = com.roadwaffle.wallpapers
DOTNET ?= $(shell command -v dotnet 2>/dev/null || echo $(HOME)/.dotnet/dotnet)
DOTNET_FOUND := $(shell command -v $(DOTNET) 2>/dev/null)
export DOTNET

.PHONY: help first-light-data kotoba-data wayfarer-sight wayfarer-gait wayfarer-models wayfarer-budget hooks open serve serve-http serve-https cert bing-json thumbnails ski-filmstrip world-land world-atlas icons screenshots extension-tools extension site android-build android-install android-logcat android-emulator android-release android-keystore android-bench jellyfin-media jellyfin-fixtures jellyfin-dev jellyfin-stop jellyfin-mock mac-build mac-run mac-dev mac-test mac-install mac-uninstall mac-release mac-saver-test mac-saver-live mac-saver-log win-build win-release win-sign win-sign-tools win-unit win-ci win-run win-dev win-reload win-test win-test-zip win-install win-uninstall win-saver win-log update-key release-sign docker-build docker-run lint audit audit-staged audit-history test smoke smoke-clock smoke-player smoke-live deploy bench bench-clock ci clean

help: ## List every target
	@awk 'BEGIN {FS = ":.*## "} /^[a-zA-Z0-9_-]+:.*## / {printf "  \033[36m%-17s\033[0m %s\n", $$1, $$2}' $(MAKEFILE_LIST)

hooks: ## Install git hooks: audit on commit, commit message and push
	git config core.hooksPath .githooks
	@echo "hooks installed from .githooks/"

open: ## Open web/index.html in the default browser, or bring its tab forward if it's already open (macOS: Chrome, Safari; PAGE='?w=harvest' for a wallpaper)
	@node tools/open.mjs '$(PAGE)'

serve-http: ## Serve web/ at http://localhost:8000 (PORT=, HOST=0.0.0.0 for the LAN)
	@PORT=$(PORT) node tools/serve.mjs

serve-https: ## Serve web/ over https at https://localhost:8443, making a self-signed cert if needed
	@PORT=$(or $(HTTPS_PORT),8443) HOST=0.0.0.0 node tools/serve.mjs --https

serve: serve-https ## The same as serve-https

cert: ## Make a fresh self-signed dev certificate in .cert/ (localhost + LAN addresses)
	@node tools/serve.mjs --cert-only

bing-json: ## Fetch Bing's last eight images of the day into web/bing.json (for served pages)
	@node tools/bing.mjs

thumbnails: ## Regenerate the panel's wallpaper thumbnails (committed; review the changes)
	@node tools/thumbnails.mjs

ski-filmstrip: ## Fresh Tracks on one sheet: a turn, stop or jump as a row of frames over plots of the rider's numbers, in dist/ (ARGS="--scene=jump --view=side"; needs Chrome)
	@node tools/ski-filmstrip.mjs $(ARGS)

world-land: ## Regenerate World Clock's coastline from Natural Earth's 1:110m land (downloads it; LAND=<file> to use a copy; committed)
	@node tools/world-land.mjs $(LAND)

world-atlas: ## Regenerate World Clock's borders, provinces and city labels from Natural Earth (downloads it; ATLAS=<folder> to use copies; committed)
	@node tools/world-atlas.mjs $(ATLAS)

first-light-data: ## Regenerate First Light's time zone grid and city lights from Natural Earth (downloads them; NE=<folder> to use copies; committed)
	@node tools/first-light-data.mjs $(NE)

kotoba-data: ## Regenerate Kotoba's JLPT decks from the open word and kanji lists (downloads them; KOTOBA=<folder> to use copies; committed)
	@node tools/kotoba-data.mjs $(KOTOBA)

icons: ## Render web/icons/icon.svg to the extension's and web app's PNGs (committed)
	@node tools/icons.mjs

screenshots: ## Render the README's screenshots into docs/ (committed; review the changes)
	@node tools/screenshots.mjs

extension-tools: ## Install zip, which extension needs, if it's missing (Debian, Ubuntu and WSL: through apt and sudo)
	@command -v zip >/dev/null || { command -v apt-get >/dev/null || { echo "extension-tools: install zip, then try again" >&2; exit 1; }; sudo apt-get update -qq && sudo apt-get install -y -qq zip; }

extension: extension-tools ## Build the Chrome extension: dist/extension/ (load unpacked) and a zip
	@node tools/build.mjs extension

site: ## Build the GitHub Pages site in dist/site/, with a fresh bing.json
	@node tools/build.mjs site

android-build: ## Build the Android debug APK (android/app/build/outputs/apk/debug/)
	$(GRADLE) assembleDebug
	@echo "android: android/app/build/outputs/apk/debug/app-debug.apk"

android-install: android-build ## Install the debug APK on the connected device or emulator and open it
	$(ADB) install -r android/app/build/outputs/apk/debug/app-debug.apk
	$(ADB) shell am start -n $(APP)/.SettingsActivity

android-logcat: ## Follow the app's log, including the page's console
	$(ADB) logcat -v brief 'Wallpapers:V' 'chromium:W' '*:S'

android-emulator: ## Boot the first Android emulator in the background (AVD= to pick one, EMULATOR_FLAGS=-no-window)
	@test -n "$(AVD)" || { echo "no emulator: make one in Android Studio's Device Manager"; exit 1; }
	@$(ANDROID_HOME)/emulator/emulator -avd "$(AVD)" -no-snapshot-save -no-boot-anim $(EMULATOR_FLAGS) >/dev/null 2>&1 &
	@$(ADB) wait-for-device shell 'while [ "$$(getprop sys.boot_completed)" != 1 ]; do sleep 1; done'
	@echo "android: $(AVD) is up"

android-release: ## Build the signed release APK into dist/ (needs WALLPAPERS_KEYSTORE and friends; see README)
	@test -n "$$WALLPAPERS_KEYSTORE" || { echo "android-release: set WALLPAPERS_KEYSTORE, WALLPAPERS_KEYSTORE_PASSWORD, WALLPAPERS_KEY_ALIAS, WALLPAPERS_KEY_PASSWORD"; exit 1; }
	$(GRADLE) assembleRelease
	@mkdir -p dist
	@cp android/app/build/outputs/apk/release/app-release.apk dist/wallpapers-$$(node -p "require('./web/manifest.json').version").apk
	@echo "android: dist/wallpapers-$$(node -p "require('./web/manifest.json').version").apk"

KEYSTORE ?= $(HOME)/.wallpapers-release.jks
android-keystore: ## Make the release signing key, outside the repo (KEYSTORE=, default ~/.wallpapers-release.jks); once, ever
	@test ! -e "$(KEYSTORE)" || { echo "$(KEYSTORE) exists; it signs every release, so it's never replaced"; exit 1; }
	"$(JAVA_HOME)/bin/keytool" -genkeypair -v -keystore "$(KEYSTORE)" -alias wallpapers -keyalg RSA -keysize 4096 -validity 36500 -dname "CN=Wallpapers"
	@echo "\nBack it up somewhere safe: losing it means users must uninstall to update."
	@echo "For CI: gh secret set WALLPAPERS_KEYSTORE_BASE64 < <(base64 -i \"$(KEYSTORE)\"), and set WALLPAPERS_KEYSTORE_PASSWORD, WALLPAPERS_KEY_ALIAS (wallpapers), WALLPAPERS_KEY_PASSWORD"

mac-build: ## Build the macOS app: dist/mac/Wallpapers.app (ARCHS="arm64 x86_64" for a universal build)
	@mac/build.sh

mac-run: mac-build ## Build and start the macOS app: the wallpaper goes behind your desktop icons, a menu bar item controls it
	@pkill -x Wallpapers 2>/dev/null || true
	@open dist/mac/Wallpapers.app

mac-dev: mac-build ## Run the macOS app straight from this checkout's web/ (edit, then switch wallpapers or relaunch to see it)
	@pkill -x Wallpapers 2>/dev/null || true
	@WP_WEB_ROOT="$(CURDIR)/web" WP_DEBUG=1 dist/mac/Wallpapers.app/Contents/MacOS/Wallpapers

mac-test: mac-build ## Run the macOS app's self-test against a throwaway settings store (about 30 s; shows a wallpaper behind your icons)
	@pkill -x Wallpapers 2>/dev/null || true
	@dist/mac/Wallpapers.app/Contents/MacOS/Wallpapers --selftest 2>/dev/null

mac-release: ## Build the universal macOS app and zip it: dist/wallpapers-mac-<version>.zip and .sha256 (ad-hoc; MAC_SIGN_IDENTITY= or MAC_SIGN=auto signs, MAC_NOTARY_KEY*= notarizes)
	@mac/release.sh

mac-install: mac-build ## Install the macOS app into ~/Applications (MAC_SIGN=auto signs with your Developer ID)
	@mkdir -p $(HOME)/Applications
	@rm -rf $(HOME)/Applications/Wallpapers.app
	@cp -R dist/mac/Wallpapers.app $(HOME)/Applications/
	@echo "installed ~/Applications/Wallpapers.app"

mac-uninstall: ## Stop and remove the macOS app (its settings stay in ~/Library/WebKit/com.roadwaffle.wallpapers.mac)
	@pkill -x Wallpapers 2>/dev/null || true
	@rm -rf $(HOME)/Applications/Wallpapers.app
	@echo "removed"

mac-saver-test: mac-build ## Load the built screen saver outside Apple's host and check its settings, choices, displays, clock and watchdog (about 1 min; shows a window)
	@swiftc -O -swift-version 5 mac/SaverHarness/main.swift -framework Cocoa -framework ScreenSaver -o dist/mac/SaverHarness
	@dist/mac/SaverHarness dist/mac/Wallpapers.saver 2>/dev/null

mac-saver-live: ## Run the installed screen saver in Apple's real host for a few seconds and read its log (needs it chosen in System Settings; shows the saver)
	@mac/saver-live.sh

mac-saver-log: ## Show the screen saver's own log (it writes inside the host's sandbox)
	@tail -40 "$(HOME)/Library/Containers/com.apple.ScreenSaver.Engine.legacyScreenSaver/Data/wallpapers-saver.log"

update-key: ## Make the desktop updaters' signing key, once ever: the private half outside the repo (KEY=, default ~/.wallpapers-update-key.pem; store it as the WALLPAPERS_UPDATE_KEY secret), the public half in tools/update-key.pem
	@node tools/update-sign.mjs keygen "$${KEY:-$$HOME/.wallpapers-update-key.pem}"

release-sign: ## Sign dist/'s Mac and Windows zips for the updaters (needs WALLPAPERS_UPDATE_KEY, the PEM text), then verify them against tools/update-key.pem
	@set -e; zips=$$(ls dist/wallpapers-mac-*.zip dist/wallpapers-windows-*.zip 2>/dev/null || true); \
	  [ -n "$$zips" ] || { echo "release-sign: no desktop zips in dist/ (make mac-release, win-release)" >&2; exit 1; }; \
	  node tools/update-sign.mjs sign $$zips; node tools/update-sign.mjs verify $$zips

win-build: ## Build the Windows app: dist/win/Wallpapers.exe (self-contained) and web/ beside it; cross-compiles in WSL or Linux (needs the .NET 10 SDK)
	@windows/build.sh

win-release: ## Build the Windows app and zip it: dist/wallpapers-windows-<version>.zip and .sha256 (signed when the WALLPAPERS_SIGN_* variables are set, else unsigned; cross-compiles in WSL or Linux)
	@DOTNET="$(DOTNET)" windows/release.sh

win-sign: ## Sign dist/win/Wallpapers.exe with Azure Trusted Signing (needs the WALLPAPERS_SIGN_* variables; prints "unsigned" without them)
	@windows/sign.sh dist/win/Wallpapers.exe

win-sign-tools: ## Install osslsigncode, which win-release needs to verify a signed exe (Debian/Ubuntu, through apt and sudo; CI runs it before a signed release)
	@command -v osslsigncode >/dev/null || { sudo apt-get update -qq && sudo apt-get install -y -qq osslsigncode; }
	@osslsigncode --version | head -n 1

win-unit: ## Run the Windows app's unit tests (windows/Wallpapers.Tests, no Windows needed)
	@cd windows && $(DOTNET) test --project Wallpapers.Tests

win-ci: ## The Windows unit tests as make ci runs them: skipped when dotnet isn't installed
ifneq ($(DOTNET_FOUND),)
	@$(MAKE) --no-print-directory win-unit
else
	@echo "win-unit: skipped (no dotnet; see README)"
endif

win-run: ## Build the Windows app and start it on the Windows side from WSL (your normal settings)
	@BUILD=1 windows/run.sh run

win-dev: ## Run the Windows app straight from this checkout's web/, with its own settings and DevTools (Reload Wallpapers in the tray after an edit)
	@BUILD=1 windows/run.sh dev

win-reload: ## Reload the running Windows app's pages after a web/ edit (the win-dev one; FLAVOR=run for the normal one)
	@windows/run.sh reload $(or $(FLAVOR),dev)

win-test: ## Run the Windows app's self-test against a throwaway settings store: layer, pause, coverage, power, the pointer, monitors, performance, Explorer restart, the saver, install, cleanup (shows a wallpaper behind your icons)
	@BUILD=1 windows/run.sh test

win-test-zip: ## Self-test the app inside dist/wallpapers-windows-<version>.zip (the zip CI ships; needs Windows: Git Bash or WSL)
	@zip="dist/wallpapers-windows-$$(node -p "require('./web/manifest.json').version").zip"; \
	[ -f "$$zip" ] || { echo "win-test-zip: no $$zip (make win-release, or download CI's wallpapers-windows artifact into dist/)" >&2; exit 1; }; \
	rm -rf dist/win-zip && mkdir -p dist/win-zip; \
	if command -v unzip >/dev/null; then unzip -q "$$zip" -d dist/win-zip; \
	else powershell.exe -NoProfile -Command "Expand-Archive -LiteralPath '$$zip' -DestinationPath 'dist/win-zip'"; fi; \
	DIST=dist/win-zip/Wallpapers windows/run.sh test

win-install: ## Build the Windows app and install it for this Windows user (%LOCALAPPDATA%\Programs\Wallpapers, Start menu, Settings → Apps, Start with Windows); quits a running copy first
	@BUILD=1 windows/run.sh install

win-uninstall: ## Remove the installed Windows app and its Start menu, Run and Apps entries; settings stay (DELETE_SETTINGS=1 removes them too)
	@windows/run.sh uninstall

win-saver: ## Run the built Windows screen saver full screen (/s) until you press a key or move the mouse, then show its log
	@BUILD=1 windows/run.sh saver

win-log: ## Show the Windows app's log (FLAVOR=dev or test for those, saver for the screen saver's; FOLLOW=1 to follow)
	@windows/run.sh log $(or $(FLAVOR),run)

bench: ## Every wallpaper at every tier on a simulated phone (4× slower CPU): budgets, bench/results.json, the ⚡ badges (SPEC §4.8)
	node tools/bench.mjs

bench-clock: ## Just the clock overlay's cost: a bouncing clock with seconds against none (SPEC §4.9)
	@node tools/bench.mjs clock

wayfarer-sight: ## Wayfarer: how often a wild animal is plainly in the follow camera's picture, by country and setting (SPEC §10.38)
	node tools/wayfarer/sight.mjs

wayfarer-gait: ## Wayfarer: how the four-legged things walk, trot and gallop, and the cat on the shoulder, as a sheet of frames in dist/ (ARGS="--kinds=stag,cat"; no browser)
	@node tools/wayfarer/gait.mjs $(ARGS)

wayfarer-models: ## Wayfarer: every tree and some houses at each level of detail, with their triangles, as a sheet in dist/ (ARGS="--trees=oak,fir"; no browser)
	@node tools/wayfarer/models.mjs $(ARGS)

wayfarer-budget: ## Wayfarer: triangles a frame on each tier in a forest, a village and a grand city, from behind and from an orbit (ARGS="--tiers=high"; needs Chrome)
	@node tools/wayfarer/budget.mjs $(ARGS)

android-bench: ## Each wallpaper at each tier on the connected device: frame times and battery (SPEC §4.8)
	@ADB="$(ADB)" node tools/android-bench.mjs

jellyfin-media: ## Generate made-up test videos and subtitles for the dev Jellyfin into .jellyfin/media/ (needs ffmpeg)
	@node tools/jellyfin-media.mjs

jellyfin-fixtures: ## Regenerate the smoke run's tiny Jellyfin clip and backdrop in tools/fixtures/jellyfin/ (committed)
	@node tools/jellyfin-media.mjs --fixture

jellyfin-dev: ## Run a throwaway Jellyfin in Docker at http://localhost:8096 on .jellyfin/media/, set up on first start
	@node tools/jellyfin-dev.mjs up

jellyfin-stop: ## Stop and remove the dev Jellyfin container (.jellyfin/ is kept)
	@node tools/jellyfin-dev.mjs down

jellyfin-mock: ## Serve the smoke run's fixture Jellyfin API at http://localhost:8097, for working without Docker
	@node tools/jellyfin-mock.mjs

docker-build: ## Build the container image (wallpapers:latest)
	docker build -t wallpapers .

docker-run: ## Run the container at http://localhost:8000 (PORT= to change)
	docker run --rm -it --read-only -p $(PORT):8000 --name wallpapers wallpapers

# ESLint, the only npm package here, and only for development: nothing in web/ uses it.
node_modules: package-lock.json
	@npm ci --no-fund --no-audit --loglevel=error || { rm -rf node_modules; exit 1; }
	@touch node_modules

lint: node_modules ## Check every script for syntax and unused code (ESLint), and parse every JSON file
	@node tools/lint.mjs

audit: ## Scan the working tree for anything private
	@node tools/audit.mjs --tree

audit-staged: ## Scan only what is staged for commit
	@node tools/audit.mjs --staged

audit-history: ## Scan every blob ever committed
	@node tools/audit.mjs --history

test: ## Run the unit tests
	@node --test 'tools/tests/*.test.mjs'

smoke: extension ## Boot every wallpaper in headless Chrome (needs Chrome; CHROME_PATH to override)
	@node tools/smoke.mjs

smoke-clock: ## Just the clock overlay's checks in headless Chrome (SPEC §4.9)
	@node tools/smoke.mjs clock

smoke-player: ## Just the player's checks in headless Chrome: panel, keys, corner holds
	@node tools/smoke.mjs player

deploy: ## Deploy master to GitHub Pages now, skipping make ci (runs .github/workflows/deploy.yml; needs gh)
	gh workflow run deploy.yml --ref master
	@echo "deploy: started; gh run watch to follow it"

smoke-live: ## Run the stage and player smoke suites against the deployed site, with real network (SMOKE_URL= to pick another)
	@SMOKE_URL=$(or $(SMOKE_URL),https://nealhardesty.github.io/wallpapers) node tools/smoke.mjs

ci: lint audit audit-history test win-ci smoke ## Everything CI's main job runs: lint, audits, unit tests, smoke (and win-unit when dotnet is installed)

clean: ## Remove build output
	rm -rf dist android/build android/app/build
