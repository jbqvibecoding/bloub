import { AgentAvatar } from './avatar.js'
import { pickPalette } from './coats.js'
import { addStyles, create } from './dom.js'
import { continueWork, finish } from './doodle/work.js'
import { resolveFigureSlowly } from './figure.js'
import { PICKER_CSS } from './picker-css.js'
import { copyPicture, opticsFor, paintPose, renderPose } from './picture.js'
import { Rig } from './rig.js'
import { joinShared, shared } from './shared.js'
import { ART_STYLES, ART_STYLE_IDS, isAgentArtStyle } from './styles.js'
import type { AgentAvatarOptions } from './avatar.js'
import type { Work } from './doodle/work.js'
import type { Figure } from './figure.js'
import type { FurRenderer } from './gl/renderer.js'
import type { AgentArtStyle } from './styles.js'

/** Texts of the picker. */
interface StylePickerLabels {
  /** Name of the list for assistive technology. */
  title: string
  /** Hint in the search field. */
  search: string
  /** Heading above the styles known from games. */
  game: string
  /** Heading above the general techniques. */
  general: string
  /** Heading above the further games, whose styles each keep to four colors. */
  more: string
  /** Read out after a search. `{count}` stands for the number of styles. */
  found: string
  /** Shown when no style matches. */
  empty: string
  /** Names of the styles. */
  names: Partial<Record<AgentArtStyle, string>>
  /** Further words that find a style. The English ones keep working. */
  keywords: Partial<Record<AgentArtStyle, readonly string[]>>
}

interface StylePickerOptions {
  /** Element that receives the picker. Give it a height to let the list scroll below the search. */
  target: Element
  /** The chosen art style. Defaults to `original`. */
  artStyle?: AgentArtStyle | undefined
  /** Outline of the avatar in the pictures. Defaults to `round`. */
  shape?: AgentAvatarOptions['shape']
  /** A saved drawing that replaces the shape in the pictures. */
  doodle?: AgentAvatarOptions['doodle']
  /** What the avatar in the pictures is made of. Defaults to `fur`. */
  material?: AgentAvatarOptions['material']
  /** Color of the avatar in the pictures. Each style shows its own colors when omitted. */
  color?: AgentAvatarOptions['color']
  /** Show the chosen style on a moving avatar above the list. Defaults to `true`. */
  preview?: boolean | undefined
  /** Replace some of the English texts. */
  labels?: Partial<StylePickerLabels> | undefined
  /** Called as soon as someone chooses another style. Update the avatar and store the choice here. */
  onPick?: ((artStyle: AgentArtStyle) => void) | undefined
}

interface StylePicker {
  /** Element appended to the target. */
  readonly element: HTMLElement
  /** The chosen art style. */
  readonly artStyle: AgentArtStyle
  /** Change some options. Omitted ones keep their value, and `undefined` restores the default. */
  update(options: Partial<Omit<StylePickerOptions, 'target'>>): void
  /** Release listeners and remove the picker. */
  destroy(): void
}

interface Card {
  id: AgentArtStyle
  button: HTMLButtonElement
  name: HTMLElement
  /** The name with marks where it may wrap. */
  title: string
  canvas: HTMLCanvasElement
  /** Width and height of the picture in CSS pixels. */
  size: number
  /** Everything that finds the style, in a simple spelling. */
  words: string
  /** Whether the card is on screen or close to it. */
  near: boolean
  /** The look that the picture shows. */
  drawn: string
  /** Whether the picture has flat shapes because the browser could not draw materials. */
  flat: boolean
}

interface Group {
  id: (typeof GROUPS)[number]
  element: HTMLElement
  heading: HTMLElement
  cards: readonly Card[]
}

type Texts = Omit<StylePickerLabels, 'names' | 'keywords'>

/** Groups of styles from top to bottom. Each one has its heading among the texts. */
const GROUPS = ['game', 'general', 'more'] as const

const LABELS: Texts = {
  title: 'Art style',
  search: 'Search styles',
  game: 'Game styles',
  general: 'General styles',
  more: 'More game styles',
  found: 'Styles found: {count}',
  empty: 'No style found',
}

