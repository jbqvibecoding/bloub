import { readFlag } from './element.js'
import { createStylePicker } from './picker.js'
import type { StylePicker, StylePickerLabels, StylePickerOptions } from './picker.js'
import type { AgentArtStyle } from './styles.js'

/** Element registered by `defineAgentStylePicker`. */
interface AgentStylePickerElement extends HTMLElement {
  /** Replace some of the English texts. */
  labels: Partial<StylePickerLabels> | undefined
}

/** Sent by `<agent-style-picker>` as `pick` when someone chooses another art style. */
type StylePickEvent = CustomEvent<{ artStyle: AgentArtStyle }>

declare global {
  interface HTMLElementTagNameMap {
    'agent-style-picker': AgentStylePickerElement
  }
}

const ATTRIBUTES = ['art-style', 'shape', 'doodle', 'material', 'color', 'preview'] as const

/** Translate HTML attributes. The picker replaces unknown names with the default. */
function readAttributes(element: Element): Omit<StylePickerOptions, 'target'> {
  const read = (name: (typeof ATTRIBUTES)[number]) => element.getAttribute(name) ?? undefined

  return {
    artStyle: read('art-style') as StylePickerOptions['artStyle'],
    shape: read('shape') as StylePickerOptions['shape'],
    doodle: read('doodle'),
    material: read('material') as StylePickerOptions['material'],
    color: read('color'),
    preview: readFlag(element.getAttribute('preview')),
  }
}

/**
 * Register `<agent-style-picker>` so any framework can show the list of art styles as HTML. The
 * element keeps its `art-style` attribute up to date and sends a `pick` event after each choice.
 *
 * @example
 * defineAgentStylePicker()
 * document.body.innerHTML = '<agent-style-picker art-style="sumi" shape="ghost"></agent-style-picker>'
 * document.body.addEventListener('pick', (event) => console.log(event.detail.artStyle))
 */
function defineAgentStylePicker(name = 'agent-style-picker') {
  if (customElements.get(name)) {
    return
  }

  // HTMLElement does not exist on a server, so create the class on demand.
  class Element extends HTMLElement implements AgentStylePickerElement {
    static readonly observedAttributes = ATTRIBUTES
    #picker: StylePicker | null = null
    #labels: Partial<StylePickerLabels> | undefined

    connectedCallback() {
      this.style.display ||= 'block'

      this.#picker ??= createStylePicker({
        target: this,
        ...readAttributes(this),
        labels: this.#labels,
        onPick: (artStyle) => {
          this.setAttribute('art-style', artStyle)
          this.dispatchEvent(
            new CustomEvent('pick', {
              bubbles: true,
              detail: {
                artStyle,
              },
            }),
          )
        },
      })
    }

    disconnectedCallback() {
      // Moving an element disconnects and connects it at once. Keep the picker in that case.
      queueMicrotask(() => {
        if (!this.isConnected) {
          this.#picker?.destroy()
          this.#picker = null
        }
      })
    }

    attributeChangedCallback() {
      this.#picker?.update(readAttributes(this))
    }

    get labels() {
      return this.#labels
    }

    set labels(value) {
      this.#labels = value
      this.#picker?.update({
        labels: value,
      })
    }
  }

  customElements.define(name, Element)
}

export { defineAgentStylePicker }
export type { AgentStylePickerElement, StylePickEvent }
