import Cocoa
import CryptoKit
import Security

/// Keeps the app up to date (SPEC §4.10): about once a day it asks GitHub for the latest release, downloads a
/// newer one's zip and signature in the background, and verifies the signature against the key `build.sh`
/// stamped in. Nothing is installed until the person picks Install Update from the menu bar item; then it checks
/// the unpacked app's code signature (same identifier, and the same Developer ID team as this copy), swaps the
/// bundle in place and relaunches. A copy it can't replace (a read-only folder, or run from Downloads under App
/// Translocation) says a newer one is out and links to it.
@MainActor
final class Updater {
    enum Phase { case idle, checking, downloading, ready, available, installing }

    struct Release: Equatable { let version: String, page: URL, zip: URL, sig: URL, size: Int64 }

    nonisolated static let maxZip: Int64 = 300 * 1024 * 1024
    nonisolated static let every: TimeInterval = 24 * 3600
    nonisolated static let identifier = "com.roadwaffle.wallpapers.mac"

    private(set) var phase = Phase.idle
    /// The newer version: ready (downloaded and verified) or available (only a link).
    private(set) var version: String?
    private(set) var page: URL?
    /// Why the last check, download or install didn't work.
    private(set) var problem: String?
    var onChange: (() -> Void)?

    let running = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0.0.0"
    private let api = Updater.apiURL(Bundle.main.object(forInfoDictionaryKey: "WPHomepage") as? String)
    private let key = Updater.publicKey(Bundle.main.object(forInfoDictionaryKey: "WPUpdateKey") as? String)
    /// Tests point it at a scratch folder.
    var folder = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Application Support/Wallpapers/Updates")
    private var timer: Timer?

    /// This build can check: a homepage, a key, and not `make mac-dev` (WP_WEB_ROOT).
    var supported: Bool { api != nil && key != nil && ProcessInfo.processInfo.environment["WP_WEB_ROOT"] == nil }
    var waiting: Bool { phase == .ready || phase == .available }

    var enabled: Bool {
        get { UserDefaults.standard.object(forKey: "checkForUpdates") as? Bool ?? true }
        set {
            UserDefaults.standard.set(newValue, forKey: "checkForUpdates")
            log("update: check automatically \(newValue ? "on" : "off")")
            changed()
            if newValue, due() { Task { await check() } }
        }
    }

    private var lastChecked: Date? {
        get { UserDefaults.standard.object(forKey: "updateCheckedAt") as? Date }
        set { UserDefaults.standard.set(newValue, forKey: "updateCheckedAt") }
    }

    /// Never checked, a day gone, or a last check in the future (the clock moved back).
    func due(now: Date = Date()) -> Bool {
        guard enabled, let last = lastChecked else { return enabled }
        return now.timeIntervalSince(last) >= Updater.every || last > now
    }

    /// Picks up a download left from an earlier run (verified again), clears installed ones, and starts the clock:
    /// a first look a minute after launch, then hourly ticks that check once a day.
    func start() {
        guard supported, let key else { log("update: off in this build"); return }
        let folder = folder, running = running
        Task {
            let found = await Task.detached { Updater.tidy(folder, running: running, key: key) }.value
            if let found, self.canInstall {
                self.version = found
                self.set(.ready)
                log("update: \(found) downloaded earlier, ready to install")
            }
        }
        timer = Timer.scheduledTimer(withTimeInterval: 60, repeats: false) { [weak self] _ in
            Task { @MainActor in
                guard let self else { return }
                if self.due() { await self.check() }
                self.timer = Timer.scheduledTimer(withTimeInterval: 3600, repeats: true) { [weak self] _ in
                    Task { @MainActor in if let self, self.due() { await self.check() } }
                }
            }
        }
    }

    /// Where this copy runs from can be replaced: writable, and not a translocated copy from Downloads.
    var canInstall: Bool {
        let app = Bundle.main.bundleURL
        return !app.path.contains("/AppTranslocation/") && FileManager.default.isWritableFile(atPath: app.deletingLastPathComponent().path)
    }

    // MARK: Checking and downloading