/** Size of the moving avatar in CSS pixels. */
const PREVIEW_SIZE = 112

/** Distance in CSS pixels from which cards that scroll into view get their picture. */
const AHEAD = '240px 0px'

/** Number of pictures whose shaders the browser builds at the same time. */
const AT_ONCE = 6

/** Milliseconds per frame for turning a drawing into a body. */
const SLICE = 8

/** Fill in the English texts. Labels can arrive from a native app as JSON, where `null` means none. */
function readTexts(labels: StylePickerOptions['labels']): Texts {
  const texts = { ...LABELS }

  for (const key of Object.keys(LABELS) as (keyof Texts)[]) {
    texts[key] = labels?.[key] ?? LABELS[key]
  }

  return texts
}

/** Drop case, accents and punctuation, so `8 bit` finds `8-bit`. */
function simplify(text: string) {
  return text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')
}

/** Show a name that may wrap at its marks. Older versions of Safari know the element, but not the mark. */
function writeName(element: HTMLElement, name: string) {
  const [first = '', ...rest] = name.split('\u200b')
  element.textContent = first

  for (const part of rest) {
    element.append(document.createElement('wbr'), part)
  }
}

function createCard(id: AgentArtStyle): Card {
  const wide = id === 'original'

  // Most styles of this group paint a scene up to the edge of the picture, which has to fit into the card.
  const scene = ART_STYLES[id].group === 'more'
  const canvas = create('canvas', '')
  const name = create('span', 'name')
  const button = create('button', 'card', create('span', 'thumb', canvas), name)
  button.classList.toggle('wide', wide)
  button.classList.toggle('scene', scene)
  button.type = 'button'
  button.tabIndex = -1
  button.dataset['id'] = id
  button.setAttribute('role', 'option')

  return {
    id,
    button,
    name,
    title: '',
    canvas,
    size: wide ? 66 : scene ? 92 : 104,
    words: '',
    near: false,
    drawn: '',
    flat: false,
  }
}

function createGroup(id: Group['id'], cards: readonly Card[]): Group {
  const heading = create('div', 'heading')
  const grid = create('div', 'cards', ...cards.map(({ button }) => button))
  const element = create('div', 'group', heading, grid)
  heading.id = id
  grid.setAttribute('role', 'presentation')
  element.setAttribute('role', 'group')
  element.setAttribute('aria-labelledby', id)

  return { id, element, heading, cards }
}

/** Find the card that an arrow key leads to. `Home` and `End` lead to the first and the last one. */
function findNext(cards: readonly Card[], from: Card, key: string): Card | undefined {
  const index = cards.indexOf(from)
  const isMirrored = getComputedStyle(from.button).direction === 'rtl'

  if (key === 'Home') {
    return cards[0]
  }

  if (key === 'End') {
    return cards[cards.length - 1]
  }

  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    return cards[index + ((key === 'ArrowRight') === isMirrored ? -1 : 1)]
  }

  if (key !== 'ArrowUp' && key !== 'ArrowDown') {
    return undefined
  }

  // The next row can belong to another group, and its last one may be shorter.
  const start = from.button.getBoundingClientRect()
  let next: Card | undefined
  let least = Infinity

  for (const card of cards) {
    const box = card.button.getBoundingClientRect()
    const down = key === 'ArrowDown' ? box.top - start.bottom : start.top - box.bottom
    const aside = Math.abs(box.left + box.width / 2 - start.left - start.width / 2)
    const distance = Math.max(0, down) * 100 + aside

    if (down > -1 && distance < least) {
      next = card
      least = distance
    }
  }

  return next
}

