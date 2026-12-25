/// Animated furry avatar that shows what a personal agent is doing.
library;

import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_inappwebview/flutter_inappwebview.dart';

/// What the agent is doing. The names match the states of the web avatar.
enum AgentState {
  /// Nothing to do. The avatar breathes and looks around.
  idle('Idle'),

  /// The microphone is open.
  listening('Listening'),

  /// The request arrived and no output exists yet.
  thinking('Thinking'),

  /// Tools are running. Pass `progress` when the amount of work is known.
  working('Working'),

  /// The answer is streaming or being read aloud.
  speaking('Speaking'),

  /// The agent cannot continue without an answer or an approval.
  asking('Needs you'),

  /// A result or message is waiting to be opened.
  notify('New message'),

  /// The task just finished.
  success('Done'),

  /// The task stopped with an error.
  failed('Failed'),

  /// The agent is offline, paused or outside its working hours.
  asleep('Asleep');

  const AgentState(this.label);

  /// English description for assistive technology.
  final String label;
}

/// A short reaction that plays over the current state.
enum AgentGesture { hello, nod, shake }

/// Outline of the body. The names match the shapes of the web avatar.
enum AgentShape {
  /// A ball that is a little wider than tall and rests on a flat base.
  round,
  circle,
  squircle,
  hexagon,

  /// A hexagon with very soft corners.
  cushion,
  triangle,

  /// A pill that lies on its side.
  capsule,
  cloud,
  droplet,

  /// A dome with a wavy hem.
  ghost,

  /// A wide bell with a scalloped edge.
  jellyfish,

  /// A round head on four feet.
  octopus,
}

/// What the character is made of. The names match the materials of the web avatar.
enum AgentMaterial {
  /// Long shaggy fur that falls from the crown.
  fur,

  /// The dense, very fine fibers of a cuddly toy.
  plush,

  /// Small curls like those of a poodle.
  curly,

  /// A short upright pile that glows along the outline.
  velvet,

  /// Matte modeling clay with fingerprints.
  clay,

  /// Clear fruit jelly with bubbles. It wobbles more than the others.
  jelly,
}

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
    this.material = AgentMaterial.fur,
    this.coat = 'blue',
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

  /// What the character is made of.
  final AgentMaterial material;

  /// Name of a preset coat, such as `coral`, or a color such as `#4f6bff`.
  final String coat;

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
  static final _settings = InAppWebViewSettings(
    transparentBackground: true,
    supportZoom: false,
    disableContextMenu: true,
    disableHorizontalScroll: true,
    disableVerticalScroll: true,
    horizontalScrollBarEnabled: false,
    verticalScrollBarEnabled: false,
    overScrollMode: OverScrollMode.NEVER,
    disallowOverScroll: true,
    allowsLinkPreview: false,
    isTextInteractionEnabled: false,

    // The page is part of the app and loads nothing else.
    blockNetworkLoads: true,
    allowFileAccess: false,
    allowContentAccess: false,
    isInspectable: kDebugMode,
  );

  /// Forward messages to `_receive`, also before the plugin has set up its channel.
  static const _host = '''
window.agentAvatarHost = {
  postMessage(text) {
    const send = () => window.flutter_inappwebview.callHandler('agentAvatar', text)
    if (window.flutter_inappwebview?.callHandler) {
      send()
    } else {
      addEventListener('flutterInAppWebViewPlatformReady', send, { once: true })
    }
  },
}''';

  /// The same widget for every build. The plugin releases only the web view of the latest one.
  late InAppWebView _page = _createPage();
  InAppWebViewController? _web;
  bool _isReady = false;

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

    if (!mapEquals(_describe(widget), _describe(old))) {
      _call('update', _describe(widget));
    }
  }

  @override
  void dispose() {
    widget.controller?._detach(this);
    super.dispose();
  }

  /// The options of the page.
  static Map<String, Object?> _describe(AgentAvatar avatar) => {
    'state': avatar.state.name,
    'progress': _finite(avatar.progress),
    'shape': avatar.shape.name,
    'material': avatar.material.name,
    'color': avatar.coat,
  };

  /// JSON has no infinity and no NaN.
  static double? _finite(double? value) => value != null && value.isFinite ? value : null;

  void _sendLevel() => _call('level', _finite(widget.controller?.level));

  void _call(String function, Object? argument) {
    final web = _web;

    if (_isReady && web != null) {
      unawaited(web.evaluateJavascript(source: 'window.agentAvatar?.$function(${jsonEncode(argument)})'));
    }
  }

  Future<void> _load(InAppWebViewController web) async {
    _web = web;

    // Listen before the page loads. It says only once that it is ready.
    web.addJavaScriptHandler(
      handlerName: 'agentAvatar',
      callback: (arguments) {
        // A message may be on its way while the widget or the page goes away.
        if (mounted && _web == web) {
          _receive(arguments);
        }
      },
    );
    final page = await rootBundle.loadString('packages/agent_avatar/assets/agent-avatar.html');

    if (!mounted || _web != web) {
      return;
    }

    // Start in the right state instead of changing to it after the first frame.
    final options = jsonEncode(_describe(widget)).replaceAll('</', r'<\/');
    final script = 'window.agentAvatarOptions = $options\n$_host';
    await web.loadData(
      data: page.replaceFirst('<head>', '<head><script>$script</script>'),
      baseUrl: WebUri('https://agent-avatar.invalid/'),
    );
  }

  void _receive(List<dynamic> arguments) {
    final message = jsonDecode(arguments.first as String) as Map<String, dynamic>;

    if (message['type'] == 'ready') {
      // Repeat what changed while the page was loading.
      _isReady = true;
      _call('update', _describe(widget));
      _sendLevel();
    } else if (message['type'] == 'tap') {
      widget.onTap?.call();
    }
  }

  /// The system ends the process of a web view when memory runs out. Start another one.
  void _restart() {
    if (!mounted) {
      return;
    }

    setState(() {
      _web = null;
      _isReady = false;
      _page = _createPage();
    });
  }

  InAppWebView _createPage() => InAppWebView(
    key: UniqueKey(),
    initialSettings: _settings,

    // Petting the character must not scroll the list around it.
    gestureRecognizers: const {Factory<OneSequenceGestureRecognizer>(EagerGestureRecognizer.new)},
    onWebViewCreated: _load,
    onRenderProcessGone: (_, _) => _restart(),
    onWebContentProcessDidTerminate: (_) => _restart(),
  );

  @override
  Widget build(BuildContext context) {
    final onTap = widget.onTap;

    // A page that ignores touches cannot report taps.
    final tapsOutside = !widget.interactive && onTap != null;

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
            child: IgnorePointer(ignoring: !widget.interactive, child: _page),
          ),
        ),
      ),
    );
  }
}
