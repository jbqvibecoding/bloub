import SwiftUI

/// Drawing pad on which people make their own bot.
///
/// ```swift
/// @AppStorage("doodle") private var doodle: String?
///
/// AgentDoodlePad(doodle: $doodle)
/// AgentAvatar(.idle, doodle: doodle)
/// ```
///
/// An outline puffs up into a body. People can then pull out arms, press dents, add stickers and share a
/// picture or a short film. Pictures and films go to the share sheet of the system.
///
/// Add `.interactiveDismissDisabled()` to the pad in a sheet, or a line downward can close it.
public struct AgentDoodlePad: View {
  @Binding private var doodle: String?
  private let material: AgentMaterial
  private let artStyle: AgentArtStyle
  private let color: String?
  private let showsShare: Bool
  private let labels: String?
  private let onSave: ((String) -> Void)?
  private let onFile: ((URL) -> Void)?

  /// - Parameters:
  ///   - doodle: The drawing as text, or `nil` for empty paper.
  ///   - material: What the bot is made of.
  ///   - artStyle: How the bot is drawn.
  ///   - color: Name of a preset coat or a color such as `#4f6bff`. `nil` takes the colors of the art
  ///     style.
  ///   - showsShare: Offer a picture and a short film of the bot.
  ///   - labels: Texts in another language as JSON, such as `{"undo": "Annuler"}`.
  ///   - onSave: Adds a Save button and is called with the drawing when someone presses it.
  ///   - onFile: Called with a finished picture or film instead of the share sheet. Move the file if you
  ///     keep it, because the next one takes its place.
  public init(
    doodle: Binding<String?>,
    material: AgentMaterial = .fur,
    artStyle: AgentArtStyle = .original,
    color: String? = nil,
    showsShare: Bool = true,
    labels: String? = nil,
    onSave: ((String) -> Void)? = nil,
    onFile: ((URL) -> Void)? = nil
  ) {
    _doodle = doodle
    self.material = material
    self.artStyle = artStyle
    self.color = color
    self.showsShare = showsShare
    self.labels = labels
    self.onSave = onSave
    self.onFile = onFile
  }

  public var body: some View {
    PadHost(
      doodle: $doodle,
      material: material,
      artStyle: artStyle,
      color: color,
      showsShare: showsShare,
      labels: labels,
      onSave: onSave,
      onFile: onFile
    )
  }
}

private struct PadHost {
  @Binding var doodle: String?
  let material: AgentMaterial
  let artStyle: AgentArtStyle
  let color: String?
  let showsShare: Bool
  let labels: String?
  let onSave: ((String) -> Void)?
  let onFile: ((URL) -> Void)?

  @MainActor
  func makeView() -> AgentDoodlePadView {
    let view = AgentDoodlePadView(
      doodle: doodle,
      material: material,
      artStyle: artStyle,
      color: color,
      showsShare: showsShare,
      labels: labels
    )
    update(view)

    return view
  }

  @MainActor
  func update(_ view: AgentDoodlePadView) {
    view.adopt(doodle)
    view.material = material
    view.artStyle = artStyle
    view.color = color
    view.showsShare = showsShare
    view.labels = labels
    view.onChange = { doodle = $0 }
    view.onSave = onSave
    view.onFile = onFile
  }
}

#if canImport(UIKit)
  extension PadHost: UIViewRepresentable {
    func makeUIView(context: Context) -> AgentDoodlePadView {
      makeView()
    }

    func updateUIView(_ view: AgentDoodlePadView, context: Context) {
      update(view)
    }
  }
#else
  extension PadHost: NSViewRepresentable {
    func makeNSView(context: Context) -> AgentDoodlePadView {
      makeView()
    }

    func updateNSView(_ view: AgentDoodlePadView, context: Context) {
      update(view)
    }
  }
#endif