    func check(manual: Bool = false) async {
        guard supported, let api, let key, ![.checking, .downloading, .installing].contains(phase) else { return }
        let before = phase
        problem = nil
        set(.checking)
        do {
            let json = try await fetch(api, accept: "application/vnd.github+json")
            lastChecked = Date()
            guard let release = Updater.parse(json, platform: "mac"), Updater.newer(release.version, than: running) else {
                log("update: up to date (\(running))\(manual ? " (asked)" : "")")
                version = nil
                set(.idle)
                return
            }
            version = release.version
            page = release.page
            let zip = Updater.zipURL(folder, release.version)
            if before == .ready, FileManager.default.fileExists(atPath: zip.path) { set(.ready); return }
            guard canInstall else {
                log("update: \(release.version) is out; this copy can't be replaced, so only a link")
                set(.available)
                return
            }
            set(.downloading)
            try await download(release, key: key)
            log("update: \(release.version) downloaded and verified, ready to install")
            set(.ready)
        } catch {
            problem = error.localizedDescription
            log("update: \(problem!)")
            set(before == .ready || before == .available ? before : .idle)
        }
    }

    private lazy var session: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.timeoutIntervalForRequest = 30
        // GitHub's API wants a User-Agent; ours names the app and its version, nothing about the person.
        config.httpAdditionalHeaders = ["User-Agent": "Wallpapers/\(running)"]
        return URLSession(configuration: config)
    }()

    private func fetch(_ url: URL, accept: String? = nil) async throws -> Data {
        var request = URLRequest(url: url)
        if let accept { request.setValue(accept, forHTTPHeaderField: "Accept") }
        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse, http.statusCode == 200 else {
            throw Failure("GitHub answered \((response as? HTTPURLResponse)?.statusCode ?? 0)")
        }
        return data
    }

    /// The signature, then the zip; kept only when it verifies, so a half or forged download never looks ready.
    private func download(_ release: Release, key: P256.Signing.PublicKey) async throws {
        let dir = folder.appendingPathComponent(release.version)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let sig = try await fetch(release.sig)
        let (temp, response) = try await session.download(from: release.zip)
        defer { try? FileManager.default.removeItem(at: temp) }
        guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw Failure("the download failed") }
        let size = (try? FileManager.default.attributesOfItem(atPath: temp.path)[.size] as? Int64) ?? 0
        guard size > 0, size <= Updater.maxZip else { throw Failure("the download is the wrong size") }
        let zip = Updater.zipURL(folder, release.version)
        try sig.write(to: zip.appendingPathExtension("sig"))
        let ok = await Task.detached { Updater.verify(zip: temp, signature: String(decoding: sig, as: UTF8.self), key: key) }.value
        guard ok else {
            try? FileManager.default.removeItem(at: dir)
            throw Failure("the \(release.version) download isn't signed by this project's key; not kept")
        }
        try? FileManager.default.removeItem(at: zip)
        try FileManager.default.moveItem(at: temp, to: zip)
    }

    // MARK: Installing

    /// Install Update: verify, unpack, check the code signature, swap the bundle, relaunch.
    func install() {
        guard phase == .ready, let version, let key else { return }
        set(.installing)
        let folder = folder, target = Bundle.main.bundleURL
        Task {
            do {
                try await Task.detached {
                    let app = try Updater.unpack(zip: Updater.zipURL(folder, version), key: key, version: version, near: target)
                    try Updater.replace(target, with: app)
                }.value
                log("update: installed \(version); relaunching")
                Updater.relaunch(target)
            } catch {
                self.problem = error.localizedDescription
                log("update: install: \(self.problem!)")
                try? FileManager.default.removeItem(at: folder.appendingPathComponent(version))
                self.version = nil
                self.set(.idle)
            }
        }
    }

    /// Verifies the zip, unpacks it with `ditto` beside `near` (the same volume, so the swap is a rename), and
    /// checks the app inside: the expected version, our identifier, and a valid code signature from this copy's
    /// team (when this copy has one; an ad-hoc build trusts the release signature and the identifier).
    nonisolated static func unpack(zip: URL, key: P256.Signing.PublicKey, version: String, near: URL) throws -> URL {
        let sig = (try? String(contentsOf: zip.appendingPathExtension("sig"), encoding: .utf8)) ?? ""
        guard verify(zip: zip, signature: sig, key: key) else { throw Failure("the \(version) download no longer verifies; it'll be fetched again") }
        let scratch = try FileManager.default.url(for: .itemReplacementDirectory, in: .userDomainMask, appropriateFor: near, create: true)
        let ditto = Process()
        ditto.executableURL = URL(fileURLWithPath: "/usr/bin/ditto")
        ditto.arguments = ["-x", "-k", zip.path, scratch.path]
        try ditto.run()
        ditto.waitUntilExit()
        let app = scratch.appendingPathComponent("Wallpapers.app")
        guard ditto.terminationStatus == 0, FileManager.default.fileExists(atPath: app.path) else { throw Failure("the \(version) download didn't unpack") }
        let info = NSDictionary(contentsOf: app.appendingPathComponent("Contents/Info.plist"))
        guard info?["CFBundleIdentifier"] as? String == identifier, info?["CFBundleShortVersionString"] as? String == version else {
            throw Failure("the \(version) download holds something else")
        }
        try checkSignature(app, team: team(of: nil))
        return app
    }

    /// The Developer ID team of a bundle (nil: this running app), or nil for an ad-hoc signature.
    nonisolated static func team(of bundle: URL?) -> String? {
        var code: SecStaticCode?
        if let bundle {
            guard SecStaticCodeCreateWithPath(bundle as CFURL, [], &code) == errSecSuccess else { return nil }
        } else {
            var running: SecCode?
            guard SecCodeCopySelf([], &running) == errSecSuccess, let running,
                  SecCodeCopyStaticCode(running, [], &code) == errSecSuccess else { return nil }
        }
        var info: CFDictionary?
        guard let code, SecCodeCopySigningInformation(code, SecCSFlags(rawValue: kSecCSSigningInformation), &info) == errSecSuccess else { return nil }
        return (info as? [String: Any])?[kSecCodeInfoTeamIdentifier as String] as? String
    }

    /// A valid, sealed signature on every architecture and nested bundle, by our identifier, and from `team` when given.
    nonisolated static func checkSignature(_ app: URL, team: String?) throws {
        var code: SecStaticCode?
        var requirement: SecRequirement?
        var text = "identifier \"\(identifier)\""
        if let team { text += " and anchor apple generic and certificate leaf[subject.OU] = \"\(team)\"" }
        guard SecStaticCodeCreateWithPath(app as CFURL, [], &code) == errSecSuccess, let code,
              SecRequirementCreateWithString(text as CFString, [], &requirement) == errSecSuccess else { throw Failure("couldn't read the new app's signature") }
        let flags = SecCSFlags(rawValue: kSecCSCheckAllArchitectures | kSecCSCheckNestedCode | kSecCSStrictValidate)
        let status = SecStaticCodeCheckValidity(code, flags, requirement)
        guard status == errSecSuccess else { throw Failure("the new app's code signature isn't ours (\(status))") }
    }

    /// Swaps the new bundle in for the old one (an atomic exchange when they share a volume).
    nonisolated static func replace(_ target: URL, with app: URL) throws {
        _ = try FileManager.default.replaceItemAt(target, withItemAt: app, backupItemName: nil, options: [])
        try? FileManager.default.removeItem(at: app.deletingLastPathComponent())
    }

    /// A shell that waits for this process to end, then opens the app again (one copy at a time), and quit.
    private static func relaunch(_ app: URL) {
        let shell = Process()
        shell.executableURL = URL(fileURLWithPath: "/bin/sh")
        shell.arguments = ["-c", "while kill -0 \"$1\" 2>/dev/null; do sleep 0.2; done; exec /usr/bin/open \"$2\"", "sh", String(getpid()), app.path]
        do { try shell.run() } catch { log("update: couldn't relaunch: \(error.localizedDescription)") }
        NSApp.terminate(nil)
    }

    // MARK: Pure parts (the self-test checks these)

    /// "https://github.com/owner/repo" → its latest-release API address.
    nonisolated static func apiURL(_ homepage: String?) -> URL? {
        guard let homepage, let url = URL(string: homepage), url.scheme == "https", url.host == "github.com" else { return nil }
        let parts = url.path.split(separator: "/")
        guard parts.count == 2 else { return nil }
        return URL(string: "https://api.github.com/repos/\(parts[0])/\(parts[1])/releases/latest")
    }

    nonisolated static func publicKey(_ base64: String?) -> P256.Signing.PublicKey? {
        guard let base64, let der = Data(base64Encoded: base64) else { return nil }
        return try? P256.Signing.PublicKey(derRepresentation: der)
    }

    /// "1.2.3" parts, or nil.
    nonisolated static func parts(_ version: String) -> [Int]? {
        let parts = version.split(separator: ".", omittingEmptySubsequences: false).map { Int($0) }
        guard parts.count == 3, parts.allSatisfy({ ($0 ?? -1) >= 0 }) else { return nil }
        return parts.map { $0! }
    }

    nonisolated static func newer(_ a: String, than b: String) -> Bool {
        guard let a = parts(a), let b = parts(b) else { return false }
        return b.lexicographicallyPrecedes(a)
    }

    /// The release, with `wallpapers-<platform>-<version>.zip` and its `.sig`; nil for a draft, a prerelease, a tag
    /// that isn't a version, a missing asset or an implausible size. Mirrors Windows' UpdateFeed.Parse.
    nonisolated static func parse(_ json: Data, platform: String) -> Release? {
        guard let root = try? JSONSerialization.jsonObject(with: json) as? [String: Any],
              root["draft"] as? Bool != true, root["prerelease"] as? Bool != true,
              let tag = root["tag_name"] as? String, parts(tag.hasPrefix("v") ? String(tag.dropFirst()) : tag) != nil,
              let page = (root["html_url"] as? String).flatMap(URL.init(string:)),
              let assets = root["assets"] as? [[String: Any]] else { return nil }
        let version = tag.hasPrefix("v") ? String(tag.dropFirst()) : tag
        let name = "wallpapers-\(platform)-\(version).zip"
        func url(_ asset: [String: Any]) -> URL? {
            guard let text = asset["browser_download_url"] as? String, text.hasPrefix("https://") else { return nil }
            return URL(string: text)
        }
        guard let zipAsset = assets.first(where: { $0["name"] as? String == name }), let zip = url(zipAsset),
              let sig = assets.first(where: { $0["name"] as? String == name + ".sig" }).flatMap(url) else { return nil }
        let size = (zipAsset["size"] as? NSNumber)?.int64Value ?? 0
        guard size > 0, size <= maxZip else { return nil }
        return Release(version: version, page: page, zip: zip, sig: sig, size: size)
    }

    /// ECDSA P-256 over SHA-256 of the whole file, DER, base64 (tools/update-sign.mjs).
    nonisolated static func verify(zip: URL, signature: String, key: P256.Signing.PublicKey) -> Bool {
        guard let der = Data(base64Encoded: signature.trimmingCharacters(in: .whitespacesAndNewlines)),
              let sig = try? P256.Signing.ECDSASignature(derRepresentation: der),
              let data = try? Data(contentsOf: zip, options: .mappedIfSafe) else { return false }
        return key.isValidSignature(sig, for: data)
    }

    nonisolated static func zipURL(_ folder: URL, _ version: String) -> URL {
        folder.appendingPathComponent(version).appendingPathComponent("update.zip")
    }

    /// The newest staged version newer than `running` whose zip verifies; everything else in the folder is deleted.
    nonisolated static func tidy(_ folder: URL, running: String, key: P256.Signing.PublicKey) -> String? {
        let fm = FileManager.default
        guard let entries = try? fm.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil) else { return nil }
        var good: [String] = []
        for entry in entries {
            let name = entry.lastPathComponent
            let sig = (try? String(contentsOf: zipURL(folder, name).appendingPathExtension("sig"), encoding: .utf8)) ?? ""
            if newer(name, than: running), verify(zip: zipURL(folder, name), signature: sig, key: key) { good.append(name) }
            else { try? fm.removeItem(at: entry) }
        }
        let best = good.max { newer($1, than: $0) }
        for name in good where name != best { try? fm.removeItem(at: folder.appendingPathComponent(name)) }
        return best
    }

    // MARK: State

    /// The menu's status row.
    func status() -> String {
        if !supported { return "Updates aren't available in this build" }
        let latest = version ?? ""
        switch phase {
        case .checking: return "Checking for updates…"
        case .downloading: return "Downloading \(latest)…"
        case .installing: return "Installing \(latest)…"
        case .ready: return "\(latest) is downloaded and ready"
        case .available: return "\(latest) is out"
        case .idle:
            if let problem { return "Couldn't check: \(problem)" }
            guard let last = lastChecked else { return "Version \(running)" }
            let ago = RelativeDateTimeFormatter().localizedString(for: last, relativeTo: Date())
            return "Up to date (\(running)), checked \(ago)"
        }
    }

    private func set(_ phase: Phase) {
        self.phase = phase
        changed()
    }

    private func changed() { onChange?() }

    struct Failure: LocalizedError {
        let message: String
        init(_ message: String) { self.message = message }
        var errorDescription: String? { message }
    }
}
