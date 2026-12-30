import { addStyles, create } from './dom.js'
import { CRAYON_IDS } from './doodle/crayons.js'
import { PadTabs, createButton, createButtons, nameButton } from './pad-buttons.js'
import { PAD_CSS } from './pad-css.js'
import { createIcon } from './pad-icons.js'
import { nameCrayon } from './pad-labels.js'
import type { Crayon } from './doodle/crayons.js'
import type { Box } from './doodle/strokes.js'
import type { PadIcon } from './pad-icons.js'
import type { DoodlePadLabels, PadTexts } from './pad-labels.js'
import type { SharePage } from './pad-share.js'

type Tool = (typeof TOOLS)[number]

interface PadPartsOptions {
  /** Canvases on the paper, from back to front. */
  canvases: readonly HTMLCanvasElement[]
  trays: Record<'stickers' | 'letters', HTMLElement>
  /** What takes the place of the tools while people share the bot. */
  page: SharePage
  onPick: (tool: Tool) => void
}

/** Tools in display order. */
const TOOLS = ['draw', 'knead', 'stickers', 'letters'] as const satisfies readonly PadIcon[]

/** What can be done with a chosen sticker. */
const HANDLES = ['smaller', 'larger', 'turn', 'remove'] as const satisfies readonly PadIcon[]

/** Seconds for which a message stays. */
const NOTICE = 3.2

/** Room around a sticker inside its frame, and between the frame and the buttons, in CSS pixels. */
const FRAME = [5, 8] as const

const SVG = 'http://www.w3.org/2000/svg'

/** Outline and eyes of the bot on the empty paper, in a box of 100 by 100. */
const TEASER = [
  'M24 82C10 70 11 48 22 36C20 24 24 14 30 14C36 15 40 21 43 26C48 25 53 25 57 26C61 20 66 14 71 14C77 15 80 25 78 36C90 49 90 71 76 82C61 91 38 91 25 83',
  'M39 52v4',
  'M61 52v4',
]

function drawTeaser() {
  const teaser = document.createElementNS(SVG, 'svg')
  teaser.setAttribute('viewBox', '0 0 100 100')
  teaser.setAttribute('aria-hidden', 'true')

  for (const line of TEASER) {
    const path = document.createElementNS(SVG, 'path')
    path.setAttribute('d', line)
    path.setAttribute('pathLength', '100')
    teaser.append(path)
  }

  return teaser
}

