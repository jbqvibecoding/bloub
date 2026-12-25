#if canImport(AppKit) && !canImport(UIKit)
  import AgentAvatar
  import AppKit

  /// Run `swift run Demo` on a Mac to see the companion and the menu bar icon.
  @main
  @MainActor
  final class Demo: NSObject, NSApplicationDelegate {
    private let companion = AgentCompanion()
    private let status = AgentStatusItem()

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
      menu.addItem(.separator())
      menu.addItem(
        NSMenuItem(title: "Quit", action: #selector(NSApplication.terminate), keyEquivalent: "q")
      )
      status.item.menu = menu
      companion.menu = menu
      companion.avatar.onTap = { [companion] in companion.avatar.play(.hello) }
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

    @objc private func chooseShape(_ item: NSMenuItem) {
      if let id = item.representedObject as? String, let shape = AgentShape(rawValue: id) {
        companion.avatar.shape = shape
      }
    }

    @objc private func chooseMaterial(_ item: NSMenuItem) {
      if let id = item.representedObject as? String, let material = AgentMaterial(rawValue: id) {
        companion.avatar.material = material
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
