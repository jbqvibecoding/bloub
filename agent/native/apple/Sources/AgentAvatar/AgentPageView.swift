import Foundation
import WebKit

#if canImport(UIKit)
  import UIKit
#else
  import AppKit
#endif

/// What `AgentAvatarView`, `AgentStylePickerView` and `AgentDoodlePadView` share: the look of the
/// character, and a transparent web view that draws it.
@MainActor
public class AgentPageView: WKWebView {
  /// Outline of the body.
  public var shape: AgentShape {
    didSet {
      if shape != oldValue {
        setNeedsUpdate()
      }
    }
  }

  /// A drawing that becomes the body and replaces `shape`, as the text that `AgentDoodlePadView` gives.
  /// Any other text is ignored.
  public var doodle: String? {
    didSet {
      if doodle != knownDoodle {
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

  /// How the character is drawn.
  public var artStyle: AgentArtStyle {
    didSet {
      if artStyle != oldValue {
        setNeedsUpdate()
      }
    }
  }

  /// Name of a preset coat, such as `coral`, or a color such as `#4f6bff`. `nil` takes the colors of the
  /// art style.
  public var color: String? {
    didSet {
      if color != oldValue {
        setNeedsUpdate()
      }
    }
  }

  /// Object of the page that takes calls. The page draws what belongs to it.
  private let bridge: String

  /// The drawing that the page has. It can be long, so it travels only when it is new. On the drawing pad
  /// an old one would also undo a line that is still on its way here.
  var knownDoodle: String?

  private var isReady = false
  private var isUpdateScheduled = false

  init(
    bridge: String,
    shape: AgentShape,
    doodle: String?,
    material: AgentMaterial,
    artStyle: AgentArtStyle,
    color: String?
  ) {
    self.bridge = bridge
    self.shape = shape
    self.doodle = doodle
    self.material = material
    self.artStyle = artStyle
    self.color = color
    let configuration = WKWebViewConfiguration()
    configuration.websiteDataStore = .nonPersistent()

    // The drawing pad plays its films inside the page.
    configuration.mediaTypesRequiringUserActionForPlayback = []

    #if canImport(UIKit)
      configuration.allowsInlineMediaPlayback = true
    #endif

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
    fatalError("Create this view in code.")
  }

  /// Everything the page needs to draw.
  var options: [String: Any] {
    [
      "shape": shape.rawValue,
      "doodle": doodle ?? NSNull(),
      "material": material.rawValue,
      "artStyle": artStyle.rawValue,
      "color": color ?? NSNull(),
    ]
  }

  /// React to a message of the page.
  func receive(_ type: String, _ message: [String: Any]) {}

  /// Send all changes made in one pass of the run loop together.
  func setNeedsUpdate() {
    guard isReady, !isUpdateScheduled else {
      return
    }

    isUpdateScheduled = true
    Task { [weak self] in
      guard let self else {
        return
      }

      var changes = self.options

      if self.doodle == self.knownDoodle {
        changes["doodle"] = nil
      }

      self.isUpdateScheduled = false
      self.knownDoodle = self.doodle
      self.send("update(options)", ["options": changes])
    }
  }

  /// Call the page once it is ready.
  func send(_ call: String, _ arguments: [String: Any] = [:]) {
    guard isReady else {
      return
    }

    callAsyncJavaScript(
      "window.\(bridge)?.\(call)",
      arguments: arguments,
      in: nil,
      in: .page,
      completionHandler: nil
    )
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
          source: "window.\(bridge)Options = \(json)",
          injectionTime: .atDocumentStart,
          forMainFrameOnly: true
        )
      )
    }

    loadFileURL(page, allowingReadAccessTo: page)
  }

  fileprivate func deliver(_ message: Any) {
    guard let message = message as? [String: Any], let type = message["type"] as? String else {
      return
    }

    if type == "ready" {
      // Repeat what changed while the page was loading.
      isReady = true
      knownDoodle = doodle
      send("update(options)", ["options": options])
    }

    receive(type, message)
  }
}

extension AgentPageView: WKNavigationDelegate {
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
  private weak var view: AgentPageView?

  init(view: AgentPageView) {
    self.view = view
  }

  func userContentController(
    _ userContentController: WKUserContentController,
    didReceive message: WKScriptMessage
  ) {
    view?.deliver(message.body)
  }
}
