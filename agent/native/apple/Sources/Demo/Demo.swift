#if canImport(AppKit) && !canImport(UIKit)
  import AgentAvatar
  import AppKit

  /// Run `swift run Demo` on a Mac to see the companion and the menu bar icon.
  @main
  @MainActor
  final class Demo: NSObject, NSApplicationDelegate {
    private let companion = AgentCompanion()
    private let status = AgentStatusItem()
    private let picker = AgentStylePickerView()
    private let pad = AgentDoodlePadView()
    private lazy var settings = makeWindow("Art Style", picker)
    private lazy var studio = makeWindow("Draw Your Bot", pad)

    static func main() {
      let app = NSApplication.shared
      let demo = Demo()
      app.delegate = demo
      app.setActivationPolicy(.accessory)

      // The delegate is a weak reference, so keep the demo alive while the app runs.
      withExtendedLifetime(demo) {
        app.run()
      }
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
      let menu = NSMenu()

      for state in AgentState.allCases {
        let item = NSMenuItem(title: state.label, action: #selector(choose), keyEquivalent: "")
        item.target = self
        item.representedObject = state.rawValue
        menu.addItem(item)
      }

      menu.addItem(.separator())
      menu.addItem(submenu("Shape", AgentShape.allCases.map(\.rawValue), #selector(chooseShape)))
      menu.addItem(submenu("Material", AgentMaterial.allCases.map(\.rawValue), #selector(chooseMaterial)))
      let styles = NSMenuItem(title: "Art Style…", action: #selector(openSettings), keyEquivalent: "")
      styles.target = self
      menu.addItem(styles)
      let drawing = NSMenuItem(title: "Draw Your Bot…", action: #selector(openStudio), keyEquivalent: "")
      drawing.target = self
      menu.addItem(drawing)
      menu.addItem(.separator())
      menu.addItem(
        NSMenuItem(title: "Quit", action: #selector(NSApplication.terminate), keyEquivalent: "q")
      )
      status.item.menu = menu
      companion.menu = menu
      companion.avatar.onTap = { [companion] in companion.avatar.play(.hello) }
      picker.onPick = { [companion, pad] in
        companion.avatar.artStyle = $0
        pad.artStyle = $0
      }
      pad.onChange = { [companion, picker] in
        companion.avatar.doodle = $0
        picker.doodle = $0
      }
      companion.show()
    }

    private func submenu(_ title: String, _ values: [String], _ action: Selector) -> NSMenuItem {
      let item = NSMenuItem(title: title, action: nil, keyEquivalent: "")
      let menu = NSMenu()

      for value in values {
        let choice = NSMenuItem(title: value.capitalized, action: action, keyEquivalent: "")
        choice.target = self
        choice.representedObject = value
        menu.addItem(choice)
      }

      item.submenu = menu

      return item
    }

    private func makeWindow(_ title: String, _ view: NSView) -> NSWindow {
      let window = NSWindow(
        contentRect: NSRect(x: 0, y: 0, width: 420, height: 640),
        styleMask: [.titled, .closable, .resizable],
        backing: .buffered,
        defer: false
      )
      window.title = title
      window.contentView = view
      window.isReleasedWhenClosed = false
      window.center()

      return window
    }

    @objc private func openSettings(_ item: NSMenuItem) {
      NSApplication.shared.activate(ignoringOtherApps: true)
      settings.makeKeyAndOrderFront(nil)
    }

    @objc private func openStudio(_ item: NSMenuItem) {
      NSApplication.shared.activate(ignoringOtherApps: true)
      studio.makeKeyAndOrderFront(nil)
    }

    @objc private func chooseShape(_ item: NSMenuItem) {
      if let id = item.representedObject as? String, let shape = AgentShape(rawValue: id) {
        companion.avatar.shape = shape
        picker.shape = shape
      }
    }

    @objc private func chooseMaterial(_ item: NSMenuItem) {
      if let id = item.representedObject as? String, let material = AgentMaterial(rawValue: id) {
        companion.avatar.material = material
        picker.material = material
        pad.material = material
      }
    }

    @objc private func choose(_ item: NSMenuItem) {
      guard let id = item.representedObject as? String, let state = AgentState(rawValue: id) else {
        return
      }

      companion.avatar.progress = state == .working ? 0.4 : nil
      companion.avatar.state = state
      status.state = state
    }
  }
#else
  @main
  struct Demo {
    static func main() {}
  }
#endif
