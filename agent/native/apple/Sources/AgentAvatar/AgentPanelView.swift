import Foundation

/// What `AgentStylePickerView` and `AgentDoodlePadView` share: texts that people read.
@MainActor
public class AgentPanelView: AgentPageView {
  /// Texts in another language as JSON, such as `{"search": "Rechercher"}`. The others stay English.
  public var labels: String? {
    didSet {
      if labels != oldValue {
        setNeedsUpdate()
      }
    }
  }

  init(
    bridge: String,
    shape: AgentShape,
    doodle: String?,
    material: AgentMaterial,
    artStyle: AgentArtStyle,
    color: String?,
    labels: String?
  ) {
    self.labels = labels
    super.init(
      bridge: bridge,
      shape: shape,
      doodle: doodle,
      material: material,
      artStyle: artStyle,
      color: color
    )
  }

  @available(*, unavailable)
  public required init?(coder: NSCoder) {
    fatalError("Create this view in code.")
  }

  override var options: [String: Any] {
    var options = super.options
    options["labels"] = texts ?? NSNull()

    return options
  }

  /// The labels as an object.
  var texts: [String: Any]? {
    guard let labels else {
      return nil
    }

    let texts = try? JSONSerialization.jsonObject(with: Data(labels.utf8)) as? [String: Any]
    assert(texts != nil, "The labels must be a JSON object.")

    return texts
  }
}
