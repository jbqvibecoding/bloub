import SwiftUI

/// List of all art styles, for example for the settings of your app.
///
/// ```swift
/// AgentStylePicker(selection: $artStyle, shape: .cloud)
///   .frame(height: 480)
/// ```
///
/// Each entry shows the character in your shape, material and color. The list scrolls by itself, so it
/// needs a height inside another scroll view.
public struct AgentStylePicker: View {
  @Binding private var selection: AgentArtStyle
  private let shape: AgentShape
  private let doodle: String?
  private let material: AgentMaterial
  private let color: String?
  private let showsPreview: Bool
  private let labels: String?

  /// - Parameters:
  ///   - selection: The chosen style.
  ///   - shape: Outline of the body.
  ///   - doodle: A drawing from `AgentDoodlePad` that becomes the body and replaces `shape`.
  ///   - material: What the character is made of.
  ///   - color: Name of a preset coat or a color such as `#4f6bff`. `nil` shows the colors of each style.
  ///   - showsPreview: Show the chosen style on a moving avatar above the list.
  ///   - labels: Texts in another language as JSON, such as `{"search": "Rechercher"}`.
  public init(
    selection: Binding<AgentArtStyle>,
    shape: AgentShape = .round,
    doodle: String? = nil,
    material: AgentMaterial = .fur,
    color: String? = nil,
    showsPreview: Bool = true,
    labels: String? = nil
  ) {
    _selection = selection
    self.shape = shape
    self.doodle = doodle
    self.material = material
    self.color = color
    self.showsPreview = showsPreview
    self.labels = labels
  }

  public var body: some View {
    PickerHost(
      selection: $selection,
      shape: shape,
      doodle: doodle,
      material: material,
      color: color,
      showsPreview: showsPreview,
      labels: labels
    )
  }
}

private struct PickerHost {
  @Binding var selection: AgentArtStyle
  let shape: AgentShape
  let doodle: String?
  let material: AgentMaterial
  let color: String?
  let showsPreview: Bool
  let labels: String?

  @MainActor
  func makeView() -> AgentStylePickerView {
    let view = AgentStylePickerView(
      artStyle: selection,
      shape: shape,
      doodle: doodle,
      material: material,
      color: color,
      showsPreview: showsPreview,
      labels: labels
    )
    update(view)

    return view
  }

  @MainActor
  func update(_ view: AgentStylePickerView) {
    view.artStyle = selection
    view.shape = shape
    view.doodle = doodle
    view.material = material
    view.color = color
    view.showsPreview = showsPreview
    view.labels = labels
    view.onPick = { selection = $0 }
  }
}

#if canImport(UIKit)
  extension PickerHost: UIViewRepresentable {
    func makeUIView(context: Context) -> AgentStylePickerView {
      makeView()
    }

    func updateUIView(_ view: AgentStylePickerView, context: Context) {
      update(view)
    }
  }
#else
  extension PickerHost: NSViewRepresentable {
    func makeNSView(context: Context) -> AgentStylePickerView {
      makeView()
    }

    func updateNSView(_ view: AgentStylePickerView, context: Context) {
      update(view)
    }
  }
#endif
