import 'dart:convert';

import 'package:flutter/widgets.dart';

import 'page_view.dart';
import 'types.dart';

/// Reaches a visible avatar for values that change too often for rebuilds.
///
/// Keep it in a [State] and pass it to one [AgentAvatar].
class AgentAvatarController {
  _AgentAvatarState? _avatar;
  double? _level;

  /// Loudness of the microphone or the voice from 0 to 1. `null` imitates a voice.
  double? get level => _level;

  set level(double? value) {
    _level = value;
    _avatar?._sendLevel();
  }

  /// Play a short reaction over the current state.
  void play(AgentGesture gesture) => _avatar?._call('play', gesture.name);

  void _attach(_AgentAvatarState avatar) {
    _avatar = avatar;
    avatar._sendLevel();
  }

  void _detach(_AgentAvatarState avatar) {
    if (_avatar == avatar) {
      _avatar = null;
    }
  }
}

/// Animated avatar that shows what an agent is doing.
///
/// ```dart
/// SizedBox(
///   width: 96,
///   child: AgentAvatar(state: AgentState.working, progress: 0.4),
/// )
/// ```
class AgentAvatar extends StatefulWidget {
  const AgentAvatar({
    super.key,
    this.state = AgentState.idle,
    this.progress,
    this.shape = AgentShape.round,
    this.doodle,
    this.material = AgentMaterial.fur,
    this.artStyle = AgentArtStyle.original,
    this.coat,
    this.label,
    this.interactive = true,
    this.controller,
    this.onTap,
  });

  /// What the agent is doing.
  final AgentState state;

  /// Completed share of the task from 0 to 1 while working, or `null` when it is unknown.
  final double? progress;

  /// Outline of the body.
  final AgentShape shape;

  /// A drawing from `AgentDoodlePad` that becomes the body and replaces [shape].
  final String? doodle;

  /// What the character is made of.
  final AgentMaterial material;

  /// How the character is drawn.
  final AgentArtStyle artStyle;

  /// Name of a preset coat, such as `coral`, or a color such as `#4f6bff`. Defaults to the colors of the
  /// art style.
  final String? coat;

  /// Describes the state to assistive technology. Defaults to English.
  final String? label;

  /// Let people brush and press the body. Turn it off in scrolling lists. Taps still work there.
  final bool interactive;

  /// Sends loudness and reactions to this avatar.
  final AgentAvatarController? controller;

  /// Called after a tap on the character.
  final VoidCallback? onTap;

  @override
  State<AgentAvatar> createState() => _AgentAvatarState();
}

class _AgentAvatarState extends State<AgentAvatar> {
  final _page = GlobalKey<AgentPageViewState>();

  @override
  void initState() {
    super.initState();
    widget.controller?._attach(this);
  }

  @override
  void didUpdateWidget(AgentAvatar old) {
    super.didUpdateWidget(old);

    if (widget.controller != old.controller) {
      old.controller?._detach(this);
      widget.controller?._attach(this);
    }
  }

  @override
  void dispose() {
    widget.controller?._detach(this);
    super.dispose();
  }

  /// JSON has no infinity and no NaN.
  static double? _finite(double? value) => value != null && value.isFinite ? value : null;

  void _sendLevel() => _call('level', _finite(widget.controller?.level));

  void _call(String function, Object? argument) => _page.currentState?.call(function, jsonEncode(argument));

  void _receive(Map<String, dynamic> message) {
    if (message['type'] == 'ready') {
      _sendLevel();
    } else if (message['type'] == 'tap') {
      widget.onTap?.call();
    }
  }

  @override
  Widget build(BuildContext context) {
    final onTap = widget.onTap;

    // A page that ignores touches cannot report taps.
    final tapsOutside = !widget.interactive && onTap != null;
    final options = {
      'state': widget.state.name,
      'progress': _finite(widget.progress),
      'shape': widget.shape.name,
      'material': widget.material.name,
      'artStyle': widget.artStyle.name,
      'color': widget.coat,
    };

    return Semantics(
      container: true,
      label: widget.label ?? widget.state.label,
      image: onTap == null,
      button: onTap != null,
      onTap: onTap,
      child: ExcludeSemantics(
        child: GestureDetector(
          behavior: tapsOutside ? HitTestBehavior.opaque : HitTestBehavior.deferToChild,
          onTap: tapsOutside ? onTap : null,
          child: AspectRatio(
            aspectRatio: 1,
            child: IgnorePointer(
              ignoring: !widget.interactive,
              child: AgentPageView(
                key: _page,
                bridge: 'agentAvatar',
                doodle: widget.doodle,
                options: jsonEncode(options),
                onMessage: _receive,
              ),
            ),
          ),
        ),
      ),
    );
  }
}
