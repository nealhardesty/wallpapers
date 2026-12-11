import Cocoa
import CryptoKit
import WebKit

/// `Wallpapers --selftest` (make mac-test): runs the real app against a
/// throwaway settings store and checks what the app promises. Exit code 0 on
/// success. It puts a wallpaper window behind your desktop icons for about
/// half a minute and never changes your settings or your desktop picture.
@MainActor
final class SelfTest {
    private let desktop: Desktop
    private let settings: SettingsWindow
    private let sync: SaverSync
    private let updater: Updater
    private var failures = 0

    private let localNetwork: LocalNetwork

    init(desktop: Desktop, settings: SettingsWindow, sync: SaverSync, updater: Updater, localNetwork: LocalNetwork) {
        self.localNetwork = localNetwork
        self.desktop = desktop
        self.settings = settings
        self.sync = sync
        self.updater = updater
    }

    private func check(_ name: String, _ ok: Bool, _ detail: String = "") {
        if !ok { failures += 1 }
        print("\(ok ? "PASS" : "FAIL")  \(name)\(detail.isEmpty ? "" : "  (\(detail))")")
    }

    private func js(_ web: WKWebView, _ script: String) async -> Any? {
        try? await web.evaluateJavaScript(script)
    }

    private func pause(_ seconds: Double) async { try? await Task.sleep(nanoseconds: UInt64(seconds * 1e9)) }

