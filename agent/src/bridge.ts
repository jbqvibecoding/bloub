import { AgentAvatar } from './avatar.js'
import { createDoodlePad } from './pad.js'
import { createStylePicker } from './picker.js'
import { STATE_IDS } from './states.js'
import type { AgentAvatarOptions } from './avatar.js'
import type { DoodlePadOptions } from './pad.js'
import type { StylePickerOptions } from './picker.js'
import type { Gesture } from './rig.js'
import type { AgentArtStyle } from './styles.js'

/** Options a native app can send. They match `AgentAvatarOptions` without the target. */
type HostOptions = Partial<Omit<AgentAvatarOptions, 'target'>>

interface HostPanelOptions {
  /** Suit a light or a dark background. Follows the system when omitted. */
  theme?: 'light' | 'dark' | undefined
}

/** Options a native app can send to the list of art styles. */
type HostPickerOptions = Partial<Omit<StylePickerOptions, 'target' | 'onPick'>> & HostPanelOptions

/** Options a native app can send to the drawing pad. */
type HostPadOptions = Partial<Omit<DoodlePadOptions, 'target' | 'onChange' | 'onSave' | 'onFile'>> &
  HostPanelOptions & {
    /** Show a button that sends a `save` message. */
    save?: boolean | undefined
  }

/** Message from a native app or a parent frame. Distances are in CSS pixels. */
type HostMessage =
  /** Change some options. `null` restores a default because JSON cannot carry `undefined`. */
  | { type: 'update'; options: HostOptions }
  | { type: 'level'; value: number | null }
  | { type: 'play'; gesture: Gesture }
  /** The cursor moved to this point, measured from the top left corner of the page. */
  | { type: 'look'; x: number; y: number }
  /** The window moved by this much. */
  | { type: 'carry'; x: number; y: number }
  /** The system took over the pointer, so the page will not see its release. */
  | { type: 'release' }

/** Message from the avatar to its host. */
type AvatarMessage =
  /** The avatar is on screen and accepts messages. */
  | { type: 'ready'; states: readonly string[] }
  /**
   * Edge of the area that reacts to clicks. It arrives before `ready` and after each change of shape,
   * drawing, material or art style. The pairs of x and y run clockwise, from 0 at the top left of the
   * avatar to 1 at the bottom right.
   */
  | { type: 'outline'; points: readonly number[] }
  /** The character was pressed at this point, measured from the top left corner of the page. */
  | { type: 'press'; x: number; y: number }
  /** The character was clicked or tapped. */
  | { type: 'tap' }
  /** The press turned into a drag. A desktop companion can move its window now. */
  | { type: 'drag' }
  /** The press ended in any way, unless the system took over the pointer. */
  | { type: 'lift' }
  /** The character received a secondary click or a long press that opens a menu. */
  | { type: 'menu' }

/** Message from the list of art styles to its host. */
type PickerMessage =
  /** The list is on screen and accepts messages. */
  | { type: 'ready' }
  /** Someone chose another art style. */
  | { type: 'pick'; artStyle: AgentArtStyle }

/** Message from the drawing pad to its host. */
type PadMessage =
  /** The pad is on screen and accepts messages. */
  | { type: 'ready' }
  /** The drawing changed. `null` stands for empty paper. */
  | { type: 'change'; doodle: string | null }
  /** Someone pressed the button that the option `save` adds. */
  | { type: 'save'; doodle: string }
  /** Someone wants to have a picture or a film. `data` is the file as Base64. */
  | { type: 'file'; name: string; mime: string; data: string }

interface AvatarBridge {
  update(options: HostOptions): void
  level(value: number | null): void
  play(gesture: Gesture): void
  look(x: number, y: number): void
  carry(x: number, y: number): void
  release(): void
  destroy(): void
}

interface PanelBridge<Options> {
  update(options: Options): void
  destroy(): void
}

type PickerBridge = PanelBridge<HostPickerOptions>

type PadBridge = PanelBridge<HostPadOptions>

interface HostWindow extends Window {
  /** Set by a native app before the page loads. */
  agentAvatarOptions?: HostOptions
  agentAvatar?: AvatarBridge
  /** Set by a native app before the page loads to show the list of art styles instead. */
  agentStylePickerOptions?: HostPickerOptions
  agentStylePicker?: PickerBridge
  /** Set by a native app before the page loads to show the drawing pad instead. */
  agentDoodlePadOptions?: HostPadOptions
  agentDoodlePad?: PadBridge
  webkit?: { messageHandlers?: { agentAvatar?: { postMessage(message: unknown): void } } }
  chrome?: {
    webview?: {
      postMessage(message: unknown): void
      addEventListener(type: 'message', listener: (event: MessageEvent) => void): void
      removeEventListener(type: 'message', listener: (event: MessageEvent) => void): void
    }
  }
  agentAvatarHost?: { postMessage(message: string): void }
  ReactNativeWebView?: { postMessage(message: string): void }
}