/** Everything of the drawing pad that people see, apart from what is on the paper. */
class PadParts {
  readonly element = create('div', '')
  readonly undo = createButton('', 'undo')
  readonly clear = createButton('', 'clear')
  readonly surprise = createButton('', 'surprise')
  readonly share = createButton('', 'share')
  readonly save = createButton('save')
  /** The same as `surprise`, on the empty paper. */
  readonly pill = createButton('pill', 'surprise')
  readonly paper = create('div', 'paper')
  readonly slider = create('input', '')
  readonly crayons = createButtons(CRAYON_IDS, (id) => createButton(`crayon ${id}`))
  readonly handles = createButtons(HANDLES, (id) => createButton('', id))
  /** Row of buttons for a chosen sticker. */
  readonly bar = create('div', 'handles')
  readonly #tabs: PadTabs<Tool>
  readonly #box = create('div', 'crayons')
  readonly #hint = create('p', '')
  readonly #empty = create('div', 'empty', drawTeaser(), this.#hint, this.pill)
  readonly #note = create('p', 'note')
  readonly #news = create('p', 'news')
  readonly #frame = create('div', 'frame')
  readonly #panel = create('div', 'panel')
  readonly #tips = {
    press: create('span', ''),
    pull: create('span', ''),
  }
  /** What each tool offers. */
  readonly #offers: Record<Tool, readonly HTMLElement[]>
  /** What shows while people draw, and what shows while they share the bot. */
  readonly #pages: readonly [readonly HTMLElement[], readonly HTMLElement[]]
  #texts: PadTexts | null = null
  #timer = 0

  constructor({ canvases, trays, page, onPick }: PadPartsOptions) {
    const tips = (['press', 'pull'] as const).map((tip) =>
      create('p', 'tip', createIcon(tip), this.#tips[tip]),
    )
    this.#offers = {
      draw: [this.#box, create('label', 'thickness', this.slider)],
      knead: [create('div', 'tips', ...tips)],
      stickers: [this.#box, trays.stickers],
      letters: [this.#box, trays.letters],
    }
    this.pill.append(create('span', ''))
    this.paper.append(...canvases, this.#empty, this.#frame, this.bar, page.preview, this.#note)
    this.paper.tabIndex = -1
    this.bar.append(...Object.values(this.handles))
    this.#box.append(...Object.values(this.crayons))
    this.#tabs = new PadTabs(TOOLS, onPick)
    this.slider.type = 'range'
    this.slider.min = '1'
    this.slider.max = '40'
    this.slider.value = '10'

    for (const canvas of canvases) {
      canvas.setAttribute('aria-hidden', 'true')
    }

    for (const button of Object.values(this.crayons)) {
      button.append(create('span', ''))
    }

    this.element.setAttribute('role', 'group')
    this.#box.setAttribute('role', 'group')
    this.#note.setAttribute('role', 'status')
    this.#news.setAttribute('role', 'status')
    this.#panel.setAttribute('role', 'tabpanel')

    const buttons = [this.undo, this.clear, this.surprise, create('span', 'gap'), this.share, this.save]
    const bar = create('div', 'bar', ...buttons)
    const tabs = this.#tabs.element
    this.#pages = [
      [bar, this.#panel, tabs],
      [page.bar, page.preview, page.panel, page.tabs.element],
    ]
    this.isSharing = false

    const root = this.element.attachShadow({ mode: 'open' })
    addStyles(root, PAD_CSS)
    root.append(bar, page.bar, this.paper, this.#panel, page.panel, tabs, page.tabs.element, this.#news)
  }

  get root(): ShadowRoot {
    return this.element.shadowRoot!
  }

  /** Whether to invite people to draw. */
  set isEmpty(isEmpty: boolean) {
    this.#empty.hidden = !isEmpty
  }

  /** Whether people share the bot instead of drawing it. */
  set isSharing(isSharing: boolean) {
    for (const [i, page] of this.#pages.entries()) {
      for (const part of page) {
        part.hidden = isSharing !== (i === 1)
      }
    }
  }

  /** Set all texts, except for those of the trays. */
  name(texts: PadTexts, labels: Partial<DoodlePadLabels> | undefined) {
    this.#texts = texts
    this.element.setAttribute('aria-label', texts.title)
    this.#hint.textContent = texts.hint
    this.pill.lastElementChild!.textContent = texts.surprise
    this.save.textContent = texts.save
    this.#box.setAttribute('aria-label', texts.colors)
    this.slider.setAttribute('aria-label', texts.thickness)
    this.#tips.press.textContent = texts.press
    this.#tips.pull.textContent = texts.pull
    this.#tabs.name(texts)

    for (const id of ['undo', 'clear', 'surprise', 'share'] as const) {
      nameButton(this[id], texts[id])
    }

    for (const id of HANDLES) {
      nameButton(this.handles[id], texts[id])
    }

    for (const id of CRAYON_IDS) {
      nameButton(this.crayons[id], nameCrayon(id, labels))
    }
  }

  /** Set the color of each crayon, and that of the eyes on the first one. */
  dye(colorOf: (crayon: Crayon) => string, eyes: string) {
    this.#box.style.setProperty('--eyes', eyes)

    for (const id of CRAYON_IDS) {
      this.crayons[id].style.setProperty('--color', colorOf(id))
    }
  }

  /** Show what a tool offers. */
  pick(tool: Tool) {
    this.#tabs.pick(tool)
    this.#panel.setAttribute('aria-label', this.#texts![tool])
    this.#panel.replaceChildren(...this.#offers[tool])
    this.paper.classList.toggle('hands', tool !== 'draw')
  }

  /** Mark the chosen crayon, or none. */
  dip(crayon: Crayon | null) {
    for (const id of CRAYON_IDS) {
      this.crayons[id].setAttribute('aria-pressed', `${id === crayon}`)
    }
  }

  /** Show a message on the paper for some seconds. */
  say(text: string) {
    this.#note.textContent = text
    this.#note.classList.add('shown')
    window.clearTimeout(this.#timer)
    this.#timer = window.setTimeout(() => this.#note.classList.remove('shown'), NOTICE * 1000)
  }

  /** Tell people who cannot see the paper what has happened. */
  announce(text: string) {
    this.#news.textContent = text
  }

  /** Put a frame around a box in CSS pixels, and the buttons for a sticker above or below. */
  frame(box: Box | null) {
    this.#frame.hidden = !box
    this.bar.hidden = !box

    if (!box) {
      return
    }

    const [edge, gap] = FRAME
    const [left, top, right, bottom] = [box[0] - edge, box[1] - edge, box[2] + edge, box[3] + edge]
    const { clientWidth, clientHeight } = this.paper
    const { offsetWidth, offsetHeight } = this.bar
    const middle = (left + right) / 2 - offsetWidth / 2
    const x = Math.max(gap, Math.min(middle, clientWidth - gap - offsetWidth))
    const above = top - gap - offsetHeight
    const y = above > gap ? above : Math.min(bottom + gap, clientHeight - gap - offsetHeight)
    this.#frame.style.width = `${right - left}px`
    this.#frame.style.height = `${bottom - top}px`
    this.#frame.style.transform = `translate(${left}px, ${top}px)`
    this.bar.style.transform = `translate(${x}px, ${y}px)`
  }

  destroy() {
    window.clearTimeout(this.#timer)
    this.element.remove()
  }
}

export { PadParts }
export type { Tool }
