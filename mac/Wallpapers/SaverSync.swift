import Cocoa
import WebKit

/// Keeps `saver.json` current: the settings the screen saver can't read for
/// itself. The saver runs in Apple's sandbox and can read this folder but not
/// our web storage, so every change to a `wp:` key (and to the menu's saver
/// choices) is mirrored here, a second after it settles. The first-run hint
/// is left out. Sign-in tokens (`secrets` in the catalog, Jellyfin's) go to
/// `saver-secrets.json` beside it instead, readable by this user alone (0600
/// from the moment it exists), so the saver can play from a server you
/// signed in to; it's deleted when there are none (signed out).
@MainActor
final class SaverSync: NSObject, WKScriptMessageHandler {
    static let handlerName = "wpsync"
    /// Tests point this somewhere else.
    static var folder: URL = Still.folder
    var file: URL { Self.folder.appendingPathComponent("saver.json") }
    var secretsFile: URL { Self.folder.appendingPathComponent("saver-secrets.json") }

    /// Seen by every page in the app: setItem/removeItem/clear on `wp:` keys
    /// tell us to mirror, whichever frame made the change.
    static let script = """
    (() => {
        const post = () => { try { webkit.messageHandlers.\(handlerName).postMessage(1); } catch (e) {} };
        const wrap = name => {
            const original = Storage.prototype[name];
            Storage.prototype[name] = function (...args) {
                const result = original.apply(this, args);
                if (this === window.localStorage && (name === 'clear' || String(args[0]).startsWith('wp:'))) post();
                return result;
            };
        };
        ['setItem', 'removeItem', 'clear'].forEach(wrap);
        addEventListener('storage', post);
    })();
    """

    private static let dump = """
    (() => {
        const secrets = new Set(WP.catalog.flatMap(e => (e.secrets || []).map(n => `wp:${e.id}:${n}`)));
        const storage = {}, kept = {};
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (secrets.has(key)) kept[key] = localStorage.getItem(key);
            else if (key.startsWith('wp:') && key !== 'wp:hinted') storage[key] = localStorage.getItem(key);
        }
        const catalog = WP.catalog.filter(e => !e.pseudo && !e.disabled).map(e => ({
            id: e.id, name: e.name, icon: e.icon,
            // Random skips what has nothing to show: the blank, a server you type, anything that needs the network to draw.
            pick: e.id !== 'blank' && e.network !== 'user' && !(e.network && !e.offline) && !e.media,
        }));
        return JSON.stringify({ storage, catalog, secrets: kept });
    })()
    """

    private let defaults = UserDefaults.standard
    private var timer: Timer?
    /// Where to read the page's storage from.
    var source: (() -> WKWebView?)?

    /// "same" (follow the desktop), "random", or a wallpaper id.
    var choice: String {
        get { defaults.string(forKey: "saverChoice") ?? "same" }
        set { defaults.set(newValue, forKey: "saverChoice"); schedule() }
    }
    var rotateMinutes: Int {
        get { defaults.object(forKey: "saverRotateMinutes") as? Int ?? 5 }
        set { defaults.set(newValue, forKey: "saverRotateMinutes"); schedule() }
    }
    var clock: Bool {
        get { defaults.bool(forKey: "saverClock") }
        set { defaults.set(newValue, forKey: "saverClock"); schedule() }
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        schedule()
    }

    func schedule(after seconds: TimeInterval = 1) {
        timer?.invalidate()
        timer = Timer.scheduledTimer(withTimeInterval: seconds, repeats: false) { [weak self] _ in
            Task { @MainActor in await self?.write() }
        }
    }

    /// Atomically, and never readable by anyone else even for a moment: a temporary file opened
    /// 0600 (umask can only take bits away), written, then renamed over the old one.
    static func writePrivately(_ data: Data, to url: URL) throws {
        let temp = url.deletingLastPathComponent().appendingPathComponent(".\(url.lastPathComponent).\(getpid()).tmp")
        unlink(temp.path)
        let fd = open(temp.path, O_WRONLY | O_CREAT | O_EXCL, 0o600)
        guard fd >= 0 else { throw POSIXError(POSIXErrorCode(rawValue: errno) ?? .EIO) }
        let ok = data.withUnsafeBytes { Darwin.write(fd, $0.baseAddress, data.count) == data.count } && fsync(fd) == 0
        close(fd)
        guard ok, rename(temp.path, url.path) == 0 else {
            unlink(temp.path)
            throw POSIXError(.EIO)
        }
    }

    @discardableResult
    func write() async -> Bool {
        guard let web = source?(),
              let text = try? await web.evaluateJavaScript(Self.dump) as? String,
              var object = (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? [String: Any] else { return false }
        let secrets = object.removeValue(forKey: "secrets") as? [String: String] ?? [:]
        object["version"] = 1
        object["app"] = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""
        object["saver"] = ["choice": choice, "rotateMinutes": rotateMinutes, "clock": clock] as [String: Any]
        do {
            try FileManager.default.createDirectory(at: Self.folder, withIntermediateDirectories: true)
            try JSONSerialization.data(withJSONObject: object, options: [.sortedKeys]).write(to: file, options: .atomic)
            if secrets.isEmpty { try? FileManager.default.removeItem(at: secretsFile) }
            else { try Self.writePrivately(JSONSerialization.data(withJSONObject: ["version": 1, "storage": secrets], options: [.sortedKeys]), to: secretsFile) }
            return true
        } catch {
            log("couldn't write saver.json: \(error.localizedDescription)")
            return false
        }
    }
}
