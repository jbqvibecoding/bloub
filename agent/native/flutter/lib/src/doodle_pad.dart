import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/widgets.dart';

import 'page_view.dart';
import 'types.dart';

/// A picture or a film that someone made on the drawing pad.
class AgentFile {
  const AgentFile({required this.name, required this.type, required this.bytes});

  /// Name with an ending, such as `my-bot.png`.
  final String name;

  /// MIME type, such as `image/png`.
  final String type;

  final Uint8List bytes;
}

/// Drawing pad on which people make their own bot.
///
/// ```dart
/// AgentDoodlePad(
///   doodle: doodle,
///   onChanged: (value) => setState(() => doodle = value),
/// )
/// ```
///
/// An outline puffs up into a body. People can then pull out arms, press dents and add stickers. Pass the
/// drawing to an `AgentAvatar` to meet the same bot there.
class AgentDoodlePad extends StatelessWidget {
  const AgentDoodlePad({
    super.key,
    this.doodle,
    this.onChanged,
    this.material = AgentMaterial.fur,
    this.artStyle = AgentArtStyle.original,
    this.coat,
    this.onSave,
    this.onFile,
    this.labels,
    this.brightness,
  });

  /// The drawing as text, or `null` for empty paper.
  final String? doodle;

  /// Called after each change. Pass the drawing on as [doodle] and store it.
  final ValueChanged<String?>? onChanged;

  /// What the bot is made of.
  final AgentMaterial material;

  /// How the bot is drawn.
  final AgentArtStyle artStyle;

  /// Name of a preset coat, such as `coral`, or a color such as `#4f6bff`. Defaults to the colors of the
  /// art style.
  final String? coat;

  /// Adds a Save button and is called with the drawing when someone presses it.
  final ValueChanged<String>? onSave;

  /// Adds a Share button and is called with a finished picture or film.
  final ValueChanged<AgentFile>? onFile;

  /// Texts in another language, such as `{'undo': 'Annuler'}`. The others stay English.
  final Map<String, Object?>? labels;

  /// Suit a light or a dark background. Follows the system by default.
  final Brightness? brightness;

  void _receive(Map<String, dynamic> message) {
    switch (message['type']) {
      case 'change':
        onChanged?.call(message['doodle'] as String?);
      case 'save':
        onSave?.call(message['doodle'] as String);
      case 'file':
        onFile?.call(
          AgentFile(
            name: message['name'] as String,
            type: message['mime'] as String,
            bytes: base64Decode(message['data'] as String),
          ),
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    final options = {
      'material': material.name,
      'artStyle': artStyle.name,
      'color': coat,
      'share': onFile != null,
      'save': onSave != null,
      'labels': labels,
      'theme': (brightness ?? MediaQuery.platformBrightnessOf(context)).name,
    };

    return AgentPageView(
      bridge: 'agentDoodlePad',
      doodle: doodle,
      options: jsonEncode(options),
      onMessage: _receive,
    );
  }
}
