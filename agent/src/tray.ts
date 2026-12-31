import { create } from './dom.js'
import { paintStamp } from './doodle/stamps.js'
import { continueWork } from './doodle/work.js'
import type { Crayon } from './doodle/crayons.js'
import type { AgentSticker } from './doodle/stickers.js'
import type { Work } from './doodle/work.js'

/** Look of the pictures in a tray. */
interface TrayLook {
  /** Color of every piece, or their own colors. */
  crayon: Crayon | null
  /** Color of the bot as `#rrggbb`. */
  main: string
}

interface TrayOptions {
  stickers: readonly AgentSticker[]
  /** Called when a piece is tapped or chosen with the keyboard. */
  onTap(sticker: AgentSticker): void
  /** Called when a piece is dragged out. The button then receives the events of the pointer. */
  onBring(sticker: AgentSticker, button: HTMLElement, event: PointerEvent): void
}

interface Cell {
  sticker: AgentSticker
  button: HTMLButtonElement
  canvas: HTMLCanvasElement
  /** Look that the picture shows. */
  drawn: string
}

/** Width of a picture in CSS pixels. */
const SIZE = 50

/** Movement in CSS pixels that takes a piece out of the tray. */
const PULL = 7

/** Row of ready-made pieces to press onto the bot. */
class Tray {
  readonly element = create('div', 'tray')
  #options: TrayOptions
  #cells: readonly Cell[]
  #look: TrayLook = { crayon: null, main: '#000000' }
  #work: { cell: Cell; key: string; work: Work<ImageData> } | null = null
  #start: { id: number; x: number; y: number; cell: Cell } | null = null
  #isPulled = false

  constructor(options: TrayOptions) {
    this.#options = options
    this.#cells = options.stickers.map((sticker) => {
      const canvas = create('canvas', '')
      const button = create('button', '', canvas)
      button.type = 'button'
      button.dataset['id'] = sticker

      return {
        sticker,
        button,
        canvas,
        drawn: '',
      }
    })
    this.element.append(...this.#cells.map(({ button }) => button))
    this.element.setAttribute('role', 'group')
    this.element.addEventListener('click', this.#tap)
    this.element.addEventListener('pointerdown', this.#pressDown)
    this.element.addEventListener('pointermove', this.#pressMove)
    this.element.addEventListener('pointerup', this.#pressUp)
    this.element.addEventListener('pointercancel', this.#pressUp)
    this.element.addEventListener('wheel', this.#scroll, { passive: false })
  }

  /** Change the names of the pieces and their look. */
  update(names: (sticker: AgentSticker) => string, look: TrayLook) {
    this.#look = look

    for (const { sticker, button } of this.#cells) {
      const name = names(sticker)
      button.setAttribute('aria-label', name)
      button.title = name
    }
  }

  /** The picture of a piece, to show it under a finger. */
  pictureOf(sticker: AgentSticker): HTMLCanvasElement | undefined {
    return this.#cells.find((cell) => cell.sticker === sticker)?.canvas
  }

  /**
   * Go on with the pictures for some milliseconds.
   *
   * @returns Whether some of them are still missing.
   */
  paint(milliseconds: number): boolean {
    const key = JSON.stringify(this.#look)
    const { crayon, main } = this.#look

    if (this.#work?.key !== key) {
      const cell = this.#cells.find(({ drawn }) => drawn !== key)

      if (!cell) {
        this.#work = null

        return false
      }

      const size = Math.round(SIZE * Math.min(2, window.devicePixelRatio || 1))
      this.#work = {
        cell,
        key,
        work: paintStamp(cell.sticker, size, crayon ?? undefined, main),
      }
    }

    const { cell, work } = this.#work
    const done = continueWork(work, milliseconds)

    if (done) {
      const { canvas, button } = cell
      const { result } = done
      canvas.width = result.width
      canvas.height = result.height
      canvas.getContext('2d')?.putImageData(result, 0, 0)
      cell.drawn = key
      button.classList.add('drawn')
      this.#work = null
    }

    return true
  }

  #cellOf(target: EventTarget | null) {
    return this.#cells.find(({ button }) => button.contains(target as Node | null))
  }

  #tap = (event: MouseEvent) => {
    const cell = this.#cellOf(event.target)

    // The browser also reports a click after a drag.
    if (cell && !this.#isPulled) {
      this.#options.onTap(cell.sticker)
    }

    this.#isPulled = false
  }

  #pressDown = (event: PointerEvent) => {
    const cell = this.#cellOf(event.target)
    this.#isPulled = false

    if (cell && event.button === 0 && !this.#start) {
      this.#start = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        cell,
      }
    }
  }

  #pressMove = (event: PointerEvent) => {
    const start = this.#start

    if (start?.id !== event.pointerId) {
      return
    }

    const dx = Math.abs(event.clientX - start.x)
    const dy = Math.abs(event.clientY - start.y)

    if (Math.hypot(dx, dy) < PULL) {
      return
    }

    // A finger that moves along the tray scrolls it.
    const isRow = this.element.scrollWidth > this.element.clientWidth
    const [along, across] = isRow ? [dx, dy] : [dy, dx]

    if (event.pointerType === 'touch' && along > across * 1.4) {
      return
    }

    this.#start = null
    this.#isPulled = true
    this.#options.onBring(start.cell.sticker, start.cell.button, event)
  }

  #pressUp = (event: PointerEvent) => {
    if (this.#start?.id === event.pointerId) {
      this.#start = null
    }
  }

  /** Let a mouse wheel move the row to the side. */
  #scroll = (event: WheelEvent) => {
    const { element } = this

    if (element.scrollWidth > element.clientWidth && Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
      event.preventDefault()
      element.scrollLeft += event.deltaY
    }
  }
}

export { Tray }
export type { TrayLook }
