import Foundation
import WebKit

/// List of all art styles for UIKit and AppKit, for example for the settings of your app. Use
/// `AgentStylePicker` in SwiftUI.
///
/// Each entry shows the character in your shape, material and color. The list scrolls inside the view
/// and suits a light or a dark appearance.
@MainActor
public final class AgentStylePickerView: AgentPageView {
  /// Show the chosen style on a moving avatar above the list.
  public var showsPreview: Bool {
    didSet {
      if showsPreview != oldValue {
        setNeedsUpdate()
      }
    }
  }

  /// Texts in another language as JSON, such as `{"search": "Rechercher"}`. The others stay English.
  public var labels: String? {
    didSet {
      if labels != oldValue {
        setNeedsUpdate()
      }
    }
  }

  /// Called when someone chooses another style. `artStyle` has changed already.
  public var onPick: ((AgentArtStyle) -> Void)?

  public init(
    artStyle: AgentArtStyle = .original,
    shape: AgentShape = .round,
    material: AgentMaterial = .fur,
    color: String? = nil,
    showsPreview: Bool = true,
    labels: String? = nil
  ) {
    self.showsPreview = showsPreview
    self.labels = labels
    super.init(
      bridge: "agentStylePicker",
      shape: shape,
      material: material,
      artStyle: artStyle,
      color: color
    )
  }

  @available(*, unavailable)
  public required init?(coder: NSCoder) {
    fatalError("Create AgentStylePickerView in code.")
  }

  override var options: [String: Any] {
    var options = super.options
    options["preview"] = showsPreview
    options["labels"] = readLabels() ?? NSNull()

    return options
  }

  override func receive(_ type: String, _ message: [String: Any]) {
    if type == "pick",
      let id = message["artStyle"] as? String,
      let style = AgentArtStyle(rawValue: id)
    {
      artStyle = style
      onPick?(style)
    }
  }

  private func readLabels() -> Any? {
    guard let labels else {
      return nil
    }

    let texts = try? JSONSerialization.jsonObject(with: Data(labels.utf8))
    assert(texts is [String: Any], "The labels must be a JSON object.")

    return texts
  }
}