/** List of all art styles with a picture of the user's own avatar in each of them. */
class Picker implements StylePicker {
  readonly element = document.createElement('div')
  #options: StylePickerOptions
  #cards = ART_STYLE_IDS.map(createCard)
  #groups: readonly Group[]
  #title = create('p', 'title')
  #search = create('input', '')
  #status = create('p', 'status')
  #list = create('div', 'list')
  #bot = create('div', 'bot')
  #avatar: AgentAvatar | null = null
  #chosen: AgentArtStyle = 'original'
  #isRevealed = false
  /** Everything that all pictures depend on. */
  #look = ''
  #density = 1
  /** Turns a drawing into the body of the next picture. */
  #work: Work<Figure> | null = null
  #frame = 0
  #retry = 0
  #sight: IntersectionObserver | null = null
  #leave = joinShared()
  #destroyed = false

  constructor(options: StylePickerOptions) {
    this.#options = { ...options }
    const root = this.element.attachShadow({ mode: 'open' })
    const pick = (group: string) => this.#cards.filter(({ id }) => ART_STYLES[id].group === group)
    this.#groups = GROUPS.map((group) => createGroup(group, pick(group)))
    addStyles(root, PICKER_CSS)
    root.append(
      create('div', 'top', this.#bot, create('div', 'now', this.#title, this.#search)),
      this.#status,
      this.#list,
    )
    this.#list.append(
      ...pick('original').map(({ button }) => button),
      ...this.#groups.map(({ element }) => element),
    )
    this.#list.setAttribute('role', 'listbox')
    this.#status.setAttribute('role', 'status')
    this.#bot.setAttribute('aria-hidden', 'true')
    this.#search.type = 'search'
    this.#search.enterKeyHint = 'search'
    this.#search.autocomplete = 'off'
    this.#search.autocapitalize = 'off'
    this.#search.setAttribute('autocorrect', 'off')
    this.#search.spellcheck = false
    this.#search.addEventListener('input', this.#find)
    this.#search.addEventListener('keydown', this.#leaveSearch)
    this.#list.addEventListener('click', this.#choose)
    this.#list.addEventListener('keydown', this.#move)

    // Scrolling through the results puts the keyboard of a phone away.
    this.#list.addEventListener('touchmove', () => this.#search.blur(), { passive: true })

    if (typeof IntersectionObserver !== 'undefined') {
      // `scrollMargin` does the same as `rootMargin` for lists that scroll on their own.
      const margins = { rootMargin: AHEAD, scrollMargin: AHEAD }
      this.#sight = new IntersectionObserver(this.#see, margins)
    }

    for (const card of this.#cards) {
      this.#sight?.observe(card.button)
      card.near = this.#sight === null

      // A graphics driver that restarts takes the pictures with it.
      card.canvas.addEventListener('contextrestored', () => {
        card.drawn = ''
        this.#schedule()
      })
    }

    window.addEventListener('resize', this.#measure)
    options.target.append(this.element)
    this.#read()
    this.#reveal()
  }

  get artStyle(): AgentArtStyle {
    return this.#chosen
  }

  update(options: Partial<Omit<StylePickerOptions, 'target'>>) {
    if (!this.#destroyed) {
      Object.assign(this.#options, options)
      this.#read()
    }
  }

  destroy() {
    if (this.#destroyed) {
      return
    }

    this.#destroyed = true
    cancelAnimationFrame(this.#frame)
    window.clearTimeout(this.#retry)
    window.removeEventListener('resize', this.#measure)
    this.#sight?.disconnect()
    this.#avatar?.destroy()
    this.element.remove()
    this.#leave()
  }

  #read() {
    const { artStyle, labels, preview = true } = this.#options
    const texts = readTexts(labels)
    this.#chosen = isAgentArtStyle(artStyle) ? artStyle : 'original'
    this.#list.setAttribute('aria-label', texts.title)
    this.#search.placeholder = texts.search
    this.#search.setAttribute('aria-label', texts.search)

    for (const { id, heading } of this.#groups) {
      heading.textContent = texts[id]
    }

    for (const card of this.#cards) {
      const { label, keywords } = ART_STYLES[card.id]
      const name = labels?.names?.[card.id] ?? label
      const words = [name, label, ...keywords, ...(labels?.keywords?.[card.id] ?? [])]
      card.title = name
      card.words = words.map(simplify).join('\n')
      writeName(card.name, name)
    }

    this.#bot.hidden = !preview

    if (preview) {
      this.#show()
    } else {
      this.#avatar?.destroy()
      this.#avatar = null
    }

    this.#mark()
    this.#filter()
    this.#measure()
  }

  /** Show the chosen style on the moving avatar. */
  #show() {
    const { shape, doodle, material, color } = this.#options
    const look = { shape, doodle, material, color, artStyle: this.#chosen }

    if (this.#avatar) {
      this.#avatar.update(look)
    } else {
      this.#avatar = new AgentAvatar({
        target: this.#bot,
        size: PREVIEW_SIZE,
        interactive: true,
        ...look,
      })
    }
  }

  /** Mark the chosen style. It is also where the Tab key enters the list. */
  #mark() {
    for (const { id, button, title } of this.#cards) {
      const isChosen = id === this.#chosen
      button.setAttribute('aria-selected', String(isChosen))

      if (isChosen) {
        writeName(this.#title, title)
      }
    }
  }

  /** Scroll the list, but not the page around it, to the chosen style as soon as it is visible. */
  #reveal() {
    const { button } = this.#cards.find(({ id }) => id === this.#chosen)!
    const list = this.#list.getBoundingClientRect()
    const card = button.getBoundingClientRect()
    this.#isRevealed ||= list.height > 0

    if (card.bottom > list.bottom) {
      this.#list.scrollTop += card.top + card.height / 2 - list.top - list.height / 2
    }
  }

  #listShown() {
    return this.#cards.filter(({ button }) => !button.hidden)
  }

