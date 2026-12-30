import { readFlag } from './element.js'
import { createDoodlePad } from './pad.js'
import { handOver } from './pad-share.js'
import type { DoodlePad, DoodlePadLabels, DoodlePadOptions } from './pad.js'

/** Element registered by `defineAgentDoodlePad`. */
interface AgentDoodlePadElement extends HTMLElement {
  /** The drawing as a text to store, or `undefined` while the paper is empty. */
  readonly drawing: string | undefined
  /** Replace some of the English texts. */
  labels: Partial<DoodlePadLabels> | undefined
}

/** Sent by `<agent-doodle-pad>` as `draw` after each change, and as `save` when someone presses the button. */
type DoodleEvent = CustomEvent<{ doodle: string | undefined }>

/**
 * Sent by `<agent-doodle-pad>` as `file` when someone wants to have a picture or a film of the bot. Call
 * `preventDefault()` to do something else with it than to share or save it.
 */
type DoodleFileEvent = CustomEvent<{ file: File }>

declare global {
  interface HTMLElementTagNameMap {
    'agent-doodle-pad': AgentDoodlePadElement
  }
}

const ATTRIBUTES = ['doodle', 'material', 'art-style', 'color', 'motion', 'save', 'share'] as const

/**
 * Register `<agent-doodle-pad>` so any framework can show the drawing pad as HTML. The element sends a
 * `draw` event after each change. With the attribute `save` it has a button that sends a `save` event, and
 * with `share="false"` people cannot take pictures and films of the bot with them.
 *
 * @example
 * defineAgentDoodlePad()
 * document.body.innerHTML = '<agent-doodle-pad art-style="sumi" save style="height: 560px"></agent-doodle-pad>'
 * document.body.addEventListener('save', (event) => console.log(event.detail.doodle))
 */
function defineAgentDoodlePad(name = 'agent-doodle-pad') {
  if (customElements.get(name)) {
    return
  }

  // HTMLElement does not exist on a server, so create the class on demand.
  class Element extends HTMLElement implements AgentDoodlePadElement {
    static readonly observedAttributes = ATTRIBUTES
    #pad: DoodlePad | null = null
    #labels: Partial<DoodlePadLabels> | undefined

    connectedCallback() {
      this.style.display ||= 'block'

      this.#pad ??= createDoodlePad({
        target: this,
        ...this.#read(),
        doodle: this.getAttribute('doodle') ?? undefined,
        labels: this.#labels,
        onChange: (doodle) => this.#send('draw', doodle),
        onFile: this.#offer,
      })
    }

    disconnectedCallback() {
      // Moving an element disconnects and connects it at once. Keep the pad in that case.
      queueMicrotask(() => {
        if (!this.isConnected) {
          this.#pad?.destroy()
          this.#pad = null
        }
      })
    }

    attributeChangedCallback(attribute: string, _: string | null, value: string | null) {
      this.#pad?.update(
        attribute === 'doodle'
          ? {
              doodle: value ?? undefined,
            }
          : this.#read(),
      )
    }

    get drawing() {
      return this.#pad?.doodle
    }

    get labels() {
      return this.#labels
    }

    set labels(value) {
      this.#labels = value
      this.#pad?.update({
        labels: value,
      })
    }

    /** Translate the attributes, except for the drawing. The pad replaces unknown names with the default. */
    #read(): Partial<Omit<DoodlePadOptions, 'target' | 'doodle'>> {
      const read = (attribute: (typeof ATTRIBUTES)[number]) => this.getAttribute(attribute) ?? undefined
      const motion = read('motion')

      return {
        material: read('material') as DoodlePadOptions['material'],
        artStyle: read('art-style') as DoodlePadOptions['artStyle'],
        color: read('color'),
        motion: motion === 'full' || motion === 'reduced' ? motion : undefined,
        share: readFlag(this.getAttribute('share')),
        onSave: this.hasAttribute('save') ? (doodle) => this.#send('save', doodle) : undefined,
      }
    }

    /** Leave a file to the page, or hand it over when the page does nothing with it. */
    #offer = (file: File) => {
      const event: DoodleFileEvent = new CustomEvent('file', {
        bubbles: true,
        cancelable: true,
        detail: {
          file,
        },
      })

      if (this.dispatchEvent(event)) {
        void handOver(file)
      }
    }

    #send(type: 'draw' | 'save', doodle: string | undefined) {
      this.dispatchEvent(
        new CustomEvent(type, {
          bubbles: true,
          detail: {
            doodle,
          },
        }),
      )
    }
  }

  customElements.define(name, Element)
}

export { defineAgentDoodlePad }
export type { AgentDoodlePadElement, DoodleEvent, DoodleFileEvent }