/** Movement in CSS pixels that turns a press into a drag. */
const DRAG_DISTANCE = 5

const GESTURES: ReadonlySet<unknown> = new Set(['hello', 'nod', 'shake'])

/** Send a message through whichever channel the surrounding app provides. */
function createSender(host: HostWindow) {
  return (message: AvatarMessage | PickerMessage | PadMessage) => {
    if (host.webkit?.messageHandlers?.agentAvatar) {
      host.webkit.messageHandlers.agentAvatar.postMessage(message)
    } else if (host.agentAvatarHost) {
      host.agentAvatarHost.postMessage(JSON.stringify(message))
    } else if (host.ReactNativeWebView) {
      host.ReactNativeWebView.postMessage(JSON.stringify(message))
    } else if (host.chrome?.webview) {
      // Every WebView2 page has this channel. React Native and Flutter use it for their own messages.
      host.chrome.webview.postMessage(message)
    } else if (host.parent !== host) {
      // The parent decides whether to trust this frame, so the message carries nothing private.
      host.parent.postMessage({ source: 'agent-avatar', ...message }, '*')
    }
  }
}

/** Turn the `null` values of a JSON object into `undefined`, which restores the defaults. */
function readOptions(options: object): object {
  return Object.fromEntries(Object.entries(options).map(([key, value]) => [key, value ?? undefined]))
}

/** Check a message before applying it. Some hosts deliver JSON text instead of an object. */
function readMessage(data: unknown): HostMessage | null {
  let message = data

  if (typeof message === 'string') {
    try {
      message = JSON.parse(message)
    } catch {
      return null
    }
  }

  if (typeof message !== 'object' || message === null || !('type' in message)) {
    return null
  }

  if (
    message.type === 'update' &&
    'options' in message &&
    typeof message.options === 'object' &&
    message.options !== null
  ) {
    return {
      type: 'update',
      options: readOptions(message.options),
    }
  }

  if (message.type === 'level' && 'value' in message) {
    return {
      type: 'level',
      value: typeof message.value === 'number' ? message.value : null,
    }
  }

  if (message.type === 'play' && 'gesture' in message && GESTURES.has(message.gesture)) {
    return {
      type: 'play',
      gesture: message.gesture as Gesture,
    }
  }

  if (
    (message.type === 'look' || message.type === 'carry') &&
    'x' in message &&
    'y' in message &&
    Number.isFinite(message.x) &&
    Number.isFinite(message.y)
  ) {
    return {
      type: message.type,
      x: message.x as number,
      y: message.y as number,
    }
  }

  return message.type === 'release' ? { type: 'release' } : null
}

/** Fill the page with one avatar and connect it to the app that shows the page. */
function connectHost(target: Element, host: HostWindow = window): AvatarBridge {
  const send = createSender(host)
  const avatar = new AgentAvatar({
    interactive: true,
    ...readOptions(host.agentAvatarOptions ?? {}),
    target,
  })
  const { canvas } = avatar
  let press: { x: number; y: number; moved: boolean } | null = null

  function sendOutline(points: readonly number[]) {
    send({
      type: 'outline',
      points,
    })
  }

  function apply(message: HostMessage | null) {
    if (message?.type === 'update') {
      avatar.update(message.options)
    } else if (message?.type === 'level') {
      avatar.level = message.value
    } else if (message?.type === 'play') {
      avatar.play(message.gesture)
    } else if (message?.type === 'look') {
      avatar.lookAt(message.x, message.y)
    } else if (message?.type === 'carry') {
      avatar.carry(message.x, message.y)
    } else if (message?.type === 'release') {
      if (press) {
        press.moved = true
      }

      avatar.release()
    }
  }

  function receive(event: MessageEvent) {
    apply(readMessage(event.data))
  }

  function endPress() {
    if (press) {
      press = null
      send({ type: 'lift' })
    }
  }

  function pressDown(event: PointerEvent) {
    if (event.button !== 0 || !avatar.contains(event.clientX, event.clientY)) {
      return
    }

    // A window that follows the pointer lags behind it. Hear about the release anyway.
    canvas.setPointerCapture(event.pointerId)
    press = {
      x: event.clientX,
      y: event.clientY,
      moved: false,
    }
    send({
      type: 'press',
      x: press.x,
      y: press.y,
    })
  }

  function pressMove(event: PointerEvent) {
    if (
      press &&
      !press.moved &&
      Math.hypot(event.clientX - press.x, event.clientY - press.y) > DRAG_DISTANCE
    ) {
      press.moved = true
      send({ type: 'drag' })
    }
  }

  function pressUp() {
    if (press && !press.moved) {
      send({ type: 'tap' })
    }

    endPress()
  }

  function openMenu(event: MouseEvent) {
    // The browser's own menu offers nothing useful for an avatar.
    event.preventDefault()
    endPress()
    avatar.release()

    if (avatar.contains(event.clientX, event.clientY)) {
      send({ type: 'menu' })
    }
  }

  canvas.addEventListener('pointerdown', pressDown)
  canvas.addEventListener('pointermove', pressMove)
  canvas.addEventListener('pointerup', pressUp)
  canvas.addEventListener('pointercancel', endPress)
  host.addEventListener('contextmenu', openMenu)
  host.addEventListener('message', receive)
  host.chrome?.webview?.addEventListener('message', receive)

  const bridge: AvatarBridge = {
    update: (options) => apply(readMessage({ type: 'update', options })),
    level: (value) => apply({ type: 'level', value }),
    play: (gesture) => apply(readMessage({ type: 'play', gesture })),
    look: (x, y) => apply(readMessage({ type: 'look', x, y })),
    carry: (x, y) => apply(readMessage({ type: 'carry', x, y })),
    release: () => apply({ type: 'release' }),
    destroy() {
      host.removeEventListener('message', receive)
      host.chrome?.webview?.removeEventListener('message', receive)
      host.removeEventListener('contextmenu', openMenu)
      avatar.destroy()
      delete host.agentAvatar
    },
  }
  host.agentAvatar = bridge
  avatar.onOutline = sendOutline
  sendOutline(avatar.outline)
  send({
    type: 'ready',
    states: STATE_IDS,
  })

  return bridge
}

