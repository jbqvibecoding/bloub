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

    public init(state: AgentState = .idle) {
      self.state = state
      item = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
      refresh()
    }

    private func refresh() {
      let image = Bundle.module.image(forResource: "menubar-\(state.rawValue)")
      image?.isTemplate = true
      item.button?.image = image
      item.button?.toolTip = state.label
      item.button?.setAccessibilityLabel(state.label)
    }
  }
#endif
