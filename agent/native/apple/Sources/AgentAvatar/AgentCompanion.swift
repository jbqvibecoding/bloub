#if canImport(AppKit) && !canImport(UIKit)
  import AppKit

  /// Floats the avatar above other windows on macOS.
  ///
  /// People can drag it anywhere, and its place survives a restart. The eyes follow the cursor across
  /// the whole screen. Clicks beside the body reach the window behind it. Neither needs a permission.
  @MainActor
  public final class AgentCompanion {
    /// Change the state, the color and the click action here.
    public let avatar: AgentAvatarView

    /// Shown after a secondary click on the character.
    public var menu: NSMenu?

    private let panel: NSPanel
    private var monitors: [Any] = []
    /// Where the character is held, measured from the top left corner of the panel.
    private var grip: CGPoint?
    private var lastLook: TimeInterval = 0

    /// - Parameters:
    ///   - size: Width and height in points.
    ///   - name: Key that stores the position. Use a different one for each companion.
    public init(
      state: AgentState = .idle,
      color: String = "blue",
      size: CGFloat = 160,
      name: String = "AgentCompanion"
    ) {
      let frame = NSRect(x: 0, y: 0, width: size, height: size)
      avatar = AgentAvatarView(state: state, color: color)
      avatar.frame = frame
      avatar.autoresizingMask = [.width, .height]

      // A panel that does not activate keeps the keyboard focus where the user is typing.
      panel = NSPanel(
        contentRect: frame,
        styleMask: [.borderless, .nonactivatingPanel],
        backing: .buffered,
        defer: false
      )
      panel.isOpaque = false
      panel.backgroundColor = .clear
      panel.hasShadow = false
      panel.level = .floating
      panel.hidesOnDeactivate = false
      panel.isReleasedWhenClosed = false
      panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
      panel.contentView = avatar

      if !panel.setFrameUsingName(name), let screen = NSScreen.main {
        let area = screen.visibleFrame
        panel.setFrameOrigin(NSPoint(x: area.maxX - size - 24, y: area.minY + 24))
      }

      panel.setContentSize(frame.size)
      panel.setFrameAutosaveName(name)
      avatar.onDrag = { [weak self] in self?.startDrag() }
      avatar.onMenu = { [weak self] in self?.openMenu() }
    }

    public var isVisible: Bool {
      panel.isVisible
    }

    public func show() {
      keepOnScreen()
      panel.orderFrontRegardless()

      guard monitors.isEmpty else {
        return
      }

      // The global monitor reports the cursor over other apps and the local one over this app.
      let moves: NSEvent.EventTypeMask = [.mouseMoved, .leftMouseDragged, .leftMouseUp]
      let global = NSEvent.addGlobalMonitorForEvents(matching: moves) { [weak self] event in
        self?.follow(event)
      }
      let local = NSEvent.addLocalMonitorForEvents(matching: moves) { [weak self] event in
        self?.follow(event)

        return event
      }
      monitors = [global, local].compactMap { $0 }
    }

    public func hide() {
      panel.orderOut(nil)
      monitors.forEach(NSEvent.removeMonitor)
      monitors = []
      grip = nil
    }

    private func follow(_ event: NSEvent) {
      if event.type == .leftMouseUp {
        grip = nil
      }

      let cursor = NSEvent.mouseLocation

      if let grip {
        let before = panel.frame.origin
        let x = cursor.x - grip.x
        let y = cursor.y + grip.y - panel.frame.height
        panel.setFrameOrigin(NSPoint(x: x, y: y))
        avatar.carry(dx: x - before.x, dy: before.y - y)
        return
      }

      // Screen coordinates start at the bottom, the avatar's at the top.
      let point = CGPoint(x: cursor.x - panel.frame.minX, y: panel.frame.maxY - cursor.y)

      if NSEvent.pressedMouseButtons == 0 {
        panel.ignoresMouseEvents = !touchesBody(point)
      }

      // The cursor can report hundreds of positions per second. The eyes need far fewer.
      if event.timestamp - lastLook > 1.0 / 30 {
        lastLook = event.timestamp
        avatar.look(at: point)
      }
    }

    /// Whether a point lies on the character. This matches `AgentAvatar.contains` on the web.
    private func touchesBody(_ point: CGPoint) -> Bool {
      // The frame is three body radii wide. The body's center lies at (1.5, 1.9) in that unit.
      let unit = panel.frame.width / 3
      let x = point.x / unit - 1.5
      let y = point.y / unit - 1.9

      return hypot(x / 1.1, (y - 0.02) / 1.02) <= 1 || (abs(x) < 0.4 && y > -1.75 && y < 0)
    }

    private func startDrag() {
      // The message arrives a moment later, so the button may be up again.
      guard NSEvent.pressedMouseButtons & 1 == 1 else {
        return
      }

      // The pressed point stays under the cursor, however far that has moved since.
      grip = avatar.pressedPoint
      avatar.release()
    }

    private func openMenu() {
      menu?.popUp(positioning: nil, at: NSEvent.mouseLocation, in: nil)
    }

    /// Bring the companion back when its display is gone.
    private func keepOnScreen() {
      let isReachable = NSScreen.screens.contains { screen in
        screen.visibleFrame.intersection(panel.frame).width >= panel.frame.width / 2
      }

      if !isReachable, let area = NSScreen.main?.visibleFrame {
        let size = panel.frame.width
        panel.setFrameOrigin(NSPoint(x: area.maxX - size - 24, y: area.minY + 24))
      }
    }
  }
#endif
