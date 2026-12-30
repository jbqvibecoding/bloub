import { create } from './dom.js'
import { createIcon } from './pad-icons.js'
import type { PadIcon } from './pad-icons.js'

function createButton(className: string, icon?: PadIcon): HTMLButtonElement {
  const button = create('button', className, ...(icon ? [createIcon(icon)] : []))
  button.type = 'button'

  return button
}

/** Make one button for each entry of a list. */
function createButtons<Id extends string>(ids: readonly Id[], make: (id: Id) => HTMLButtonElement) {
  return Object.fromEntries(ids.map((id) => [id, make(id)])) as Record<Id, HTMLButtonElement>
}

/** Give a button without text its name. */
function nameButton(button: HTMLElement, name: string) {
  button.setAttribute('aria-label', name)
  button.title = name
}

/** Row of buttons of which one is chosen, with an icon above each name. */
class PadTabs<Id extends PadIcon> {
  readonly element = create('div', 'tabs')
  readonly #ids: readonly Id[]
  readonly #tabs: Record<Id, HTMLButtonElement>
  readonly #onPick: (id: Id) => void
  #chosen: Id

  constructor(ids: readonly Id[], onPick: (id: Id) => void) {
    this.#ids = ids
    this.#onPick = onPick
    this.#chosen = ids[0]!
    this.#tabs = createButtons(ids, (id) => {
      const tab = createButton('tab', id)
      tab.append(create('span', ''))
      tab.setAttribute('role', 'tab')
      tab.addEventListener('click', () => onPick(id))

      return tab
    })
    this.element.append(...ids.map((id) => this.#tabs[id]))
    this.element.setAttribute('role', 'tablist')
    this.element.addEventListener('keydown', this.#move)
  }

  name(texts: Record<Id, string>) {
    for (const id of this.#ids) {
      this.#tabs[id].lastElementChild!.textContent = texts[id]
    }
  }

  /** Mark one as chosen. */
  pick(chosen: Id) {
    this.#chosen = chosen

    for (const id of this.#ids) {
      this.#tabs[id].setAttribute('aria-selected', `${id === chosen}`)
      this.#tabs[id].tabIndex = id === chosen ? 0 : -1
    }
  }

  /** Take one out of the row, or put it back. */
  offer(id: Id, isOffered: boolean) {
    this.#tabs[id].hidden = !isOffered
  }

  focus() {
    this.#tabs[this.#chosen].focus()
  }

  #move = (event: KeyboardEvent) => {
    const ids = this.#ids.filter((id) => !this.#tabs[id].hidden)
    const at = ids.indexOf(this.#chosen)
    const last = ids.length - 1
    const goals: Partial<Record<string, number>> = {
      ArrowLeft: at > 0 ? at - 1 : last,
      ArrowRight: at < last ? at + 1 : 0,
      Home: 0,
      End: last,
    }
    const goal = goals[event.key]

    if (goal !== undefined) {
      event.preventDefault()
      this.#onPick(ids[goal]!)
      this.focus()
    }
  }
}

export { PadTabs, createButton, createButtons, nameButton }
