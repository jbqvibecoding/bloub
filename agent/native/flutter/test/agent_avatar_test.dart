import 'dart:convert';

import 'package:agent_avatar/agent_avatar.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_inappwebview_platform_interface/flutter_inappwebview_platform_interface.dart';
import 'package:flutter_test/flutter_test.dart';

/// Records what the widget does with its web views.
class FakePlatform extends InAppWebViewPlatform {
  final pages = <FakePage>[];

  @override
  PlatformInAppWebViewWidget createPlatformInAppWebViewWidget(
    PlatformInAppWebViewWidgetCreationParams params,
  ) => FakeView(this, params);
}

class FakeView extends PlatformInAppWebViewWidget {
  FakeView(this.platform, super.params) : super.implementation();

  final FakePlatform platform;
  FakePage? page;

  @override
  Widget build(BuildContext context) {
    if (page == null) {
      final created = page = FakePage(this);
      platform.pages.add(created);
      WidgetsBinding.instance.addPostFrameCallback(
        (_) => params.onWebViewCreated!(controllerFromPlatform(created)),
      );
    }

    return const SizedBox.expand();
  }

  @override
  T controllerFromPlatform<T>(PlatformInAppWebViewController controller) =>
      params.controllerFromPlatform!(controller) as T;

  @override
  void dispose() => page?.isDisposed = true;
}

class FakePage extends PlatformInAppWebViewController {
  FakePage(this.view) : super.implementation(const PlatformInAppWebViewControllerCreationParams(id: 0));

  final FakeView view;
  final calls = <String>[];
  String html = '';
  bool isDisposed = false;
  late JavaScriptHandlerCallback _handler;

  /// Deliver a message from the page.
  void send(String type, [Map<String, Object?> fields = const {}]) => _handler([
    jsonEncode({'type': type, ...fields}),
  ]);

  @override
  void addJavaScriptHandler({required String handlerName, required JavaScriptHandlerCallback callback}) =>
      _handler = callback;

  @override
  Future<dynamic> evaluateJavascript({required String source, ContentWorld? contentWorld}) async =>
      calls.add(source.replaceFirst(RegExp(r'^window\.\w+\?\.'), ''));

  @override
  Future<void> loadData({
    required String data,
    String mimeType = 'text/html',
    String encoding = 'utf8',
    WebUri? baseUrl,
    Uri? androidHistoryUrl,
    WebUri? historyUrl,
    Uri? iosAllowingReadAccessTo,
    WebUri? allowingReadAccessTo,
  }) async => html = data;
}

