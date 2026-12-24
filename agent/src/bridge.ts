import { AgentAvatar } from './avatar.js'
import { STATE_IDS } from './states.js'
import type { AgentAvatarOptions } from './avatar.js'
import type { Gesture } from './rig.js'

/** Options a native app can send. They match `AgentAvatarOptions` without the target. */
type HostOptions = Partial<Omit<AgentAvatarOptions, 'target'>>

/** Message from a native app or a parent frame. */
type HostMessage =
  | { type: 'update'; options: HostOptions }
  | { type: 'level'; value: number | null }
  | { type: 'play'; gesture: Gesture }

/** Message from the avatar to its host. */
type AvatarMessage =
  /** The avatar is on screen and accepts messages. */
  | { type: 'ready'; states: readonly string[] }
  /** The character was clicked or tapped. */
  | { type: 'tap' }
  /** The character was pressed and dragged. A desktop companion can move its window now. */
  | { type: 'drag' }

interface AvatarBridge {
  update(options: HostOptions): void
  level(value: number | null): void
  play(gesture: Gesture): void
  destroy(): void
}

interface HostWindow extends Window {
  /** Set by a native app before the page loads. */
  agentAvatarOptions?: HostOptions
  agentAvatar?: AvatarBridge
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
  return (message: AvatarMessage) => {
    if (host.webkit?.messageHandlers?.agentAvatar) {
      host.webkit.messageHandlers.agentAvatar.postMessage(message)
    } else if (host.chrome?.webview) {
      host.chrome.webview.postMessage(message)
    } else if (host.agentAvatarHost) {
      host.agentAvatarHost.postMessage(JSON.stringify(message))
    } else if (host.ReactNativeWebView) {
      host.ReactNativeWebView.postMessage(JSON.stringify(message))
    } else if (host.parent !== host) {
      // The parent decides whether to trust this frame, so the message carries nothing private.
      host.parent.postMessage({ source: 'agent-avatar', ...message }, '*')
    }
  }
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
      options: { ...message.options },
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

  return null
}

/** Fill the page with one avatar and connect it to the app that shows the page. */
function connectHost(target: Element, host: HostWindow = window): AvatarBridge {
  const send = createSender(host)
  const avatar = new AgentAvatar({
    interactive: true,
    ...host.agentAvatarOptions,
    target,
  })
  let press: { x: number; y: number } | null = null

  function apply(message: HostMessage | null) {
    if (message?.type === 'update') {
      avatar.update(message.options)
    } else if (message?.type === 'level') {
      avatar.level = message.value
    } else if (message?.type === 'play') {
      avatar.play(message.gesture)
    }
  }

  function receive(event: MessageEvent) {
    apply(readMessage(event.data))
  }

  function pressDown(event: PointerEvent) {
    press =
      event.button === 0 && avatar.contains(event.clientX, event.clientY)
        ? { x: event.clientX, y: event.clientY }
        : null
  }

  function pressMove(event: PointerEvent) {
    if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > DRAG_DISTANCE) {
      press = null
      send({ type: 'drag' })
    }
  }

  function pressUp() {
    if (press) {
      press = null
      send({ type: 'tap' })
    }
  }

  function pressCancel() {
    press = null
  }

  const { canvas } = avatar
  canvas.addEventListener('pointerdown', pressDown)
  canvas.addEventListener('pointermove', pressMove)
  canvas.addEventListener('pointerup', pressUp)
  canvas.addEventListener('pointercancel', pressCancel)
  host.addEventListener('message', receive)
  host.chrome?.webview?.addEventListener('message', receive)

  const bridge: AvatarBridge = {
    update: (options) => apply(readMessage({ type: 'update', options })),
    level: (value) => apply({ type: 'level', value }),
    play: (gesture) => apply(readMessage({ type: 'play', gesture })),
    destroy() {
      host.removeEventListener('message', receive)
      host.chrome?.webview?.removeEventListener('message', receive)
      avatar.destroy()
      delete host.agentAvatar
    },
  }
  host.agentAvatar = bridge
  send({
    type: 'ready',
    states: STATE_IDS,
  })

  return bridge
}

export { connectHost, readMessage }
export type { AvatarBridge, AvatarMessage, HostMessage, HostOptions, HostWindow }
