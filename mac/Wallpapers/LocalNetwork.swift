import Cocoa
import Network
import WebKit

/// macOS's Local Network privacy (SPEC §10.21, Jellyfin on the Mac). A server on
/// the LAN is reached by WebKit's networking helper on the app's behalf, and when
/// macOS refuses it there is no prompt and no error the page can tell apart from a
/// server that's off: Jellyfin just says "No answer". So Connect (an action marked
/// `asks: 'localNetwork'`) asks here first, as Android 17's permission does:
/// this process opens a connection to the server itself, which brings up macOS's
/// own question under Wallpapers' name (Info.plist's `NSLocalNetworkUsageDescription`
/// says why) and, if access is off, reports `localNetworkDenied` for certain. Then
/// a dialog says so and opens System Settings at Privacy & Security → Local Network.
@MainActor
final class LocalNetwork: NSObject, WKScriptMessageHandler {
    static let handlerName = "wpLocalNetwork"

    /// The page's side of the bridge (the player's `window.WallpapersApp`, as on
    /// Android): it hands over the server typed in Jellyfin's settings.
    static let script = """
    window.WallpapersApp = Object.assign(window.WallpapersApp || {}, {
        setAccent() {},
        needsLocalNetwork: () => true,
        askLocalNetwork() {
            let server = '';
            try { server = String((WP.store.get('wp:jellyfin') || {}).server || ''); } catch (e) {}
            try { webkit.messageHandlers.\(handlerName).postMessage(server); } catch (e) { WP.localNetworkAnswered?.(true); }
        },
    });
    """

    /// Self-test hooks: a refusal is reported instead of shown.
    var showsDialog = true
    private(set) var lastAnswer: Answer?

    enum Answer: Equatable { case allowed, denied, notLocal, unreachable(String) }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        let server = message.body as? String ?? "", web = message.webView
        Task {
            let answer = await Self.probe(server)
            lastAnswer = answer
            log("local network: \(server.isEmpty ? "no server" : "probe") → \(answer)")
            if answer == .denied, showsDialog { Self.explain() }
            // Connect goes ahead either way: the page says what failed in its own words.
            _ = try? await web?.evaluateJavaScript("WP.localNetworkAnswered?.(\(answer != .denied))")
        }
    }

    // audit-allow: made-up addresses in the private ranges, to show the formats
    /// "192.168.1.20", "nas.local:8096", "http://10.0.0.5:8096/jellyfin" → host and port, as Jellyfin's
    /// normalizeServer reads them (http, port 8096 unless one is given).
    nonisolated static func endpoint(_ typed: String) -> (host: String, port: UInt16)? {
        let text = typed.trimmingCharacters(in: .whitespaces), schemed = text.contains("://")
        guard !text.isEmpty, let url = URL(string: schemed ? text : "http://" + text), let host = url.host, !host.isEmpty,
              ["http", "https"].contains(url.scheme) else { return nil }
        let port = url.port ?? (!schemed ? 8096 : url.scheme == "https" ? 443 : 80)
        return (host, UInt16(clamping: port))
    }

    /// Is this host on the local network as macOS's privacy check sees it: a private or link-local
    /// address, or a .local or single-label name? This Mac and internet servers are never asked about.
    nonisolated static func isLocal(_ host: String) -> Bool {
        let h = host.lowercased().trimmingCharacters(in: CharacterSet(charactersIn: "[]"))
        if h == "localhost" || h.hasPrefix("127.") || h == "::1" { return false }   // this Mac: never gated
        if h.hasSuffix(".local") || !h.contains(".") && !h.contains(":") { return true }
        let parts = h.split(separator: ".").compactMap { Int($0) }
        if parts.count == 4 {
            return parts[0] == 10 || parts[0] == 172 && (16...31).contains(parts[1]) || parts[0] == 192 && parts[1] == 168 || parts[0] == 169 && parts[1] == 254
        }
        return h.hasPrefix("fe80:") || h.hasPrefix("fd") || h.hasPrefix("fc")
    }

    /// A TCP connection from this process: ready (allowed), or refused by Local Network privacy
    /// (`unsatisfiedReason == .localNetworkDenied`), or no answer within the timeout. While macOS's own
    /// question is on screen the path waits, so the timeout is long enough to answer it.
    nonisolated static func probe(_ typed: String, timeout: TimeInterval = 25) async -> Answer {
        guard let (host, port) = endpoint(typed) else { return .notLocal }
        guard isLocal(host), let nwPort = NWEndpoint.Port(rawValue: port) else { return .notLocal }
        return await withCheckedContinuation { done in
            let connection = NWConnection(host: NWEndpoint.Host(host), port: nwPort, using: .tcp)
            let queue = DispatchQueue(label: "wallpapers.local-network")
            var finished = false
            let finish: @Sendable (Answer) -> Void = { answer in
                queue.async {
                    guard !finished else { return }
                    finished = true
                    connection.cancel()
                    done.resume(returning: answer)
                }
            }
            connection.stateUpdateHandler = { state in
                switch state {
                case .ready: finish(.allowed)
                case .waiting(let error), .failed(let error):
                    if connection.currentPath?.unsatisfiedReason == .localNetworkDenied { finish(.denied) }
                    else if case .failed = state { finish(.unreachable(error.localizedDescription)) }
                    else if case .posix(let code) = error, code == .ECONNREFUSED { finish(.allowed) }   // something answered: the network let us through
                default: break
                }
            }
            connection.pathUpdateHandler = { path in if path.unsatisfiedReason == .localNetworkDenied { finish(.denied) } }
            connection.start(queue: queue)
            queue.asyncAfter(deadline: .now() + timeout) { finish(.unreachable("no answer in \(Int(timeout)) s")) }
        }
    }

    static let settingsURL = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_LocalNetwork")!

    static func explain() {
        let alert = NSAlert()
        alert.messageText = "macOS is keeping Wallpapers off your local network"
        alert.informativeText = "Your Jellyfin server is on your local network, and macOS only lets an app reach it with your permission. Open System Settings → Privacy & Security → Local Network, turn on Wallpapers, then press Connect again."
        alert.addButton(withTitle: "Open System Settings")
        alert.addButton(withTitle: "Not Now")
        NSApp.activate()
        if alert.runModal() == .alertFirstButtonReturn { NSWorkspace.shared.open(settingsURL) }
    }
}