void main() {
  late FakePlatform platform;

  setUp(() {
    InAppWebViewPlatform.instance = platform = FakePlatform();

    // A future cached by one test never completes in the next.
    rootBundle.clear();
  });

  /// Show an avatar of 200 pixels and wait until its page has the HTML.
  Future<FakePage> show(WidgetTester tester, Widget avatar) async {
    await tester.pumpWidget(
      Directionality(
        textDirection: TextDirection.ltr,
        child: Center(child: SizedBox(width: 200, child: avatar)),
      ),
    );

    // Flutter decodes large text assets in another isolate.
    for (var i = 0; i < 200 && platform.pages.last.html.isEmpty; i++) {
      await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 10)));
      await tester.pump();
    }

    return platform.pages.last;
  }

  testWidgets('starts in its state and stays square', (tester) async {
    final page = await show(
      tester,
      const AgentAvatar(state: AgentState.working, progress: 0.4, coat: '</script>'),
    );
    expect(tester.getSize(find.byType(AgentAvatar)), const Size(200, 200));
    expect(
      page.html,
      contains(
        '<head><script>window.agentAvatarOptions = '
        r'{...{"state":"working","progress":0.4,"shape":"round","material":"fur",'
        r'"artStyle":"original","color":"<\/script>"}, doodle: null}',
      ),
    );
    expect(page.html, contains('window.agentAvatarHost'));
  });

  testWidgets('repeats changes made while the page was loading', (tester) async {
    final controller = AgentAvatarController();
    await show(tester, AgentAvatar(controller: controller));
    final page = await show(
      tester,
      AgentAvatar(state: AgentState.listening, progress: double.nan, controller: controller),
    );
    controller.level = 0.5;
    expect(platform.pages, hasLength(1));
    expect(page.calls, isEmpty);

    page.send('ready');
    expect(page.calls, [
      'update({...{"state":"listening","progress":null,"shape":"round","material":"fur",'
          '"artStyle":"original","color":null}, doodle: null})',
      'level(0.5)',
    ]);
    page.calls.clear();
    controller.level = null;
    controller.play(AgentGesture.nod);
    await show(
      tester,
      AgentAvatar(
        state: AgentState.speaking,
        shape: AgentShape.ghost,
        material: AgentMaterial.clay,
        artStyle: AgentArtStyle.neon,
        controller: controller,
      ),
    );
    expect(page.calls, [
      'level(null)',
      'play("nod")',
      'update({"state":"speaking","progress":null,"shape":"ghost","material":"clay",'
          '"artStyle":"neon","color":null})',
    ]);

    await tester.pumpWidget(const SizedBox());
    controller.play(AgentGesture.hello);
    page.send('ready');
    expect(page.calls, hasLength(3));
    expect(page.isDisposed, isTrue);
  });

  testWidgets('describes the state and reports taps', (tester) async {
    var taps = 0;
    final page = await show(tester, AgentAvatar(state: AgentState.asking, onTap: () => taps++));
    final semantics = find.semantics.byLabel('Needs you');
    page.send('tap');
    tester.semantics.tap(semantics);
    expect(taps, 2);

    // A list keeps its touches, and the avatar still reports taps.
    await show(tester, AgentAvatar(label: '需要确认', interactive: false, onTap: () => taps++));
    expect(find.semantics.byLabel('需要确认'), findsOne);
    await tester.tap(find.byType(AgentAvatar));
    expect(taps, 3);
    expect(platform.pages, hasLength(1));
  });

  testWidgets('shows the list of art styles and reports each choice', (tester) async {
    final picked = <AgentArtStyle>[];
    final page = await show(
      tester,
      AgentStylePicker(shape: AgentShape.cloud, labels: const {'search': 'Rechercher'}, onPick: picked.add),
    );
    expect(
      page.html,
      contains(
        '<head><script>window.agentStylePickerOptions = '
        '{...{"artStyle":"original","shape":"cloud","material":"fur","color":null,"preview":true,'
        '"labels":{"search":"Rechercher"},"theme":"light"}, doodle: null}',
      ),
    );
    page.send('ready');
    page.calls.clear();
    page.send('pick', {'artStyle': 'hatched'});
    expect(picked, [AgentArtStyle.hatched]);

    await show(
      tester,
      const AgentStylePicker(
        artStyle: AgentArtStyle.hatched,
        coat: 'coral',
        showsPreview: false,
        brightness: Brightness.dark,
      ),
    );
    expect(page.calls, [
      'update({"artStyle":"hatched","shape":"round","material":"fur","color":"coral","preview":false,'
          '"labels":null,"theme":"dark"})',
    ]);
    expect(platform.pages, hasLength(1));
  });

  testWidgets('shows the drawing pad and passes on what people make', (tester) async {
    final drawn = <String?>[];
    final saved = <String>[];
    final files = <AgentFile>[];
    final page = await show(tester, AgentDoodlePad(doodle: 'first', onChanged: drawn.add));
    const options =
        '"material":"fur","artStyle":"original","color":null,"share":false,"save":false,"labels":null,'
        '"theme":"light"';
    expect(page.html, contains('window.agentDoodlePadOptions = {...{$options}, doodle: "first"}'));

    // The drawing on the page is newer than the one that an app stores a moment later.
    page.send('ready');
    page.calls.clear();
    page.send('change', {'doodle': 'second'});
    await show(tester, AgentDoodlePad(doodle: 'first', coat: 'coral', onChanged: drawn.add));
    await show(tester, AgentDoodlePad(doodle: 'second', coat: 'coral', onChanged: drawn.add));
    expect(page.calls, ['update({${options.replaceFirst('null', '"coral"')}})']);
    page.calls.clear();
    await show(tester, AgentDoodlePad(coat: 'coral', onSave: saved.add, onFile: files.add));
    expect(page.calls.first, contains('"share":true,"save":true'));
    expect(page.calls.last, 'update({"doodle":null})');

    page.send('change', {'doodle': null});
    page.send('save', {'doodle': 'third'});
    page.send('file', {'name': 'my-bot.png', 'mime': 'image/png', 'data': 'iVBORw=='});
    expect(drawn, ['second']);
    expect(saved, ['third']);
    expect(files.single.name, 'my-bot.png');
    expect(files.single.type, 'image/png');
    expect(files.single.bytes, [137, 80, 78, 71]);
  });

  testWidgets('leaves the movements of a finger to the page', (tester) async {
    final page = await show(tester, const AgentAvatar());

    // The plugin withholds them on Android when it has to keep the page from scrolling.
    expect(
      page.view.params.initialSettings!.disableVerticalScroll,
      defaultTargetPlatform != TargetPlatform.android,
    );
  }, variant: const TargetPlatformVariant({TargetPlatform.android, TargetPlatform.iOS}));

  testWidgets('starts another page after the system ended the first', (tester) async {
    const pad = AgentDoodlePad(doodle: 'first');
    final first = await show(tester, pad);
    first.send('ready');
    first.send('change', {'doodle': 'second'});
    first.view.params.onWebContentProcessDidTerminate!(first.view.controllerFromPlatform(first));
    await tester.pump();
    final second = await show(tester, pad);
    expect(platform.pages, hasLength(2));
    expect(first.isDisposed, isTrue);
    expect(second.html, contains('doodle: "second"'));
    second.send('ready');
    expect(second.calls.single, endsWith('doodle: "second"})'));
  });
}
