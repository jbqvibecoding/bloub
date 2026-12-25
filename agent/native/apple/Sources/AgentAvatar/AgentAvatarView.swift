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
public final class AgentAvatarView: WKWebView {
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

  /// Outline of the body.
  public var shape: AgentShape {
    didSet {
      if shape != oldValue {
        setNeedsUpdate()
      }
    }
  }

  /// What the character is made of.
  public var material: AgentMaterial {
    didSet {
      if material != oldValue {
        setNeedsUpdate()
      }
    }
  }

  /// Name of a preset coat, such as `coral`, or a color such as `#4f6bff`.
  public var color: String {
    didSet {
      if color != oldValue {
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
        send("level(value)", ["value": level ?? NSNull()])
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
  private var isReady = false
  private var isUpdateScheduled = false

  public init(
    state: AgentState = .idle,
    progress: Double? = nil,
    shape: AgentShape = .round,
    material: AgentMaterial = .fur,
    color: String = "blue"
  ) {
    self.state = state
    self.progress = progress
    self.shape = shape
    self.material = material
    self.color = color
    let configuration = WKWebViewConfiguration()
    configuration.websiteDataStore = .nonPersistent()
    super.init(frame: CGRect(x: 0, y: 0, width: 120, height: 120), configuration: configuration)

    // The controller keeps its handlers alive, so give it one that does not hold the view.
    configuration.userContentController.add(MessageRelay(view: self), name: "agentAvatar")
    navigationDelegate = self
    allowsLinkPreview = false

    #if canImport(UIKit)
      isOpaque = false
      backgroundColor = .clear
      scrollView.backgroundColor = .clear
      scrollView.isScrollEnabled = false
      scrollView.contentInsetAdjustmentBehavior = .never
    #else
      // WebKit has no public switch for a clear background on macOS.
      setValue(false, forKey: "drawsBackground")
    #endif

    load()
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

  private var options: [String: Any] {
    [
      "state": state.rawValue,
      "progress": progress ?? NSNull(),
      "shape": shape.rawValue,
      "material": material.rawValue,
      "color": color,
      "ariaLabel": accessibleName ?? NSNull(),
    ]
  }

  private func load() {
    guard let page = Bundle.module.url(forResource: "agent-avatar", withExtension: "html") else {
      assertionFailure("Run `pnpm build` in the agent folder to create agent-avatar.html.")
      return
    }

    isReady = false

    // Start in the right state instead of changing to it after the first frame.
    if let data = try? JSONSerialization.data(withJSONObject: options),
      let json = String(data: data, encoding: .utf8)
    {
      let scripts = configuration.userContentController
      scripts.removeAllUserScripts()
      scripts.addUserScript(
        WKUserScript(
          source: "window.agentAvatarOptions = \(json)",
          injectionTime: .atDocumentStart,
          forMainFrameOnly: true
        )
      )
    }

    loadFileURL(page, allowingReadAccessTo: page)
  }

  /// Send all changes made in one pass of the run loop together.
  private func setNeedsUpdate() {
    guard isReady, !isUpdateScheduled else {
      return
    }

    isUpdateScheduled = true
    Task { [weak self] in
      guard let self else {
        return
      }

      self.isUpdateScheduled = false
      self.send("update(options)", ["options": self.options])
    }
  }

  private func send(_ call: String, _ arguments: [String: Any] = [:]) {
    guard isReady else {
      return
    }

    callAsyncJavaScript(
      "window.agentAvatar?.\(call)",
      arguments: arguments,
      in: nil,
      in: .page,
      completionHandler: nil
    )
  }

  fileprivate func receive(_ message: Any) {
    guard let message = message as? [String: Any], let type = message["type"] as? String else {
      return
    }

    switch type {
    case "ready":
      // Repeat what changed while the page was loading.
      isReady = true
      send("update(options)", ["options": options])
      send("level(value)", ["value": level ?? NSNull()])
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
}

extension AgentAvatarView: WKNavigationDelegate {
  public func webView(
    _ webView: WKWebView,
    decidePolicyFor navigationAction: WKNavigationAction,
    decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void
  ) {
    decisionHandler(navigationAction.request.url?.isFileURL == true ? .allow : .cancel)
  }

  /// The system may stop the web process to free memory. Load the page again.
  public func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
    load()
  }
}

@MainActor
private final class MessageRelay: NSObject, WKScriptMessageHandler {
  private weak var view: AgentAvatarView?

  init(view: AgentAvatarView) {
    self.view = view
  }

  func userContentController(
    _ userContentController: WKUserContentController,
    didReceive message: WKScriptMessage
  ) {
    view?.receive(message.body)
  }
}
