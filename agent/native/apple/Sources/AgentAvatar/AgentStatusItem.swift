#if canImport(AppKit) && !canImport(UIKit)
  import AppKit

  /// Shows the agent's state in the macOS menu bar.
  ///
  /// The images are templates, so the system recolors them for light, dark and tinted menu bars.
  @MainActor
  public final class AgentStatusItem {
    /// Set `item.menu`, or give `item.button` an action.
    public let item: NSStatusItem

    public var state: AgentState {
      didSet {
        refresh()
      }
    }

    private let label: (AgentState) -> String

    /// - Parameters:
    ///   - state: What the agent is doing.
    ///   - label: Describes a state in the tooltip and to VoiceOver. Defaults to English.
    public init(state: AgentState = .idle, label: @escaping (AgentState) -> String = { $0.label }) {
      self.state = state
      self.label = label
      item = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
      refresh()
    }

    private func refresh() {
      let image = Bundle.module.image(forResource: "menubar-\(state.rawValue)")
      image?.isTemplate = true
      item.button?.image = image
      item.button?.toolTip = label(state)
      item.button?.setAccessibilityLabel(label(state))
    }
  }
#endif
