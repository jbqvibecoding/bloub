import SwiftUI

/// Animated avatar that shows what an agent is doing.
///
/// ```swift
/// AgentAvatar(.working, progress: 0.4)
///   .frame(width: 96)
/// ```
public struct AgentAvatar: View {
  private let state: AgentState
  private let progress: Double?
  private let shape: AgentShape
  private let doodle: String?
  private let material: AgentMaterial
  private let artStyle: AgentArtStyle
  private let color: String?
  private let label: String?
  private let controller: AgentAvatarController?
  private let action: (() -> Void)?

  /// - Parameters:
  ///   - state: What the agent is doing.
  ///   - progress: Completed share of the task from 0 to 1 while `working`, if known.
  ///   - shape: Outline of the body.
  ///   - doodle: A drawing from `AgentDoodlePad` that becomes the body and replaces `shape`.
  ///   - material: What the character is made of.
  ///   - artStyle: How the character is drawn.
  ///   - color: Name of a preset coat or a color such as `#4f6bff`. `nil` takes the colors of the art
  ///     style.
  ///   - label: Describes the state to VoiceOver. Defaults to English.
  ///   - controller: Sends loudness and reactions to this avatar.
  ///   - action: Called after a click or tap on the character.
  public init(
    _ state: AgentState,
    progress: Double? = nil,
    shape: AgentShape = .round,
    doodle: String? = nil,
    material: AgentMaterial = .fur,
    artStyle: AgentArtStyle = .original,
    color: String? = nil,
    label: String? = nil,
    controller: AgentAvatarController? = nil,
    action: (() -> Void)? = nil
  ) {
    self.state = state
    self.progress = progress
    self.shape = shape
    self.doodle = doodle
    self.material = material
    self.artStyle = artStyle
    self.color = color
    self.label = label
    self.controller = controller
    self.action = action
  }

  public var body: some View {
    AvatarHost(
      state: state,
      progress: progress,
      shape: shape,
      doodle: doodle,
      material: material,
      artStyle: artStyle,
      color: color,
      controller: controller,
      action: action
    )
    .aspectRatio(1, contentMode: .fit)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(label ?? state.label))
    .accessibilityAddTraits(action == nil ? .isImage : .isButton)
    .accessibilityAction { action?() }
  }
}

/// Reaches a visible avatar for values that change too often for view state.
///
/// Keep it in `@State` and pass it to `AgentAvatar`.
@MainActor
public final class AgentAvatarController {
  fileprivate weak var view: AgentAvatarView? {
    didSet {
      view?.level = level
    }
  }

  /// Loudness of the microphone or the voice from 0 to 1. `nil` imitates a voice.
  public var level: Double? {
    didSet {
      view?.level = level
    }
  }

  public init() {}

  /// Play a short reaction over the current state.
  public func play(_ gesture: AgentGesture) {
    view?.play(gesture)
  }
}

private struct AvatarHost {
  let state: AgentState
  let progress: Double?
  let shape: AgentShape
  let doodle: String?
  let material: AgentMaterial
  let artStyle: AgentArtStyle
  let color: String?
  let controller: AgentAvatarController?
  let action: (() -> Void)?

  @MainActor
  func makeView() -> AgentAvatarView {
    let view = AgentAvatarView(
      state: state,
      progress: progress,
      shape: shape,
      doodle: doodle,
      material: material,
      artStyle: artStyle,
      color: color
    )
    update(view)

    return view
  }

  @MainActor
  func update(_ view: AgentAvatarView) {
    view.state = state
    view.progress = progress
    view.shape = shape
    view.doodle = doodle
    view.material = material
    view.artStyle = artStyle
    view.color = color
    view.onTap = action

    if controller?.view !== view {
      controller?.view = view
    }
  }
}

#if canImport(UIKit)
  extension AvatarHost: UIViewRepresentable {
    func makeUIView(context: Context) -> AgentAvatarView {
      makeView()
    }

    func updateUIView(_ view: AgentAvatarView, context: Context) {
      update(view)
    }
  }
#else
  extension AvatarHost: NSViewRepresentable {
    func makeNSView(context: Context) -> AgentAvatarView {
      makeView()
    }

    func updateNSView(_ view: AgentAvatarView, context: Context) {
      update(view)
    }
  }
#endif
