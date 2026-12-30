import { AgentAvatar } from './avatar.js'
import type { AgentAvatarOptions } from './avatar.js'
import type { Gesture } from './rig.js'

/** Element registered by `defineAgentAvatar`. */
interface AgentAvatarElement extends HTMLElement {
  /** Loudness from 0 to 1 while listening or speaking. `null` imitates a voice. */
  level: number | null
  /** Play a short reaction over the current state. */
  play(gesture: Gesture): void
}

declare global {
  interface HTMLElementTagNameMap {
    'agent-avatar': AgentAvatarElement
  }
}

const ATTRIBUTES = [
  'state',
  'progress',
  'shape',
  'doodle',
  'material',
  'art-style',
  'color',
  'size',
  'follow',
  'interactive',
  'shadow',
  'finish',
  'motion',
  'fps',
  'aria-label',
] as const

function readNumber(value: string | null) {
  const number = value === null || value.trim() === '' ? NaN : Number(value)

  return Number.isFinite(number) ? number : undefined
}

function readFlag(value: string | null) {
  return value === null ? undefined : value !== 'false'
}

/** Translate HTML attributes. Invalid values reset the option to its default. */
function readAttributes(element: Element): Omit<AgentAvatarOptions, 'target'> {
  const read = (name: (typeof ATTRIBUTES)[number]) => element.getAttribute(name)
  const size = readNumber(read('size'))
  const fps = readNumber(read('fps'))
  const finish = read('finish')
  const motion = read('motion')

  return {
    // The avatar replaces unknown names with the default.
    state: (read('state') ?? undefined) as AgentAvatarOptions['state'],
    progress: readNumber(read('progress')),
    shape: (read('shape') ?? undefined) as AgentAvatarOptions['shape'],
    doodle: read('doodle') ?? undefined,
    material: (read('material') ?? undefined) as AgentAvatarOptions['material'],
    artStyle: (read('art-style') ?? undefined) as AgentAvatarOptions['artStyle'],
    color: read('color') ?? undefined,
    size: size !== undefined && size > 0 ? size : undefined,
    follow: readFlag(read('follow')),
    interactive: readFlag(read('interactive')),
    shadow: readFlag(read('shadow')),
    finish: finish === 'fur' || finish === 'flat' ? finish : undefined,
    motion: motion === 'full' || motion === 'reduced' ? motion : undefined,
    fps: fps !== undefined && fps > 0 ? fps : undefined,
    ariaLabel: read('aria-label') ?? undefined,
  }
}

/**
 * Register `<agent-avatar>` so any framework can use the avatar as HTML.
 *
 * @example
 * defineAgentAvatar()
 * document.body.innerHTML = '<agent-avatar state="thinking" size="96"></agent-avatar>'
 */
function defineAgentAvatar(name = 'agent-avatar') {
  if (customElements.get(name)) {
    return
  }

  // HTMLElement does not exist on a server, so create the class on demand.
  class Element extends HTMLElement implements AgentAvatarElement {
    static readonly observedAttributes = ATTRIBUTES
    #avatar: AgentAvatar | null = null
    #level: number | null = null

    connectedCallback() {
      this.style.display ||= 'block'

      if (!this.#avatar) {
        this.#avatar = new AgentAvatar({
          target: this,
          ...readAttributes(this),
        })
        this.#avatar.level = this.#level
      }
    }

    disconnectedCallback() {
      // Moving an element disconnects and connects it at once. Keep the avatar in that case.
      queueMicrotask(() => {
        if (!this.isConnected) {
          this.#avatar?.destroy()
          this.#avatar = null
        }
      })
    }

    attributeChangedCallback() {
      this.#avatar?.update(readAttributes(this))
    }

    get level() {
      return this.#level
    }

    set level(value) {
      this.#level = value

      if (this.#avatar) {
        this.#avatar.level = value
      }
    }

    play(gesture: Gesture) {
      this.#avatar?.play(gesture)
    }
  }

  customElements.define(name, Element)
}

export { defineAgentAvatar, readAttributes, readFlag }
export type { AgentAvatarElement }
