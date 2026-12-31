import 'dart:convert';

import 'package:flutter/widgets.dart';

import 'page_view.dart';
import 'types.dart';

/// List of all art styles, for example for the settings of your app.
///
/// ```dart
/// AgentStylePicker(
///   artStyle: artStyle,
///   onPick: (value) => setState(() => artStyle = value),
/// )
/// ```
///
/// Each entry shows the character in your shape, material and color. The list scrolls by itself, so give
/// it a height inside another list.
class AgentStylePicker extends StatelessWidget {
  const AgentStylePicker({
    super.key,
    this.artStyle = AgentArtStyle.original,
    this.onPick,
    this.shape = AgentShape.round,
    this.doodle,
    this.material = AgentMaterial.fur,
    this.coat,
    this.showsPreview = true,
    this.labels,
    this.brightness,
  });

  /// The chosen style.
  final AgentArtStyle artStyle;

  /// Called when someone chooses another style. Pass it on as [artStyle] and store it.
  final ValueChanged<AgentArtStyle>? onPick;

  /// Outline of the character in the pictures.
  final AgentShape shape;

  /// A drawing from `AgentDoodlePad` that becomes the body and replaces [shape].
  final String? doodle;

  /// What the character in the pictures is made of.
  final AgentMaterial material;

  /// Name of a preset coat, such as `coral`, or a color such as `#4f6bff`. By default, each style shows its
  /// own colors.
  final String? coat;

  /// Show the chosen style on a moving avatar above the list.
  final bool showsPreview;

  /// Texts in another language, such as `{'search': 'Rechercher'}`. The others stay English.
  final Map<String, Object?>? labels;

  /// Suit a light or a dark background. Follows the system by default.
  final Brightness? brightness;

  void _receive(Map<String, dynamic> message) {
    if (message['type'] == 'pick') {
      onPick?.call(AgentArtStyle.values.byName(message['artStyle'] as String));
    }
  }

  @override
  Widget build(BuildContext context) {
    final options = {
      'artStyle': artStyle.name,
      'shape': shape.name,
      'material': material.name,
      'color': coat,
      'preview': showsPreview,
      'labels': labels,
      'theme': (brightness ?? MediaQuery.platformBrightnessOf(context)).name,
    };

    return AgentPageView(
      bridge: 'agentStylePicker',
      doodle: doodle,
      options: jsonEncode(options),
      acceptsText: true,
      onMessage: _receive,
    );
  }
}
