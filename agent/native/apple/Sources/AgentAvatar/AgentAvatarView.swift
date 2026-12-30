import Foundation
import WebKit

#if canImport(UIKit)
  import UIKit
#else
  import AppKit
#endif

/// Animated avatar for UIKit and AppKit. Use `AgentAvatar` in SwiftUI.
///
/// The avatar draws in a transparent web view and stays square and centered in any frame. Each web
/// view costs a process, so show one live avatar per screen and still images in long lists.
@MainActor
public final class AgentAvatarView: AgentPageView {
  /// What the agent is doing.
  public var state: AgentState {
    didSet {
      if state != oldValue {
        setNeedsUpdate()
      }
    }
  }

  /// Completed share of the task from 0 to 1 while `working`, or `nil` when it is unknown.
  public var progress: Double? {
    didSet {
      if progress != oldValue {
        setNeedsUpdate()
      }
    }
  }

  /// Name for assistive technology. `nil` describes the state in English.
  public var accessibleName: String? {
    didSet {
      if accessibleName != oldValue {
        setNeedsUpdate()
      }
    }
  }

  /// Loudness of the microphone or the voice from 0 to 1. `nil` imitates a voice.
  public var level: Double? {
    didSet {
      if level != oldValue {
        sendLevel()
      }
    }
  }

  /// Let people brush and press the body. Turn it off to pass touches to the views behind.
  public var isInteractive = true {
    didSet {
      #if canImport(UIKit)
        isUserInteractionEnabled = isInteractive
      #endif
    }
  }

  /// Called after a click or tap on the character.
  public var onTap: (() -> Void)?

  /// Called when someone presses the character and starts to drag.
  public var onDrag: (() -> Void)?

  /// Called after a secondary click on the character.
  public var onMenu: (() -> Void)?

  /// Where the character was pressed last, measured from the top left corner.
  private(set) var pressedPoint = CGPoint.zero

  /// Edge of the character in shares of the drawing. Empty until the page has loaded.
  private var outline = CGMutablePath()

  public init(
    state: AgentState = .idle,
    progress: Double? = nil,
    shape: AgentShape = .round,
    doodle: String? = nil,
    material: AgentMaterial = .fur,
    artStyle: AgentArtStyle = .original,
    color: String? = nil
  ) {
    self.state = state
    self.progress = progress
    super.init(
      bridge: "agentAvatar",
      shape: shape,
      doodle: doodle,
      material: material,
      artStyle: artStyle,
      color: color
    )
  }

  @available(*, unavailable)
  public required init?(coder: NSCoder) {
    fatalError("Create AgentAvatarView in code.")
  }

  /// Play a short reaction over the current state.
  public func play(_ gesture: AgentGesture) {
    send("play(gesture)", ["gesture": gesture.rawValue])
  }

  /// Look at a point, which may lie outside the view. The origin is the top left corner.
  public func look(at point: CGPoint) {
    send("look(x, y)", ["x": Double(point.x), "y": Double(point.y)])
  }

  /// Let the fur and the antenna trail while the window moves. Positive `dy` points down.
  public func carry(dx: CGFloat, dy: CGFloat) {
    send("carry(x, y)", ["x": Double(dx), "y": Double(dy)])
  }

  /// End a press when the app takes over the pointer, for example to drag the window.
  public func release() {
    send("release()")
  }

  /// Whether a point lies on the character. The origin is the top left corner.
  func touchesBody(_ point: CGPoint) -> Bool {
    // The drawing is square and centered in the view.
    let side = min(bounds.width, bounds.height)

    guard side > 0 else {
      return false
    }

    let x = (point.x - (bounds.width - side) / 2) / side
    let y = (point.y - (bounds.height - side) / 2) / side

    return outline.contains(CGPoint(x: x, y: y))
  }

  #if !canImport(UIKit)
    // Without this, the first click on an inactive window only activates it.
    public override func acceptsFirstMouse(for event: NSEvent?) -> Bool {
      true
    }

    public override func hitTest(_ point: NSPoint) -> NSView? {
      isInteractive ? super.hitTest(point) : nil
    }
  #endif

  override var options: [String: Any] {
    var options = super.options
    options["state"] = state.rawValue
    options["progress"] = finite(progress) ?? NSNull()
    options["ariaLabel"] = accessibleName ?? NSNull()

    return options
  }

  override func receive(_ type: String, _ message: [String: Any]) {
    switch type {
    case "ready":
      sendLevel()
    case "outline":
      if let points = message["points"] as? [Double] {
        let corners = stride(from: 0, to: points.count - 1, by: 2)
        outline = CGMutablePath()
        outline.addLines(between: corners.map { CGPoint(x: points[$0], y: points[$0 + 1]) })
        outline.closeSubpath()
      }
    case "press":
      if let x = message["x"] as? Double, let y = message["y"] as? Double {
        pressedPoint = CGPoint(x: x, y: y)
      }
    case "tap":
      onTap?()
    case "drag":
      onDrag?()
    case "menu":
      onMenu?()
    default:
      break
    }
  }

  private func sendLevel() {
    send("level(value)", ["value": finite(level) ?? NSNull()])
  }

  /// JSON has no infinity and no NaN, which a task without steps can have as its progress.
  private func finite(_ value: Double?) -> Double? {
    value.flatMap { $0.isFinite ? $0 : nil }
  }
}
