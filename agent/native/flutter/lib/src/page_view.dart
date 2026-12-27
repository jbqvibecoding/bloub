import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_inappwebview/flutter_inappwebview.dart';

/// Transparent web view with the bundled page, which starts with the options and follows them.
class AgentPageView extends StatefulWidget {
  const AgentPageView({
    super.key,
    required this.bridge,
    required this.options,
    required this.onMessage,
    this.acceptsText = false,
  });

  /// Object of the page that takes calls. The page draws what belongs to it.
  final String bridge;

  /// Everything the page needs to draw, as JSON.
  final String options;

  /// Called for each message of the page.
  final void Function(Map<String, dynamic> message) onMessage;

  /// Whether people type into the page.
  final bool acceptsText;

  @override
  State<AgentPageView> createState() => AgentPageViewState();
}

class AgentPageViewState extends State<AgentPageView> {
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

  /// Call the page with an argument in JSON. Nothing happens while it is loading.
  void call(String function, String argument) {
    final web = _web;

    if (_isReady && web != null) {
      unawaited(web.evaluateJavascript(source: 'window.${widget.bridge}?.$function($argument)'));
    }
  }

  @override
  void didUpdateWidget(AgentPageView oldWidget) {
    super.didUpdateWidget(oldWidget);

    if (widget.options != oldWidget.options) {
      call('update', widget.options);
    }
  }

  InAppWebViewSettings _createSettings() {
    // The page as a whole never scrolls. On Android, however, the plugin would withhold every movement of
    // a finger from the page, such as a swipe through a list or over the fur.
    final isFixed = defaultTargetPlatform != TargetPlatform.android;

    return InAppWebViewSettings(
      transparentBackground: true,
      supportZoom: false,
      disableContextMenu: !widget.acceptsText,
      disableHorizontalScroll: isFixed,
      disableVerticalScroll: isFixed,
      horizontalScrollBarEnabled: false,
      verticalScrollBarEnabled: false,
      overScrollMode: OverScrollMode.NEVER,
      disallowOverScroll: true,
      allowsLinkPreview: false,
      isTextInteractionEnabled: widget.acceptsText,

      // The page is part of the app and loads nothing else.
      blockNetworkLoads: true,
      allowFileAccess: false,
      allowContentAccess: false,
      isInspectable: kDebugMode,
    );
  }

  InAppWebView _createPage() => InAppWebView(
    key: UniqueKey(),
    initialSettings: _createSettings(),

    // Petting the character or scrolling the list must not scroll what surrounds it.
    gestureRecognizers: const {Factory<OneSequenceGestureRecognizer>(EagerGestureRecognizer.new)},
    onWebViewCreated: _load,
    onRenderProcessGone: (_, _) => _restart(),
    onWebContentProcessDidTerminate: (_) => _restart(),
  );

  Future<void> _load(InAppWebViewController web) async {
    _web = web;

    // Listen before the page loads. It says only once that it is ready.
    web.addJavaScriptHandler(
      handlerName: 'agentAvatar',
      callback: (arguments) {
        // A message may be on its way while the widget or the page goes away.
        if (mounted && _web == web) {
          _receive(jsonDecode(arguments.first as String) as Map<String, dynamic>);
        }
      },
    );
    final page = await rootBundle.loadString('packages/agent_avatar/assets/agent-avatar.html');

    if (!mounted || _web != web) {
      return;
    }

    // Start in the right state instead of changing to it after the first frame.
    final options = widget.options.replaceAll('</', r'<\/');
    final script = 'window.${widget.bridge}Options = $options\n$_host';
    await web.loadData(
      data: page.replaceFirst('<head>', '<head><script>$script</script>'),
      baseUrl: WebUri('https://agent-avatar.invalid/'),
    );
  }

  void _receive(Map<String, dynamic> message) {
    if (message['type'] == 'ready') {
      // Repeat what changed while the page was loading.
      _isReady = true;
      call('update', widget.options);
    }

    widget.onMessage(message);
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

  @override
  Widget build(BuildContext context) => _page;
}