  #find = () => {
    this.#filter()
    this.#list.scrollTop = 0
  }

  /** Show the styles that match the search. */
  #filter() {
    const words = this.#search.value.split(/\s+/).map(simplify).filter(Boolean)
    const { empty, found } = readTexts(this.#options.labels)

    for (const { button, words: known } of this.#cards) {
      button.hidden = !words.every((word) => known.includes(word))
    }

    for (const { element, cards } of this.#groups) {
      element.hidden = cards.every(({ button }) => button.hidden)
    }

    const shown = this.#listShown()
    const entry = shown.find(({ id }) => id === this.#chosen) ?? shown[0]

    for (const card of this.#cards) {
      card.button.tabIndex = card === entry ? 0 : -1
    }

    const count = shown.length > 0 ? found.replace('{count}', String(shown.length)) : empty
    const status = words.length > 0 ? count : ''
    this.#list.hidden = shown.length === 0
    this.#status.className = shown.length > 0 ? 'status quiet' : 'status'

    // Screen readers may repeat a text that is set again.
    if (this.#status.textContent !== status) {
      this.#status.textContent = status
    }
  }

  /** Go from the search to the results. */
  #leaveSearch = (event: KeyboardEvent) => {
    // Input methods use the same keys to choose a word.
    if ((event.key === 'ArrowDown' || event.key === 'Enter') && !event.isComposing) {
      event.preventDefault()
      this.#cards.find(({ button }) => button.tabIndex === 0)?.button.focus()
    }
  }

  #cardOf(target: EventTarget | null) {
    return this.#cards.find(({ button }) => button.contains(target as Node | null))
  }

  #choose = (event: MouseEvent) => {
    const card = this.#cardOf(event.target)

    if (!card || card.id === this.#chosen) {
      return
    }

    this.#chosen = card.id
    this.#options.artStyle = card.id
    this.#mark()
    this.#enter(card)

    if (this.#avatar) {
      this.#show()
    }

    this.#options.onPick?.(card.id)
  }

  #move = (event: KeyboardEvent) => {
    const from = this.#cardOf(event.target)
    const next = from && findNext(this.#listShown(), from, event.key)

    if (next) {
      event.preventDefault()
      this.#enter(next)
      next.button.focus()
    }
  }

  /** Let the Tab key return to a card. */
  #enter(entry: Card) {
    for (const card of this.#cards) {
      card.button.tabIndex = card === entry ? 0 : -1
    }
  }

  #see = (entries: readonly IntersectionObserverEntry[]) => {
    for (const { target, isIntersecting } of entries) {
      this.#cardOf(target)!.near = isIntersecting
    }

    if (!this.#isRevealed) {
      this.#reveal()
    }

    this.#schedule()
  }

  /** Notice a new look of the avatar or another density of the screen. */
  #measure = () => {
    const { shape, doodle, material, color } = this.#options
    this.#density = Math.min(3, window.devicePixelRatio || 1)
    this.#look = JSON.stringify([shape, doodle, material, color, this.#density])
    this.#schedule()
  }

  #figureOf(id: AgentArtStyle): Work<Figure> {
    const { shape, doodle, material } = this.#options

    return resolveFigureSlowly(shape, material, id, doodle)
  }

  /** Whether the body of a style still has to be made. A drawing takes some frames, and only once. */
  #isBusy(id: AgentArtStyle) {
    if (this.#work && !continueWork(this.#work, SLICE)) {
      return true
    }

    const work = this.#figureOf(id)
    this.#work = continueWork(work, SLICE) ? null : work

    return this.#work !== null
  }

  #listWaiting() {
    return this.#cards.filter(({ near, drawn }) => near && drawn !== this.#look)
  }

  #schedule() {
    if (!this.#destroyed && this.#frame === 0 && this.#listWaiting().length > 0) {
      this.#frame = requestAnimationFrame(this.#drawNext)
    }
  }

  /** Draw one missing picture per frame, so the page stays responsive. */
  #drawNext = () => {
    this.#frame = 0
    const renderer = shared.pool.get()
    const next = this.#listWaiting().slice(0, AT_ONCE)

    if (next.some(({ id }) => this.#isBusy(id))) {
      this.#schedule()

      return
    }

    // Ask for several of them. The browser builds their shaders side by side in the background.
    const [ready] = next.filter(({ id }) => renderer?.prepare(finish(this.#figureOf(id))) ?? true)

    if (ready) {
      this.#draw(ready, renderer)
      shared.control.skip()
    }

    if (!renderer) {
      this.#wait()
    }

    this.#schedule()
  }

  /** Replace flat pictures as soon as the browser can draw materials again. */
  #wait() {
    window.clearTimeout(this.#retry)
    this.#retry = window.setTimeout(() => {
      if (!shared.pool.get()) {
        this.#wait()

        return
      }

      for (const card of this.#cards) {
        card.drawn = card.flat ? '' : card.drawn
      }

      this.#schedule()
    }, shared.pool.delay() + 50)
  }

  #draw(card: Card, renderer: FurRenderer | null) {
    const { color } = this.#options
    const { canvas, size: displaySize } = card
    const context = canvas.getContext('2d')
    const size = Math.round(displaySize * this.#density)
    const figure = finish(this.#figureOf(card.id))
    const palette = pickPalette(figure.look, color)
    const { pose } = new Rig({
      figure,
      state: 'idle',
      progress: null,
      level: null,
      look: null,
      press: null,
      reduced: true,
      optics: opticsFor(displaySize),
    })
    canvas.width = size
    canvas.height = size

    const drawn = renderer ? renderPose(renderer, pose, palette, size) : 0

    if (context && renderer && drawn > 0) {
      copyPicture(context, renderer, drawn, size)
    } else if (context) {
      paintPose(context, pose, palette, size, displaySize)
    }

    card.flat = renderer === null
    card.drawn = this.#look
    card.button.classList.add('drawn')
  }
}

/**
 * Show a list of all art styles. Every picture shows the avatar of the user, and the search also finds
 * styles by the game that inspired them.
 *
 * @example
 * createStylePicker({
 *   target: document.querySelector('#styles')!,
 *   artStyle: settings.artStyle,
 *   onPick(artStyle) {
 *     settings.artStyle = artStyle
 *     avatar.update({ artStyle })
 *   },
 * })
 */
function createStylePicker(options: StylePickerOptions): StylePicker {
  return new Picker(options)
}

export { createStylePicker }
export type { StylePicker, StylePickerLabels, StylePickerOptions }
