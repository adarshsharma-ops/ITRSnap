import AppKit
import Foundation

// A windowless LaunchServices entry point. Start the helper directly without
// Terminal or a shell, and use a native dialog if a dependency is missing.
final class Launcher: NSObject, NSApplicationDelegate {
    let child = Process()
    let controls = Pipe()
    let testing = CommandLine.arguments.contains("--self-test")
    let resources = Bundle.main.resourceURL!.appendingPathComponent("Workspace")
    func applicationDidFinishLaunching(_ notification: Notification) {
        let candidates = ["/opt/homebrew/bin/node", "/usr/local/bin/node",
                          "/opt/local/bin/node", "/usr/bin/node"]
        guard let path = candidates.first(where: { FileManager.default.isExecutableFile(atPath: $0) }) else {
            failure("The desktop helper needs Node.js 20 or newer. You can open the offline version now.")
            return
        }
        child.executableURL = URL(fileURLWithPath: path)
        child.arguments = [resources.appendingPathComponent("portal/start.cjs").path] + (testing ? ["--self-test"] : [])
        child.currentDirectoryURL = resources
        var env = ProcessInfo.processInfo.environment
        for key in ["NODE_OPTIONS", "NODE_PATH", "DEBUG", "PWDEBUG", "NODE_DEBUG", "PW_PROFILE_DIR"] {
            env.removeValue(forKey: key)
        }
        env["ITRSNAP_LAUNCHER"] = "1"
        child.environment = env
        child.standardInput = controls
        child.terminationHandler = { [weak self] process in
            DispatchQueue.main.async {
                if process.terminationStatus == 0 { NSApp.terminate(nil) }
                else { self?.failure("Check that Chrome or Microsoft Edge and a current Node.js release are installed. You can still review documents offline.") }
            }
        }
        do { try child.run() }
        catch { failure("The desktop helper couldn’t start. You can open the offline version now.") }
    }
    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows: Bool) -> Bool {
        if child.isRunning { try? controls.fileHandleForWriting.write(contentsOf: Data("focus\n".utf8)) }
        return true
    }
    func applicationWillTerminate(_ notification: Notification) {
        if child.isRunning { try? controls.fileHandleForWriting.close() }
    }
    private func failure(_ explanation: String) {
        if testing { exit(1) }
        NSApp.activate(ignoringOtherApps: true)
        let message = NSAlert()
        message.messageText = "ITRSnap could not open the helper"
        message.informativeText = explanation
        message.addButton(withTitle: "Open offline")
        message.addButton(withTitle: "Close")
        if message.runModal() == .alertFirstButtonReturn {
            NSWorkspace.shared.open(resources.appendingPathComponent("ITRSnap.html"))
        }
        NSApp.terminate(nil)
    }
}
let delegate = Launcher()
let application = NSApplication.shared
application.setActivationPolicy(.accessory)
application.delegate = delegate
application.run()
