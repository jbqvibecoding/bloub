# Agent avatar

A small character that shows what your personal agent is doing. Give it one of 12 shapes, one of 6 materials and any color. One renderer draws it on macOS, Windows, iOS, Android and the web, so your agent looks and moves the same everywhere.

<p>
  <img src="./icons/stills/idle.png" width="140" alt="A blue fur ball with cream-colored eyes and a bent antenna." />
  <img src="./icons/stills/listening.png" width="140" alt="It listens with large eyes, and sound waves surround the antenna." />
  <img src="./icons/stills/working.png" width="140" alt="It works with narrowed eyes under a ring that shows the progress." />
  <img src="./icons/stills/asking.png" width="140" alt="It tilts its head under a question mark." />
  <img src="./icons/stills/success.png" width="140" alt="It smiles under a check mark." />
</p>

[States](#states) · [Shapes and materials](#shapes-and-materials) · [Web](#web-apps) · [macOS and iOS](#macos-and-ios) · [Windows](#windows) · [Android](#android) · [Electron](#electron) · [Tauri](#tauri) · [React Native](#react-native) · [Flutter](#flutter) · [Other toolkits](#other-toolkits) · [Icons](#icons) · [Test status](#test-status)

## Build and try it

Run these commands from the repository root with Node.js 26.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm --filter agent-avatar dev
```

Open the URL printed by Vite. The demo shows every state, shape, material, color and size, and plays a sample conversation.

The build creates `agent/dist/` and copies the avatar into each folder under `agent/native/`. Git ignores these files. Build again after cloning the repository or changing `agent/src/`.

## Choose a package

| Your app                         | Use                                    | Floating companion | Menu bar or tray icon |
| -------------------------------- | -------------------------------------- | ------------------ | --------------------- |
| SwiftUI, AppKit or UIKit         | [`native/apple`](#macos-and-ios)       | On macOS           | On macOS              |
| WPF                              | [`native/windows`](#windows)           | Yes                | Yes                   |
| Jetpack Compose or Android views | [`native/android`](#android)           | No                 | Status bar icons      |
| Electron                         | [`agent-avatar/electron`](#electron)   | Yes                | Yes                   |
| Tauri                            | [`agent-avatar`](#tauri)               | Example code       | Icon files            |
| React Native                     | [`native/react-native`](#react-native) | No                 | No                    |
| Flutter                          | [`native/flutter`](#flutter)           | No                 | No                    |
| Web, React or Vue                | [`agent-avatar`](#web-apps)            | No                 | No                    |
| WinUI 3, Qt or another toolkit   | [The embed page](#other-toolkits)      | No                 | Icon files            |

The floating companion is a small window that stays above other apps. People can drag it anywhere, its eyes follow the cursor, and clicks beside the body reach the window behind it.

## States

|                                                              | State       | Show it when                                           | What people see                                                                     |
| ------------------------------------------------------------ | ----------- | ------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| <img src="./icons/stills/idle.png" width="72" alt="" />      | `idle`      | There is nothing to do.                                | It breathes, blinks, looks around and follows the pointer.                          |
| <img src="./icons/stills/listening.png" width="72" alt="" /> | `listening` | The microphone is open.                                | It stretches and opens its eyes. Sound waves widen with the voice.                  |
| <img src="./icons/stills/thinking.png" width="72" alt="" />  | `thinking`  | The request arrived, but there is no output yet.       | It looks up while three dots bounce above its head.                                 |
| <img src="./icons/stills/working.png" width="72" alt="" />   | `working`   | Tools are running.                                     | It narrows its eyes and reads. The ring fills with `progress`, or spins without it. |
| <img src="./icons/stills/speaking.png" width="72" alt="" />  | `speaking`  | The answer is streaming or being read aloud.           | The body bounces with the voice.                                                    |
| <img src="./icons/stills/asking.png" width="72" alt="" />    | `asking`    | The agent needs an answer or an approval to go on.     | It tilts its head under a question mark and hops every few seconds.                 |
| <img src="./icons/stills/notify.png" width="72" alt="" />    | `notify`    | A result or a message is waiting to be opened.         | The antenna swings a large orange ball, and the eyes glance up at it.               |
| <img src="./icons/stills/success.png" width="72" alt="" />   | `success`   | The task just finished.                                | It jumps and smiles under a check mark with some confetti.                          |
| <img src="./icons/stills/failed.png" width="72" alt="" />    | `failed`    | The task stopped with an error.                        | It shakes its head, then sinks under an exclamation mark and sighs.                 |
| <img src="./icons/stills/asleep.png" width="72" alt="" />    | `asleep`    | The agent is offline, paused or outside working hours. | It nods off and snores.                                                             |

The avatar never changes its state by itself. These rules keep it easy to read:

- Go back to `idle` two or three seconds after `success`. Keep `asking`, `notify` and `failed` until someone reacts.
- Use `success` while people watch, and `notify` when the task ended in the background.
- If several tasks run at once, show the one that needs people most: `asking`, `failed`, `notify`, then `working`.
- Skip states that would last less than about half a second, so short steps do not flicker.

### Sound and gestures

While `listening` or `speaking`, send the loudness of the sound as a level from 0 to 1. You can send it as often as you like. Without a level, the avatar imitates a voice.

A gesture plays over the current state: `hello` waves the antenna, `nod` agrees and `shake` declines. Entering another state ends it.

## Shapes and materials

The character starts as a round body with long fur. `shape` and `material` change that, in any combination and at any time.

<img src="./docs/shapes.webp" width="768" alt="Twelve shapes in blue fur: round, circle, squircle, hexagon, cushion, triangle, capsule, cloud, droplet, ghost, jellyfish and octopus." />

<img src="./docs/materials.webp" width="768" alt="Six materials on the round body: fur, plush, curly, velvet, clay and jelly." />

This is a coral ghost made of clay in each package:

| Package      | Code                                                                                               |
| ------------ | -------------------------------------------------------------------------------------------------- |
| Web          | `avatar.update({ shape: 'ghost', material: 'clay', color: 'coral' })`                              |
| HTML         | `<agent-avatar shape="ghost" material="clay" color="coral"></agent-avatar>`                        |
| SwiftUI      | `AgentAvatar(state, shape: .ghost, material: .clay, color: "coral")`                               |
| WPF          | `<agent:AgentAvatarView Shape="Ghost" Material="Clay" Coat="coral" />`                             |
| Compose      | `AgentAvatar(state, coat = "coral", shape = AgentShape.GHOST, material = AgentMaterial.CLAY)`      |
| React Native | `<AgentAvatar state={state} shape="ghost" material="clay" color="coral" />`                        |
| Flutter      | `AgentAvatar(state: state, shape: AgentShape.ghost, material: AgentMaterial.clay, color: 'coral')` |

- The floating companions take the same options when you create them. Clicks beside the body reach the window behind it with every shape.
- Below 28 pixels the avatar shows its shape and its color, but not its material.
- Icons do not change by themselves. [Redraw them](#icons) to match your agent.

## Options

These names apply to the web package. The native packages use the same values.

| Option        | Default | Purpose                                                                                                                            |
| ------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `state`       | `idle`  | What the agent is doing.                                                                                                           |
| `progress`    | None    | Completed share of the task from 0 to 1 while `working`.                                                                           |
| `shape`       | `round` | `round`, `circle`, `squircle`, `hexagon`, `cushion`, `triangle`, `capsule`, `cloud`, `droplet`, `ghost`, `jellyfish` or `octopus`. |
| `material`    | `fur`   | `fur`, `plush`, `curly`, `velvet`, `clay` or `jelly`.                                                                              |
| `color`       | `blue`  | `blue`, `coral`, `green`, `violet`, `honey`, `cream`, `charcoal` or any color such as `#4f6bff`.                                   |
| `size`        | None    | Width and height in CSS pixels. Without it, the avatar fills the width of its container.                                           |
| `follow`      | `true`  | Look toward the pointer.                                                                                                           |
| `interactive` | `false` | Let the pointer stroke and press the body. The native packages turn this on.                                                       |
| `shadow`      | `true`  | Draw a contact shadow.                                                                                                             |
| `finish`      | `auto`  | `fur` draws the material at any size and `flat` a simple drawing. `auto` switches to `flat` below 28 pixels and without WebGL 2.   |
| `motion`      | `auto`  | `full`, `reduced` or `auto`, which follows the system setting. Reduced motion shows a still pose per state.                        |
| `fps`         | `60`    | Highest frame rate. Calm states run at half of it.                                                                                 |
| `ariaLabel`   | English | Accessible name.                                                                                                                   |

Omitted options keep their value in an update, and `undefined` restores the default.

## Web apps

Pack the library and install the file in your app.

```sh
# In bloub/agent
pnpm pack

# In your app
npm install ../bloub/agent/agent-avatar-0.1.0.tgz
```

```js
import { AgentAvatar } from 'agent-avatar'

const avatar = new AgentAvatar({
  target: document.getElementById('avatar'),
  state: 'idle',
  size: 96,
})

avatar.update({ state: 'working', progress: 0.4 })
avatar.play('hello')
```

Set `avatar.level` to the loudness of the sound. Call `avatar.destroy()` when you remove the avatar.

### Custom element

Import `agent-avatar/define` to use the avatar as HTML. Attributes match the options, and the element also has `level` and `play()`.

```html
<script type="module">
  import 'agent-avatar/define'
</script>
<agent-avatar state="thinking" size="96"></agent-avatar>
```

React 19 passes the props on. TypeScript needs to know the element.

```tsx
import 'agent-avatar/define'
import type { AgentAvatarElement, AgentMaterial, AgentShape, AgentState } from 'agent-avatar'
import type { DetailedHTMLProps, HTMLAttributes } from 'react'

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'agent-avatar': DetailedHTMLProps<HTMLAttributes<AgentAvatarElement>, AgentAvatarElement> & {
        state?: AgentState
        progress?: number | undefined
        shape?: AgentShape
        material?: AgentMaterial
        color?: string
        size?: number
        level?: number | null
      }
    }
  }
}

interface AgentHeaderProps {
  state: AgentState
  progress?: number
}

function AgentHeader({ state, progress }: AgentHeaderProps) {
  return <agent-avatar state={state} progress={progress} size={96} />
}

export { AgentHeader }
```

In Vue, set `compilerOptions.isCustomElement` to `(tag) => tag === 'agent-avatar'`. Then write `<agent-avatar :state="state" size="96" />`.

## macOS and iOS

Build the repository, then add `agent/native/apple` to your Xcode project as a local package. It supports macOS 12, iOS 15 and later.

```swift
import AgentAvatar
import SwiftUI

struct AgentHeader: View {
  let state: AgentState
  let progress: Double?
  @State private var controller = AgentAvatarController()

  var body: some View {
    AgentAvatar(state, progress: progress, controller: controller) {
      controller.play(.hello)
    }
    .frame(width: 96)
  }
}
```

Set `controller.level` to the loudness of the sound. AppKit and UIKit apps use `AgentAvatarView` with the same properties.

On a Mac, add the floating companion and the menu bar icon.

```swift
import AgentAvatar
import AppKit

@MainActor
final class AgentPresence {
  private let companion = AgentCompanion()
  private let status = AgentStatusItem()

  init(menu: NSMenu, openChat: @escaping () -> Void) {
    companion.avatar.onTap = openChat
    companion.menu = menu
    companion.show()
    status.item.menu = menu
  }

  func show(_ state: AgentState, progress: Double? = nil) {
    companion.avatar.progress = progress
    companion.avatar.state = state
    status.state = state
  }
}
```

Run `swift run Demo` in `agent/native/apple` on a Mac to try both.

- A sandboxed Mac app needs the **Outgoing Connections (Client)** capability. WebKit requires it even for local pages.
- WebKit has no public switch for a transparent web view on macOS, so the package sets the `drawsBackground` key of `WKWebView`. Keep this in mind for the Mac App Store.

## Windows

Build the repository, then reference `agent/native/windows/AgentAvatar/AgentAvatar.csproj` from your WPF app. It targets .NET 10 and Windows 10 version 2004 or later.

```xml
<Window
    x:Class="MyApp.MainWindow"
    xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
    xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
    xmlns:agent="clr-namespace:AgentAvatar;assembly=AgentAvatar">
    <agent:AgentAvatarView
        Width="96"
        Height="96"
        State="{Binding State}"
        Progress="{Binding Progress}" />
</Window>
```

Set `Level` to the loudness of the sound and call `Play` for a gesture. The companion and the tray icon are separate classes.

```csharp
using AgentAvatar;

sealed class AgentPresence : IDisposable
{
    private readonly CompanionWindow companion = new();
    private readonly AgentTrayIcon tray = new();

    public AgentPresence(Action openChat)
    {
        companion.Avatar.Tapped += (_, _) => openChat();
        tray.Click += (_, _) => openChat();
        companion.Show();
    }

    public void Show(AgentState state, double? progress = null)
    {
        companion.Avatar.Progress = progress;
        companion.Avatar.State = state;
        tray.State = state;
    }

    public void Dispose()
    {
        companion.Close();
        tray.Dispose();
    }
}
```

Run `dotnet run --project Demo` in `agent/native/windows` to try both.

The avatar needs the [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/), which Windows 11 includes. Handle `Unavailable` to show a still image without it. The companion counts as a window, so close it when the app should quit after its last window.

## Android

Build the repository, then add the three folders to your app module. Android 8 (API level 26) or later is required.

```kotlin
// build.gradle.kts
val avatar = "../../bloub/agent/native/android/src/main"

android {
    sourceSets.getByName("main") {
        kotlin.srcDir("$avatar/kotlin")
        res.srcDir("$avatar/res")
        assets.srcDir("$avatar/assets")
    }
}
```

```kotlin
import agent.avatar.AgentAvatar
import agent.avatar.AgentGesture
import agent.avatar.AgentState
import agent.avatar.rememberAgentAvatarController
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

@Composable
fun AgentHeader(
    state: AgentState,
    progress: Float?,
) {
    val controller = rememberAgentAvatarController()

    AgentAvatar(
        state = state,
        modifier = Modifier.size(96.dp),
        progress = progress,
        controller = controller,
        onTap = { controller.play(AgentGesture.HELLO) },
    )
}
```

Set `controller.level` to the loudness of the sound. Without Compose, copy the folders, leave out `AgentAvatar.kt` and use `AgentAvatarView`. Call its `destroy()` when the screen goes away.

The avatar needs Android System WebView 85 or later. The view stays empty in older ones, which some phones never update.

## Electron

Install the packed library as for [web apps](#web-apps). Inside your windows, use the avatar like on any page. In the main process, add the companion and the tray icon. Electron 30 or later is required.

```js
import { AgentCompanion, AgentTray } from 'agent-avatar/electron'
import { Menu, app } from 'electron'

let companion
let tray

app.whenReady().then(() => {
  const menu = Menu.buildFromTemplate([{ role: 'quit' }])

  companion = new AgentCompanion({ color: 'blue' })
  companion.onTap = () => companion.play('hello')
  companion.menu = menu
  companion.show()

  tray = new AgentTray()
  tray.tray.setContextMenu(menu)
})

function showState(state, progress = null) {
  companion.update({ state, progress })
  tray.state = state
}
```

- Keep `agent-avatar` external when you bundle the main process. It loads its page and images from its own folder.
- The companion counts as a window. Call `companion.destroy()` if the app should quit after its last window, because `window-all-closed` waits for it.
- Apps cannot place windows on Wayland, so the desktop decides where the companion opens there.

## Tauri

Install the packed library as for [web apps](#web-apps) and use it in your windows. For a companion, add a second window to `tauri.conf.json`. Transparent windows need `macOSPrivateApi`, which the Mac App Store does not accept.

```json
{
  "app": {
    "macOSPrivateApi": true,
    "windows": [
      {
        "label": "companion",
        "url": "companion.html",
        "width": 160,
        "height": 160,
        "transparent": true,
        "decorations": false,
        "shadow": false,
        "resizable": false,
        "focusable": false,
        "acceptFirstMouse": true,
        "alwaysOnTop": true,
        "visibleOnAllWorkspaces": true,
        "skipTaskbar": true
      }
    ]
  }
}
```

Enable the `macos-private-api` feature of the `tauri` crate and allow the window to move itself in a capability file.

```json
{
  "identifier": "companion",
  "windows": ["companion"],
  "permissions": [
    "core:default",
    "core:window:allow-set-ignore-cursor-events",
    "core:window:allow-set-position"
  ]
}
```

Give the body of `companion.html` no margin and no background, then load this module.

```ts
import { AgentAvatar } from 'agent-avatar'
import { PhysicalPosition } from '@tauri-apps/api/dpi'
import { listen } from '@tauri-apps/api/event'
import { cursorPosition, getCurrentWindow } from '@tauri-apps/api/window'
import type { AgentAvatarOptions } from 'agent-avatar'

const companion = getCurrentWindow()
const avatar = new AgentAvatar({
  target: document.body,
  interactive: true,
})
const { canvas } = avatar
let press: { x: number; y: number; isDrag: boolean } | null = null
let isSolid = true

/** Follow the cursor with the eyes, or with the window during a drag. */
async function follow() {
  const [cursor, corner] = await Promise.all([cursorPosition(), companion.outerPosition()])
  const x = (cursor.x - corner.x) / devicePixelRatio
  const y = (cursor.y - corner.y) / devicePixelRatio

  if (press?.isDrag) {
    const right = Math.round((x - press.x) * devicePixelRatio)
    const down = Math.round((y - press.y) * devicePixelRatio)
    await companion.setPosition(new PhysicalPosition(corner.x + right, corner.y + down))
    avatar.carry(right / devicePixelRatio, down / devicePixelRatio)
  } else {
    avatar.lookAt(x, y)

    // Clicks beside the body reach the window behind.
    if (!press && avatar.contains(x, y) !== isSolid) {
      isSolid = !isSolid
      await companion.setIgnoreCursorEvents(!isSolid)
    }
  }

  setTimeout(follow, 16)
}

canvas.addEventListener('pointerdown', ({ button, pointerId, clientX: x, clientY: y }) => {
  if (button === 0 && avatar.contains(x, y)) {
    canvas.setPointerCapture(pointerId)
    press = { x, y, isDrag: false }
  }
})
canvas.addEventListener('pointermove', ({ clientX, clientY }) => {
  if (press && !press.isDrag && Math.hypot(clientX - press.x, clientY - press.y) > 5) {
    press.isDrag = true
    avatar.release()
  }
})
canvas.addEventListener('pointerup', () => {
  if (press && !press.isDrag) {
    avatar.play('hello')
  }

  press = null
})

await listen<Partial<AgentAvatarOptions>>('agent', ({ payload }) => avatar.update(payload))
await follow()
```

Emit `agent` with new options from anywhere in the app, for example `emit('agent', { state: 'working', progress: 0.4 })`.

## React Native

Build the repository, then pack `agent/native/react-native` and install the file together with [`react-native-webview`](https://github.com/react-native-webview/react-native-webview).

```sh
npm pack ../bloub/agent/native/react-native
npm install react-native-webview ./agent-avatar-react-native-0.1.0.tgz
```

```tsx
import { useRef } from 'react'
import { AgentAvatar } from 'agent-avatar-react-native'
import type { AgentAvatarHandle, AgentState } from 'agent-avatar-react-native'

interface AgentHeaderProps {
  state: AgentState
  progress: number | null
}

function AgentHeader({ state, progress }: AgentHeaderProps) {
  const avatar = useRef<AgentAvatarHandle>(null)

  return (
    <AgentAvatar
      ref={avatar}
      state={state}
      progress={progress}
      onTap={() => avatar.current?.play('hello')}
      style={{ width: 96 }}
    />
  )
}

export { AgentHeader }
```

Send the loudness of the sound with `avatar.current?.setLevel(level)`.

## Flutter

Build the repository, then add the package by its path. It supports Android, iOS, macOS and Windows through [`flutter_inappwebview`](https://pub.dev/packages/flutter_inappwebview). Follow that plugin’s setup for each platform.

```yaml
dependencies:
  agent_avatar:
    path: ../bloub/agent/native/flutter
```

```dart
import 'package:agent_avatar/agent_avatar.dart';
import 'package:flutter/widgets.dart';

class AgentHeader extends StatefulWidget {
  const AgentHeader({super.key, required this.state, this.progress});

  final AgentState state;
  final double? progress;

  @override
  State<AgentHeader> createState() => _AgentHeaderState();
}

class _AgentHeaderState extends State<AgentHeader> {
  final _controller = AgentAvatarController();

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: 96,
      child: AgentAvatar(
        state: widget.state,
        progress: widget.progress,
        controller: _controller,
        onTap: () => _controller.play(AgentGesture.hello),
      ),
    );
  }
}
```

Set `_controller.level` to the loudness of the sound. On macOS, add `com.apple.security.network.client` to both entitlement files. WebKit requires it even for local pages.

## Other toolkits

Any toolkit with a web view can show `agent/dist/agent-avatar.html`. The file contains everything, loads nothing from the network and has a transparent background. The avatar stays square and centered in the view.

To start in the right state, insert this script right after `<head>`.

```html
<script>
  window.agentAvatarOptions = { state: 'working', progress: 0.4, shape: 'ghost', color: 'coral' }
</script>
```

The page then offers `window.agentAvatar`. WebView2 and parent frames can also post the messages in the second column.

| Call                            | Message                                  | Effect                                                          |
| ------------------------------- | ---------------------------------------- | --------------------------------------------------------------- |
| `agentAvatar.update({ state })` | `{ type: 'update', options: { state } }` | Change some options. `null` restores a default.                 |
| `agentAvatar.level(0.6)`        | `{ type: 'level', value: 0.6 }`          | Send the loudness of the sound, or `null` to imitate a voice.   |
| `agentAvatar.play('hello')`     | `{ type: 'play', gesture: 'hello' }`     | Play a gesture.                                                 |
| `agentAvatar.look(x, y)`        | `{ type: 'look', x, y }`                 | Look at a point, measured from the top left corner of the page. |
| `agentAvatar.carry(dx, dy)`     | `{ type: 'carry', x: dx, y: dy }`        | Let the body trail while the window moves.                      |
| `agentAvatar.release()`         | `{ type: 'release' }`                    | End a press when the app takes over the pointer.                |

It reports `{ type }` messages through the first channel it finds: `webkit.messageHandlers.agentAvatar`, `agentAvatarHost.postMessage` with JSON text, `ReactNativeWebView`, `chrome.webview` or the parent frame.

| Message   | Meaning                                                                                                                                                                                                                                                           |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `outline` | The body has the outline `points`, which are pairs of x and y from 0 at the top left to 1 at the bottom right of the square avatar. Use them to let clicks beside the body through. This message comes before `ready` and after each change of shape or material. |
| `ready`   | The avatar is on screen and accepts calls. Repeat what changed until then.                                                                                                                                                                                        |
| `press`   | Someone pressed the character at `x` and `y`.                                                                                                                                                                                                                     |
| `tap`     | Someone clicked or tapped the character.                                                                                                                                                                                                                          |
| `drag`    | The press turned into a drag. A companion can move its window now.                                                                                                                                                                                                |
| `lift`    | The press ended.                                                                                                                                                                                                                                                  |
| `menu`    | Someone clicked with the secondary button.                                                                                                                                                                                                                        |

Listen for the end of the web process, which the system may stop when memory runs out, and load the page again.

## Icons

| Purpose                                  | Files                                                                            |
| ---------------------------------------- | -------------------------------------------------------------------------------- |
| iOS and macOS app icon                   | `icons/AppIcon.appiconset` for Xcode, or `icons/AppIcon.icns`                    |
| Windows app icon                         | `icons/AppIcon.ico`                                                              |
| Android launcher icon                    | `@mipmap/agent_launcher`                                                         |
| macOS menu bar                           | `dist/tray/menubar-<state>.png`, already part of the Swift and Electron packages |
| Windows tray                             | `dist/tray/tray-<state>.ico`, already part of the WPF and Electron packages      |
| Android status bar                       | `@drawable/ic_stat_agent_<state>`                                                |
| Widgets, notifications, lists and emails | `icons/stills/<state>.png`                                                       |

To match another look, pass its color, shape and material. This redraws every icon with Chrome. Run `pnpm build` afterwards, which copies the tray icons into the Electron package.

```sh
pnpm --filter agent-avatar icons coral --shape ghost --material clay
```

App icons show the face up close, so they take only the color and the material from the look. All others show the shape as well.

## Performance and accessibility

- Every native avatar runs in its own web view, which takes a process and some memory. Show one live avatar per screen, and use the still images in lists, widgets and notifications.
- Drawing stops while the avatar is hidden or out of view. On a slow device the fur gets thinner until the frame rate holds.
- With the system’s reduced motion setting, each state shows a still pose and changes dissolve.
- No state relies on color alone. Each has its own symbol or pose.
- The accessible name describes the state in English. Pass your own text to localize it: `ariaLabel` on the web, `label` in SwiftUI, Compose, React Native and Flutter, `accessibleName` in AppKit, UIKit and Android views, and `AutomationProperties.Name` in WPF. Menu bar and tray icons take a function or a table of labels.

## Test status

The avatar and the packages were developed on Linux. Check the native ones on real devices before you ship them.

| Part                        | Tested                                                                                                                                                                              | Not tested                             |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| Drawing and embed page      | Every state, shape, material and color in Chromium 85, 88, 92 and current, Firefox 162 and WebKitGTK 2.52. The flat drawing also in WebKitGTK 2.34 and 2.36, which have no WebGL 2. | Safari, phones, real graphics hardware |
| Electron companion and tray | Electron 30 and 45 on Linux with a real pointer: dragging, clicks beside bodies of different shapes, menu, and recovery after a crash.                                              | macOS and Windows                      |
| Tauri companion             | Tauri 2 on Linux with a real pointer.                                                                                                                                               | macOS and Windows                      |
| Swift package               | Type-checked in Swift 5 and 6 mode against hand-written declarations of Apple’s frameworks.                                                                                         | Compiled with Xcode, run on a device   |
| WPF package                 | Compiled against WPF and WebView2.                                                                                                                                                  | Run on Windows                         |
| Android views and Compose   | Compiled against Android 16 and Compose.                                                                                                                                            | Built with Gradle, run on a device     |
| React Native                | Type-checked with the real packages. Logic run in a browser with a stand-in for the web view.                                                                                       | Run on a device                        |
| Flutter                     | Analyzed and tested as a widget with a stand-in for the web view.                                                                                                                   | Run on a device                        |

## Change the avatar

- `src/states.ts` describes the pose of each state, and `src/rig.ts` adds springs, loops and reactions.
- `src/shapes.ts` holds the outlines and places the face and the antenna. `src/materials.ts` describes how fibers grow and how each material moves. `src/coats.ts` holds the colors.
- `src/gl/` draws the materials. `src/flat.ts` draws the flat version and the outlines for icons.
- `src/bridge.ts` connects the embed page in `embed/` with its host.

After adding a state, a shape or a material, `src/states.test.ts` lists the native packages and icons that still need it. Redraw the overviews on this page with `pnpm --filter agent-avatar gallery`. The animation reuses the frame loop of `packages/core/`.