    /// The colour of an image at a point (from its top left), drawn at 2×.
    private func pixel(_ image: NSImage, _ at: (CGFloat, CGFloat)) -> NSColor? {
        let scale = 2, wide = Int(image.size.width) * scale, high = Int(image.size.height) * scale
        guard let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: wide, pixelsHigh: high, bitsPerSample: 8, samplesPerPixel: 4,
                                         hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0),
              let context = NSGraphicsContext(bitmapImageRep: rep) else { return nil }
        // The bitmap's context is in pixels: draw the image over all of them.
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = context
        image.draw(in: NSRect(x: 0, y: 0, width: wide, height: high))
        NSGraphicsContext.restoreGraphicsState()
        return rep.colorAt(x: Int(at.0 * CGFloat(scale)), y: Int(at.1 * CGFloat(scale)))
    }

    private func until(_ seconds: Double, _ condition: () async -> Bool) async -> Bool {
        let end = Date().addingTimeInterval(seconds)
        while Date() < end {
            if await condition() { return true }
            await pause(0.25)
        }
        return false
    }

    /// How many sampled pixels differ between two snapshots of the page.
    private func movement(_ web: WKWebView, after delay: Double = 0.7) async -> Int {
        func pixels() async -> NSBitmapImageRep? {
            guard let image = try? await web.takeSnapshot(configuration: WKSnapshotConfiguration()),
                  let tiff = image.tiffRepresentation else { return nil }
            return NSBitmapImageRep(data: tiff)
        }
        guard let a = await pixels() else { return -1 }
        await pause(delay)
        guard let b = await pixels(), a.pixelsWide == b.pixelsWide, a.pixelsHigh == b.pixelsHigh,
              let pa = a.bitmapData, let pb = b.bitmapData else { return -1 }
        var diff = 0, i = 0
        let n = a.pixelsWide * a.pixelsHigh * 4
        while i < n { if pa[i] != pb[i] { diff += 1 }; i += 53 }
        return diff
    }

    func run() async -> Bool {
        print("Wallpapers self-test (settings are a throwaway store)")

        // 1. One window per display, between Apple's wallpaper and Finder's icons.
        check("one desktop window per display", desktop.screens.count == NSScreen.screens.count, "\(desktop.screens.count)")
        let below = Int(CGWindowLevelForKey(.desktopWindow)), above = Int(CGWindowLevelForKey(.desktopIconWindow))
        let level = Desktop.level.rawValue
        check("window level is above the wallpaper and below the icons", level > below && level < above, "\(below) < \(level) < \(above)")
        if let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly], kCGNullWindowID) as? [[String: Any]] {
            let ours = list.filter { ($0[kCGWindowOwnerPID as String] as? Int32) == getpid() && ($0[kCGWindowLayer as String] as? Int) == level }
            check("the window list has our window at that layer", ours.count == desktop.screens.count, "\(ours.count)")
            if let finder = list.first(where: { ($0[kCGWindowOwnerName as String] as? String) == "Finder" && ($0[kCGWindowLayer as String] as? Int) == above }),
               let ourIndex = list.firstIndex(where: { ($0[kCGWindowOwnerPID as String] as? Int32) == getpid() && ($0[kCGWindowLayer as String] as? Int) == level }),
               let finderIndex = list.firstIndex(where: { ($0[kCGWindowNumber as String] as? Int) == (finder[kCGWindowNumber as String] as? Int) }) {
                check("Finder's icon window is in front of ours", finderIndex < ourIndex)
            } else {
                print("SKIP  Finder's icon window isn't on screen")
            }
        }
        guard let web = desktop.screens.first?.web else { print("FAIL  no web view"); return false }

        // 2. The page starts and draws.
        let drew = await until(25) {
            (await self.js(web, "(() => { const f = [...document.querySelectorAll('iframe.stage')].pop(); const d = f && f.contentDocument; return !!(d && d.querySelector('canvas')); })()") as? Bool) == true
        }
        check("the wallpaper draws a canvas (same origin all the way down)", drew)
        await pause(1.5)

        // 3. It animates; 4. hidden pauses it and visible resumes it. Neither can
        // be seen while the screen is locked, asleep or on a screen saver.
        if desktop.power.hiddenEverywhere || !(desktop.screens.first?.visible ?? false) {
            print("SKIP  animation and pause checks: the screen is locked, asleep or covered. Run again with the screen on.")
        } else {
            let moved = await movement(web)
            check("the wallpaper animates", moved > 20, "\(moved) sampled pixels changed")

            _ = await js(web, "WP.power({ hidden: true })")
            await pause(1.2)
            let frozen = await movement(web)
            check("hidden pauses the wallpaper", frozen >= 0 && frozen <= 2, "\(frozen) pixels changed")
            _ = await js(web, "WP.power({ hidden: false })")
            await pause(1.2)
            let resumed = await movement(web)
            check("visible again resumes it", resumed > 20, "\(resumed) pixels changed")

        }

        // 5. The catalog.
        let count = (await js(web, "WP.catalog.filter(e => !e.disabled).length") as? Int) ?? 0
        check("the catalog is there", count > 20, "\(count) wallpapers")

        // 6. The mouse becomes pointer events in the wallpaper.
        _ = await js(web, "(() => { const f = [...document.querySelectorAll('iframe.stage')].pop(); f.contentDocument.addEventListener('pointermove', e => { window.__pm = [e.clientX, e.clientY]; }); })()")
        _ = await js(web, Desktop.pointerScript(types: ["pointermove"], x: 123, y: 45, buttons: 0))
        let arrived = await js(web, "JSON.stringify(window.__pm || null)") as? String
        check("a mouse move reaches the wallpaper as a pointer event", arrived == "[123,45]", arrived ?? "nil")

        // 7. Settings share storage with the desktop, and changes are announced.
        settings.show()
        let settingsReady = await until(15) {
            guard let settingsWeb = self.settings.web else { return false }
            return (await self.js(settingsWeb, "typeof WP !== 'undefined' && !!WP.store && !!WP.panel && WP.panel.isOpen") as? Bool) == true
        }
        check("the settings window opens its panel", settingsReady)
        if let settingsWeb = settings.web {
            _ = await js(web, "window.__events = 0; addEventListener('storage', e => { if (e.key === 'wp:selftest') window.__events++; });")
            _ = await js(settingsWeb, "WP.store.set('wp:selftest', { n: 42 })")
            let seen = await until(4) { (await self.js(web, "(WP.store.get('wp:selftest') || {}).n") as? Int) == 42 }
            check("a setting saved in the settings window is seen by the desktop", seen)
            let announced = await until(4) { ((await self.js(web, "window.__events") as? Int) ?? 0) > 0 }
            check("and announced to it as a storage event", announced)
            _ = await js(settingsWeb, "localStorage.removeItem('wp:selftest')")
        }
        settings.window?.close()
        check("closing settings returns the app to the menu bar", NSApp.activationPolicy() == .accessory)

        // 8. Bing's archive is answered natively (a real fetch: 200, or 503 when offline).
        let status = try? await web.callAsyncJavaScript("const r = await fetch('bing.json'); return r.status;", contentWorld: .page) as? Int
        check("bing.json is answered by the app", status == 200 || status == 503, "HTTP \(status.map(String.init) ?? "none")")

        // 8b. The mirror for the screen saver: settings out as plain data, secrets and the hint left behind.
        let mirrorKeys = "WP.store.set('wp:selftest-mirror', { n: 7 }); localStorage.setItem('wp:jellyfin:auth', 'secret-token'); localStorage.setItem('wp:hinted', 'true');"
        _ = await js(web, mirrorKeys)
        let written = await until(5) { FileManager.default.fileExists(atPath: self.sync.file.path) }
        check("changing a setting writes saver.json", written)
        // The write is debounced, and an earlier one may have made the file: wait for this setting to land in it.
        func read() -> [String: Any]? { (try? Data(contentsOf: sync.file)).flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] } }
        _ = await until(10) { (read()?["storage"] as? [String: String])?["wp:selftest-mirror"] != nil }
        let mirror = read()
        let stored = mirror?["storage"] as? [String: String] ?? [:]
        check("saver.json carries the setting", stored["wp:selftest-mirror"] == "{\"n\":7}", "\(stored["wp:selftest-mirror"] ?? "missing")")
        check("saver.json leaves out sign-in tokens and the first-run hint", stored["wp:jellyfin:auth"] == nil && stored["wp:hinted"] == nil)
        // The tokens go to the saver beside it, for this user's eyes only, and go when signed out.
        let secretsPath = sync.secretsFile.path
        let kept = (try? Data(contentsOf: sync.secretsFile)).flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] }?["storage"] as? [String: String]
        let mode = (try? FileManager.default.attributesOfItem(atPath: secretsPath)[.posixPermissions] as? Int) ?? nil
        check("the sign-in token reaches the saver in a file only this user can read", kept?["wp:jellyfin:auth"] == "secret-token" && mode == 0o600,
              "token \(kept?["wp:jellyfin:auth"] ?? "missing"), mode \(mode.map { String($0, radix: 8) } ?? "none")")
        _ = await js(web, "localStorage.removeItem('wp:jellyfin:auth');")
        check("signing out deletes the saver's token file", await until(10) { !FileManager.default.fileExists(atPath: secretsPath) })
        let entries = mirror?["catalog"] as? [[String: Any]] ?? []
        let picks = Set(entries.filter { $0["pick"] as? Bool == true }.compactMap { $0["id"] as? String })
        check("Random's pool skips blank, Jellyfin and Bing", entries.count > 20 && picks.count > 15 && !picks.contains("blank") && !picks.contains("jellyfin") && !picks.contains("bing"), "\(picks.count) of \(entries.count)")
        sync.choice = "random"; sync.clock = true; sync.rotateMinutes = 15
        _ = await until(10) { (read()?["saver"] as? [String: Any])?["rotateMinutes"] as? Int == 15 }
        let saver = read()?["saver"] as? [String: Any]
        check("the menu's saver choices reach saver.json", saver?["choice"] as? String == "random" && saver?["clock"] as? Bool == true && saver?["rotateMinutes"] as? Int == 15, "\(String(describing: saver))")
        sync.choice = "same"; sync.clock = false; sync.rotateMinutes = 5
        _ = await js(web, "localStorage.removeItem('wp:selftest-mirror'); localStorage.removeItem('wp:jellyfin:auth'); localStorage.removeItem('wp:hinted');")
        try? FileManager.default.removeItem(at: SaverSync.folder)

        // 8c. Installing the screen saver (into a scratch folder, never the real one).
        check("the app carries a screen saver", SaverInstall.state() != .unavailable)
        if SaverInstall.state() != .unavailable {
            check("it starts out not installed", SaverInstall.state() == .notInstalled)
            do { try SaverInstall.install() } catch { print("install failed: \(error)") }
            check("installing it makes it current", SaverInstall.state() == .current)
            let plist = SaverInstall.installed.appendingPathComponent("Contents/Info.plist")
            if let info = NSMutableDictionary(contentsOf: plist) {
                info["WPBuild"] = "stale"
                info.write(to: plist, atomically: true)
            }
            check("an older copy is seen as outdated", SaverInstall.state() == .outdated)
            SaverInstall.updateIfOutdated()
            check("and is replaced at launch", SaverInstall.state() == .current)
            try? FileManager.default.removeItem(at: SaverInstall.directory)
        }

        // 9. The power signals are valid JSON in the page's shape.
        let json = desktop.power.json(windowVisible: true)
        let parsed = (try? JSONSerialization.jsonObject(with: Data(json.utf8))) as? [String: Any]
        check("power state is the JSON WP.power() takes", parsed?["hidden"] is Bool && parsed?["saver"] is Bool && parsed?["thermal"] is String, json)

        // 9b. The menu bar icon: the app's own artwork, as a template the bar tints and in colour.
        let mono = MenuBarIcon.image(.monochrome), colour = MenuBarIcon.image(.colour)
        check("the menu bar icon is menu bar sized, a template in black and white and not in colour",
              mono.size == NSSize(width: 18, height: 18) && colour.size == mono.size && mono.isTemplate && !colour.isTemplate)
        // Points from the top left, in points: outside the pane, in the sky, in the moon.
        let corner = (CGFloat(0.5), CGFloat(0.5)), sky = (CGFloat(9), CGFloat(2.8)), moon = (CGFloat(10.25), CGFloat(7.6))
        if let a = pixel(mono, corner), let b = pixel(mono, sky), let c = pixel(mono, moon) {
            check("in black and white the pane is solid, the corner clear and the moon cut out",
                  a.alphaComponent < 0.1 && b.alphaComponent > 0.9 && b.redComponent < 0.1 && c.alphaComponent < 0.1,
                  "corner \(a.alphaComponent) sky \(b.alphaComponent) moon \(c.alphaComponent)")
        } else { check("in black and white the pane is solid, the corner clear and the moon cut out", false, "no bitmap") }
        if let a = pixel(colour, corner), let b = pixel(colour, sky), let c = pixel(colour, moon) {
            check("in colour the sky is dark blue and the moon pale gold",
                  a.alphaComponent < 0.1 && b.alphaComponent > 0.9 && b.blueComponent > b.redComponent && c.redComponent > 0.9 && c.blueComponent < 0.85,
                  "sky \(b) moon \(c)")
        } else { check("in colour the sky is dark blue and the moon pale gold", false, "no bitmap") }

        // 9c. The update badge: a dot in the lower right, set off by a clear ring; the sky untouched.
        let badged = MenuBarIcon.image(.monochrome, badge: true), badgedColour = MenuBarIcon.image(.colour, badge: true)
        let dot = (CGFloat(14.6), CGFloat(14.6)), ring = (CGFloat(11.2), CGFloat(15.6))
        if let d = pixel(badged, dot), let r = pixel(badged, ring), let k = pixel(badged, sky), let o = pixel(badgedColour, dot) {
            check("the update badge is a dot ringed clear, in amber in colour, and leaves the sky alone",
                  d.alphaComponent > 0.9 && r.alphaComponent < 0.1 && k.alphaComponent > 0.9 && o.redComponent > 0.9 && o.greenComponent > 0.5 && o.blueComponent < 0.3,
                  "dot \(d.alphaComponent) ring \(r.alphaComponent) sky \(k.alphaComponent) colour \(o)")
        } else { check("the update badge is a dot ringed clear, in amber in colour, and leaves the sky alone", false, "no bitmap") }

        // 9d. The updater (SPEC §4.10), offline: the self-test never starts its clock, so it makes no network call.
        await updaterChecks()

        // 9e. Local Network privacy (Jellyfin's Connect): the address read as Jellyfin reads it, what macOS
        // counts as local, and the page's question answered through the bridge (this Mac's address, so no network).
        // audit-allow: made-up addresses in each private range (and outside them), not real hosts
        let ip = ["192.168.1.20", "10.0.0.5", "172.20.0.9", "100.101.102.103"]; let (a, b, c, d) = (ip[0], ip[1], ip[2], ip[3])
        let ends = [a, "nas.local:8920", "http://\(b)/jellyfin", "https://media.example.com", " "].map { LocalNetwork.endpoint($0).map { "\($0.host):\($0.port)" } ?? "nil" }
        check("Connect's probe reads the server as Jellyfin does", ends == ["\(a):8096", "nas.local:8920", "\(b):80", "media.example.com:443", "nil"], ends.joined(separator: " "))
        check("only LAN addresses are asked about", [a, b, c, "nas.local", "jellyfin"].allSatisfy(LocalNetwork.isLocal)
              && ![d, "127.0.0.1", "localhost", "8.8.8.8", "media.example.com"].contains(where: LocalNetwork.isLocal))
        if let web = desktop.screens.first?.web {
            localNetwork.showsDialog = false
            _ = await js(web, "window.__lnAnswer = null; WP.localNetworkAnswered = ok => { window.__lnAnswer = ok; }; WP.store.set('wp:jellyfin', Object.assign({}, WP.store.get('wp:jellyfin'), { server: '127.0.0.1:8096' })); WallpapersApp.askLocalNetwork();")
            let answered = await until(5) { await self.js(web, "window.__lnAnswer") as? Bool == true }
            let accent = await js(web, "typeof WallpapersApp.setAccent") as? String
            check("the page's local-network question reaches the app and is answered", answered && localNetwork.lastAnswer == .notLocal && accent == "function",
                  "\(localNetwork.lastAnswer.map { "\($0)" } ?? "no answer")")
        }

        // 10. The lock-screen still renders at the display's pixel size.
        if let screen = desktop.screens.first, let url = await Still.render(screen),
           let rep = NSBitmapImageRep(data: (try? Data(contentsOf: url)) ?? Data()) {
            let scale = NSScreen.screens.first(where: { Desktop.displayID($0) == screen.displayID })?.backingScaleFactor ?? 1
            let expected = Int(screen.window.frame.width * scale)
            check("the lock-screen still renders at native size", abs(rep.pixelsWide - expected) <= 2, "\(rep.pixelsWide)×\(rep.pixelsHigh)")
            try? FileManager.default.removeItem(at: url)
        } else {
            check("the lock-screen still renders at native size", false, "no image")
        }

        print(failures == 0 ? "All checks passed." : "\(failures) check(s) failed.")
        return failures == 0
    }

    /// The feed, the signature (one made by Node, as CI makes them), the staging folder, and a whole install on a
    /// scratch copy of this very app: zipped, signed with a throwaway key, unpacked, its code signature checked
    /// against this copy's team, and swapped in place; a tampered zip refused.
    private func updaterChecks() async {
        check("the updater asks the homepage's GitHub releases",
              Updater.apiURL("https://github.com/owner/repo")?.absoluteString == "https://api.github.com/repos/owner/repo/releases/latest"
              && Updater.apiURL("https://example.com/owner/repo") == nil && Updater.apiURL("https://github.com/owner") == nil)
        check("the updater's build carries a homepage and key and is idle", updater.supported && updater.phase == .idle && !updater.waiting, updater.status())
        check("versions compare by number", Updater.newer("0.37.0", than: "0.36.12") && Updater.newer("1.0.0", than: "0.99.99")
              && !Updater.newer("0.36.5", than: "0.36.5") && !Updater.newer("0.36.4", than: "0.36.5") && !Updater.newer("nightly", than: "0.1.0"))

        func release(_ tag: String = "v0.37.0", draft: Bool = false, size: Int = 26_000_000, drop: String? = nil) -> Data {
            let names: [String] = ["wallpapers-mac-0.37.0.zip", "wallpapers-mac-0.37.0.zip.sig", "wallpapers-windows-0.37.0.zip"].filter { $0 != drop }
            let assets = names.map { ["name": $0, "size": size, "browser_download_url": "https://github.com/owner/repo/releases/download/\(tag)/\($0)"] as [String: Any] }
            return try! JSONSerialization.data(withJSONObject: ["tag_name": tag, "html_url": "https://github.com/owner/repo/releases/tag/\(tag)",
                                                                "draft": draft, "prerelease": false, "assets": assets])
        }
        let parsed = Updater.parse(release(), platform: "mac")
        check("the feed gives this platform's zip and signature, and refuses drafts, odd tags and missing signatures",
              parsed?.version == "0.37.0" && parsed?.zip.lastPathComponent == "wallpapers-mac-0.37.0.zip" && parsed?.sig.lastPathComponent == "wallpapers-mac-0.37.0.zip.sig"
              && Updater.parse(release(draft: true), platform: "mac") == nil && Updater.parse(release("nightly"), platform: "mac") == nil
              && Updater.parse(release(drop: "wallpapers-mac-0.37.0.zip.sig"), platform: "mac") == nil
              && Updater.parse(release(size: 0), platform: "mac") == nil && Updater.parse(Data("<html>".utf8), platform: "mac") == nil)

        // windows/Wallpapers.Tests/Fixtures/update-signature.json: signed by Node with a throwaway key.
        let scratch = FileManager.default.temporaryDirectory.appendingPathComponent("wallpapers-update-\(getpid())")
        try? FileManager.default.createDirectory(at: scratch, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: scratch) }
        let nodeFile = scratch.appendingPathComponent("node.bin")
        try? Data(base64Encoded: "V2FsbHBhcGVycyB1cGRhdGUgZml4dHVyZTogYSBzdGFuZC1pbiBmb3IgYSByZWxlYXNlIHppcC4K")!.write(to: nodeFile)
        let nodeKey = Updater.publicKey("MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEN0o67gs8tvdc1M5HGByIipW4JHe+ChnlTBJ/tN5KoIFEvfiB5gQmbrA/9WCneCOKYKJpv1oGsK4Mih11Z/nyAQ==")
        let nodeSig = "MEQCIBm7st++zd20nOcAbRkwnSjpPSJnqX63SLB2tip3XtXzAiB93iOHOt9zVhgD6L8pYgrMUTdvDWchzDoCnMj11E8GcQ=="
        check("a signature made by Node verifies, and fails once the file changes",
              nodeKey != nil && Updater.verify(zip: nodeFile, signature: nodeSig, key: nodeKey!)
              && { try? Data("changed".utf8).write(to: nodeFile); return !Updater.verify(zip: nodeFile, signature: nodeSig, key: nodeKey!) }())

        let key = P256.Signing.PrivateKey()
        func sign(_ file: URL) { try? (try! key.signature(for: Data(contentsOf: file))).derRepresentation.base64EncodedString().write(to: file.appendingPathExtension("sig"), atomically: true, encoding: .utf8) }
        let staging = scratch.appendingPathComponent("Updates")
        for (version, good) in [("0.0.1", true), ("98.0.0", true), ("99.0.0", true), ("99.1.0", false)] {
            let zip = Updater.zipURL(staging, version)
            try? FileManager.default.createDirectory(at: zip.deletingLastPathComponent(), withIntermediateDirectories: true)
            try? Data("zip \(version)".utf8).write(to: zip)
            sign(zip)
            if !good { try? Data("tampered".utf8).write(to: zip) }
        }
        try? FileManager.default.createDirectory(at: staging.appendingPathComponent("junk"), withIntermediateDirectories: true)
        let kept = Updater.tidy(staging, running: updater.running, key: key.publicKey)
        let left = (try? FileManager.default.contentsOfDirectory(atPath: staging.path)) ?? []
        check("staging keeps only the newest verified download", kept == "99.0.0" && left == ["99.0.0"], "\(kept ?? "none"); left \(left)")

        // A whole install on a scratch copy of this app.
        let target = scratch.appendingPathComponent("Installed/Wallpapers.app")
        let zip = Updater.zipURL(staging, updater.running)
        try? FileManager.default.createDirectory(at: target.deletingLastPathComponent(), withIntermediateDirectories: true)
        try? FileManager.default.createDirectory(at: zip.deletingLastPathComponent(), withIntermediateDirectories: true)
        let made = run("/usr/bin/ditto", Bundle.main.bundleURL.path, target.path) && run("/usr/bin/ditto", "-c", "-k", "--keepParent", Bundle.main.bundleURL.path, zip.path)
        sign(zip)
        let start = Date()
        do {
            let marker = target.appendingPathComponent("Contents/old-copy")
            try Data().write(to: marker)
            let app = try await Task.detached { [running = updater.running] in
                try Updater.unpack(zip: zip, key: key.publicKey, version: running, near: target)
            }.value
            try Updater.replace(target, with: app)
            try Updater.checkSignature(target, team: Updater.team(of: nil))
            check("an update unpacks, passes the code-signature check and swaps the bundle in place",
                  made && !FileManager.default.fileExists(atPath: marker.path) && FileManager.default.fileExists(atPath: target.appendingPathComponent("Contents/MacOS/Wallpapers").path),
                  String(format: "team %@, %.1f s", Updater.team(of: nil) ?? "ad-hoc", Date().timeIntervalSince(start)))
        } catch {
            check("an update unpacks, passes the code-signature check and swaps the bundle in place", false, error.localizedDescription)
        }
        var refused = ""
        do {
            let handle = try FileHandle(forWritingTo: zip)
            handle.seekToEndOfFile()
            handle.write(Data("x".utf8))
            try handle.close()
            _ = try Updater.unpack(zip: zip, key: key.publicKey, version: updater.running, near: target)
        } catch { refused = error.localizedDescription }
        check("a tampered update is refused before it is unpacked", refused.contains("no longer verifies"), refused)
        let wrongVersion: String
        do { sign(zip); _ = try Updater.unpack(zip: zip, key: key.publicKey, version: "99.0.0", near: target); wrongVersion = "" }
        catch { wrongVersion = error.localizedDescription }
        check("an update holding another version is refused", wrongVersion.contains("something else") || wrongVersion.contains("didn't unpack"), wrongVersion)
    }

    private func run(_ tool: String, _ args: String...) -> Bool {
        let process = Process()
        process.executableURL = URL(fileURLWithPath: tool)
        process.arguments = args
        guard (try? process.run()) != nil else { return false }
        process.waitUntilExit()
        return process.terminationStatus == 0
    }
}