/** Take the theme out of the options of a panel. Apps can have one of their own, which the page cannot see. */
function readTheme<Options extends HostPanelOptions>(
  target: HTMLElement,
  options: Options,
): Omit<Options, 'theme'> {
  const { theme, ...others } = readOptions(options) as Options

  if ('theme' in options) {
    target.dataset['theme'] = theme ?? ''
  }

  return others
}

/** Pass the messages of an app on to a panel, and keep the menu of the browser away from it. */
function connectPanel<Options extends object>(
  host: HostWindow,
  { update, destroy }: PanelBridge<Options>,
): PanelBridge<Options> {
  function receive(event: MessageEvent) {
    const message = readMessage(event.data)

    if (message?.type === 'update') {
      update(message.options as Options)
    }
  }

  function blockMenu(event: Event) {
    // The menu only helps to paste into the search field.
    if (!(event.composedPath()[0] instanceof HTMLInputElement)) {
      event.preventDefault()
    }
  }

  host.addEventListener('contextmenu', blockMenu)
  host.addEventListener('message', receive)
  host.chrome?.webview?.addEventListener('message', receive)

  return {
    update,
    destroy() {
      host.removeEventListener('contextmenu', blockMenu)
      host.removeEventListener('message', receive)
      host.chrome?.webview?.removeEventListener('message', receive)
      destroy()
    },
  }
}

/** Fill the page with the list of art styles and connect it to the app that shows the page. */
function connectPicker(target: HTMLElement, host: HostWindow = window): PickerBridge {
  const send = createSender(host)
  const picker = createStylePicker({
    ...readTheme(target, host.agentStylePickerOptions ?? {}),
    target,
    onPick: (artStyle) => send({ type: 'pick', artStyle }),
  })
  const bridge = connectPanel<HostPickerOptions>(host, {
    update: (options) => picker.update(readTheme(target, options)),
    destroy() {
      picker.destroy()
      delete host.agentStylePicker
    },
  })
  host.agentStylePicker = bridge
  send({ type: 'ready' })

  return bridge
}

/** Read a file as Base64, because most apps only receive text. */
function encodeFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const address = reader.result as string
      resolve(address.slice(address.lastIndexOf(',') + 1))
    }
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

/** Fill the page with the drawing pad and connect it to the app that shows the page. */
function connectPad(target: HTMLElement, host: HostWindow = window): PadBridge {
  const send = createSender(host)

  function read(options: HostPadOptions): Partial<Omit<DoodlePadOptions, 'target'>> {
    const { save, ...others } = readTheme(target, options)

    return 'save' in options
      ? {
          ...others,
          onSave: save ? (doodle) => send({ type: 'save', doodle }) : undefined,
        }
      : others
  }

  const pad = createDoodlePad({
    ...read(host.agentDoodlePadOptions ?? {}),
    target,
    onChange: (doodle) => send({ type: 'change', doodle: doodle ?? null }),
    async onFile(file) {
      send({
        type: 'file',
        name: file.name,
        mime: file.type,
        data: await encodeFile(file),
      })
    },
  })
  const bridge = connectPanel<HostPadOptions>(host, {
    update: (options) => pad.update(read(options)),
    destroy() {
      pad.destroy()
      delete host.agentDoodlePad
    },
  })
  host.agentDoodlePad = bridge
  send({ type: 'ready' })

  return bridge
}

export { connectHost, connectPad, connectPicker, readMessage }
export type {
  AvatarBridge,
  AvatarMessage,
  HostMessage,
  HostOptions,
  HostPadOptions,
  HostPickerOptions,
  HostWindow,
  PadBridge,
  PadMessage,
  PickerBridge,
  PickerMessage,
}
