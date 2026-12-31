import Foundation
import WebKit

#if canImport(UIKit)
  import UIKit
#else
  import AppKit
  import Security
#endif

/// Drawing pad for UIKit and AppKit. What people draw comes to life as their own bot. Use
/// `AgentDoodlePad` in SwiftUI.
///
/// `doodle` holds the drawing. Give it to an `AgentAvatarView` to meet the same bot there.
///
/// On an iPhone, a line downward can close a sheet that holds the pad. Set `isModalInPresentation` on its
/// view controller to prevent this.
@MainActor
public final class AgentDoodlePadView: AgentPanelView {
  /// Offer a picture and a short film of the bot.
  public var showsShare: Bool {
    didSet {
      if showsShare != oldValue {
        setNeedsUpdate()
      }
    }
  }

  /// Called after each change with the new drawing, or `nil` for empty paper. `doodle` has changed
  /// already.
  public var onChange: ((String?) -> Void)?

  /// Called when someone presses Save. The button appears once you set this.
  public var onSave: ((String) -> Void)? {
    didSet {
      if (onSave == nil) != (oldValue == nil) {
        setNeedsUpdate()
      }
    }
  }

  /// Called with a finished picture or film, which would otherwise go to the share sheet of the system.
  /// Move the file if you keep it, because the next one takes its place.
  public var onFile: ((URL) -> Void)?

  /// The drawing that SwiftUI passed on last.
  private var given: String?

  public init(
    doodle: String? = nil,
    material: AgentMaterial = .fur,
    artStyle: AgentArtStyle = .original,
    color: String? = nil,
    showsShare: Bool = true,
    labels: String? = nil
  ) {
    self.showsShare = showsShare
    super.init(
      bridge: "agentDoodlePad",
      shape: .round,
      doodle: doodle,
      material: material,
      artStyle: artStyle,
      color: color,
      labels: labels
    )
  }

  @available(*, unavailable)
  public required init?(coder: NSCoder) {
    fatalError("Create AgentDoodlePadView in code.")
  }

  /// Take on a drawing from SwiftUI if it is new there. An app may store a change a moment later, so the
  /// drawing from before is no news.
  func adopt(_ next: String?) {
    if next != given {
      given = next
      doodle = next
    }
  }

  override var options: [String: Any] {
    var options = super.options
    options["share"] = showsShare
    options["save"] = onSave != nil

    return options
  }

  override func receive(_ type: String, _ message: [String: Any]) {
    if type == "change" {
      knownDoodle = message["doodle"] as? String
      doodle = knownDoodle
      onChange?(doodle)
    } else if type == "save", let doodle = message["doodle"] as? String {
      onSave?(doodle)
    } else if type == "file",
      let name = message["name"] as? String,
      let text = message["data"] as? String,
      let data = Data(base64Encoded: text)
    {
      deliver(data, as: name)
    }
  }

  /// Hand over a picture or a film as a file, because other apps want its name and its type.
  private func deliver(_ data: Data, as name: String) {
    let folder = FileManager.default.temporaryDirectory.appendingPathComponent("AgentDoodlePad")
    let file = folder.appendingPathComponent(name)

    do {
      try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)

      // This replaces the last file without harm to an app that still reads it.
      try data.write(to: file, options: .atomic)
    } catch {
      assertionFailure("The picture cannot be stored: \(error)")
      return
    }

    if let onFile {
      onFile(file)
    } else {
      share(file)
    }
  }
}

#if canImport(UIKit)
  extension AgentDoodlePadView {
    private func share(_ file: URL) {
      let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)

      // Without this text, the system would stop the app when someone saves to Photos.
      if Bundle.main.object(forInfoDictionaryKey: "NSPhotoLibraryAddUsageDescription") == nil {
        sheet.excludedActivityTypes = [.saveToCameraRoll]
      }

      // An iPad shows a popover, which needs a place.
      if let popover = sheet.popoverPresentationController {
        popover.sourceView = self
        popover.sourceRect = CGRect(x: bounds.midX, y: bounds.midY, width: 0, height: 0)
        popover.permittedArrowDirections = []
      }

      var owner: UIResponder? = self

      while let next = owner, !(next is UIViewController) {
        owner = next.next
      }

      (owner as? UIViewController)?.present(sheet, animated: true)
    }
  }
#else
  extension AgentDoodlePadView: NSSharingServicePickerDelegate {
    private func share(_ file: URL) {
      let picker = NSSharingServicePicker(items: [file])
      picker.delegate = self
      var place = CGRect(x: bounds.midX, y: bounds.midY, width: 1, height: 1)

      // The cursor is still over the button in the page.
      if let cursor = window?.mouseLocationOutsideOfEventStream {
        let point = convert(cursor, from: nil)
        place.origin = bounds.contains(point) ? point : place.origin
      }

      picker.show(relativeTo: place, of: self, preferredEdge: .minY)
    }

    /// Add a way to save the file, because the system only offers other apps.
    public func sharingServicePicker(
      _ sharingServicePicker: NSSharingServicePicker,
      sharingServicesForItems items: [Any],
      proposedSharingServices proposedServices: [NSSharingService]
    ) -> [NSSharingService] {
      guard canSave, let file = items.first as? URL else {
        return proposedServices
      }

      let icon = NSImage(systemSymbolName: "square.and.arrow.down", accessibilityDescription: nil)
      let save = NSSharingService(
        title: "\(texts?["save"] as? String ?? "Save")…",
        image: icon ?? NSImage(),
        alternateImage: nil
      ) { [weak self] in
        self?.save(file)
      }

      return [save] + proposedServices
    }

    /// Whether the system lets the app show a save panel. A sandboxed app needs permission to write files
    /// that people select.
    private var canSave: Bool {
      guard let task = SecTaskCreateFromSelf(nil) else {
        return false
      }

      func holds(_ entitlement: String) -> Bool {
        SecTaskCopyValueForEntitlement(task, entitlement as CFString, nil) as? Bool ?? false
      }

      return !holds("com.apple.security.app-sandbox")
        || holds("com.apple.security.files.user-selected.read-write")
    }

    private func save(_ file: URL) {
      let panel = NSSavePanel()
      panel.nameFieldStringValue = file.lastPathComponent
      panel.begin { [weak self] response in
        guard response == .OK, let place = panel.url else {
          return
        }

        do {
          try Data(contentsOf: file).write(to: place)
        } catch {
          self?.presentError(error)
        }
      }
    }
  }
#endif
