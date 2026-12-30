// The rules for hands on the paper come from draw.js and stickers.js of claymation by Narinthon Yangngam
// (MIT). See THIRD_PARTY_NOTICES.md.

import { subscribeFrames } from '@meowsora/bloub-core/runtime'
import { create } from './dom.js'
import { PAINTS } from './doodle/crayons.js'
import {
  addLetter,
  addLimb,
  addPrint,
  addSticker,
  changeStep,
  createBlank,
  dragLimb,
  dragPrint,
  findMiddle,
  findSticker,
  isLetter,
  isOff,
  outlineSticker,
  removeLetter,
  removeStep,
  scaleSticker,
  settle,
  startLimb,
  startPrint,
  turnSticker,
} from './doodle/edit.js'
import { DARK, WASH, drawInk, drawRoll, pickWax } from './doodle/ink.js'
import { sizeLimb } from './doodle/lumps.js'
import { inkWidth } from './doodle/raise.js'
import { SKETCH_IDS, drawSketch } from './doodle/sketches.js'
import { paintStamp } from './doodle/stamps.js'
import { LETTERS, STICKERS, STICKER_IDS } from './doodle/stickers.js'
import { boxOf, simplify, sizeOf } from './doodle/strokes.js'
import { continueWork, finish } from './doodle/work.js'
import { resolveFigure, sculptDoodle } from './figure.js'
import { namePiece, readTexts } from './pad-labels.js'
import { PadParts } from './pad-parts.js'
import { SharePage, handOver } from './pad-share.js'
import { PadView, SPAN } from './pad-view.js'
import { Puppet } from './puppet.js'
import { toHex, toLch } from './ramp.js'
import { joinShared, shared } from './shared.js'
import { Drawing, createSheet, isBlank, isCrowded, keepModel, measureDoodle, openModel } from './sheet.js'
import { Tray } from './tray.js'
import type { AgentAvatarOptions } from './avatar.js'
import type { Crayon } from './doodle/crayons.js'
import type { Print, Word } from './doodle/edit.js'
import type { Ink } from './doodle/raise.js'
import type { Doodle, StickerStep } from './doodle/recipe.js'
import type { Sculpture } from './doodle/sculpt.js'
import type { AgentSticker } from './doodle/stickers.js'
import type { Box, Place } from './doodle/strokes.js'
import type { Work } from './doodle/work.js'
import type { DoodlePadLabels, PadTexts } from './pad-labels.js'
import type { Tool } from './pad-parts.js'
import type { Vector } from './rig.js'
import type { Model, Result } from './sheet.js'

interface DoodlePadOptions {
  /** Element that receives the pad. Give it a height. */
  target: Element
  /**
   * A saved drawing to go on with, as the text that `onChange` and `onSave` give. A link to a drawing made
   * with claymation works as well.
   */
  doodle?: AgentAvatarOptions['doodle']
  /** What the bot is made of. Defaults to `fur`. */
  material?: AgentAvatarOptions['material']
  /** How the bot is drawn. Defaults to `original`. */
  artStyle?: AgentAvatarOptions['artStyle']
  /** Color of the bot. Lines drawn with the first crayon take it as well. */
  color?: AgentAvatarOptions['color']
  /** Animate the bot or show still poses. `auto`, the default, follows the setting of the system. */
  motion?: AgentAvatarOptions['motion']
  /** Replace some of the English texts. */
  labels?: Partial<DoodlePadLabels> | undefined
  /** Called with the new drawing after each change, or with `undefined` once the paper is empty. */
  onChange?: ((doodle: string | undefined) => void) | undefined
  /** Adds a button to the pad and is called with the drawing when someone presses it. */
  onSave?: ((doodle: string) => void) | undefined
  /** Whether people can take pictures and films of the bot with them. Defaults to `true`. */
  share?: boolean | undefined
  /**
   * Called with a picture or a film that someone wants to have. Without it, phones open their share sheet
   * and computers save the file.
   */
  onFile?: ((file: File) => void) | undefined
}

interface DoodlePad {
  /** Element appended to the target. */
  readonly element: HTMLElement
  /** The drawing as a text to store, or `undefined` while the paper is empty. */
  readonly doodle: string | undefined
  /** Change some options. Omitted ones keep their value, and `undefined` restores the default. */
  update(options: Partial<Omit<DoodlePadOptions, 'target'>>): void
  /** Release listeners and remove the pad. */
  destroy(): void
}

interface Pen {
  kind: 'draw'
  points: Place[]
}

/** A finger that leaves a dent. */
interface Press {
  kind: 'press'
  print: Print
}

/** A finger that pulls clay out of the body. */
interface Pull {
  kind: 'pull'
  path: readonly Place[]
}

/** A hand that moves a sticker on the bot, or brings a new one. */
interface Carry {
  kind: 'carry'
  /** Position among the steps of the drawing, or -1 for a new one. */
  step: number
  piece: StickerStep
  /** Where the hand took hold of it, in CSS pixels. */
  from: Place
  /** Middle of the piece, seen from the pointer, in CSS pixels. */
  grip: Place
  isMoved: boolean
}

/** What a pointer does at the moment. */
type Hand = Pen | Press | Pull | Carry

/** A drawing that draws itself. */
interface Show {
  /** Number of the line that is being drawn. */
  line: number
  /** Points of it so far. */
  points: number
  /** Seconds until it begins. */
  pause: number
}

/** Picture of a sticker in the hand. */
interface Ghost {
  canvas: HTMLCanvasElement
  /** Width in CSS pixels. */
  width: number
  /** Clockwise turn in radians. */
  turn: number
  /** Paints a sharper picture. */
  work: Work<ImageData> | null
  /** Whether it waits in its place for the clay to catch up. */
  isDropped: boolean
}

/** Share of the paper that a saved drawing fills. */
const FILL = 0.72

/** How much a small drawing may be enlarged. */
const MOST_ZOOM = 2.5

/** Distance between the points of a line. */
const STEP = 0.012

/** Largest line that counts as a dot. */
const DOT = 0.04

/** Radius of a dot on a drawing, and of one on empty paper. */
const DOTS = [0.05, 0.17] as const

/** Seconds without a line before the drawing becomes clay: at first, and at most for a slow hand. */
const PACES = [0.8, 1.9] as const

/** Lines that become clay without waiting for a rest. */
const PATIENCE = 24

/** Seconds in which lines give way to clay, and a bot leaves the paper. */
const FADE = 0.16

/** Seconds from the first look at a bot until it says hello. */
const GREETING = 0.55

/** Milliseconds per frame for turning lines into clay, while a hand is on the paper and without one. */
const SLICES = [4, 12] as const

/** Milliseconds per frame for pictures of stickers. */
const PICTURE_SLICE = 8

/** Movement in CSS pixels that turns a tap into a drag. */
const DRAG = 7

/** Height of a new sticker above a finger, in CSS pixels. */
const LIFT = 46

/** Largest picture of a sticker in the hand, in pixels. */
const MOST_GHOST = 160

/** Size of a new sticker as long as there is no clay to measure it against. */
const FIRST_SIZE = 0.4

/** Seconds for which the bot looks at a pointer that rests. */
const ATTENTION = 2.6

/** Distance from which the eyes turn all the way toward a pointer. */
const GAZE = 0.5

/** Points per second, and seconds between two lines, of a drawing that draws itself. */
const SHOW = [180, 0.16] as const

/** Colors of its further lines. */
const RAINBOW: readonly Crayon[] = ['tomato', 'mustard', 'leaf', 'sky', 'plum', 'pink']

/** Milliseconds in which an app may send back a drawing that it received before a newer one. */
const ECHO = 3000

/** How far the arrow keys move a sticker. */
const NUDGE = 0.025

const ARROWS = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
} as const

/** Stickers that keep their direction. */
const UPRIGHT: ReadonlySet<AgentSticker> = new Set(['shoes', 'ears', 'eye'])

/** Smallest width of a pad with the tools beside the paper, and its width compared with its height. */
const WIDE = [620, 1.35] as const

function clamp(value: number, low: number, high: number) {
  return Math.max(low, Math.min(high, value))
}

/** Make the outline that a dot of a crayon leaves. */
function drawDot([x, y]: Place, radius: number): Place[] {
  return Array.from({ length: 18 }, (_, i): Place => [
    x + Math.cos(i * 0.37) * radius,
    y + Math.sin(i * 0.37) * radius,
  ])
}

/** Smallest box around both. */
function join(a: Box | null, b: Box): Box {
  return a ? [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])] : b
}

/** Paper on which a drawing becomes a bot. */
class Pad implements DoodlePad {
  #options: DoodlePadOptions
  #texts: PadTexts
  #leave = joinShared()
  #destroyed = false
  #view = new PadView()
  #trays = {
    stickers: this.#createTray(STICKER_IDS.filter((id) => !isLetter(id))),
    letters: this.#createTray(LETTERS),
  }
  #page = new SharePage({
    onFile: (file) => (this.#options.onFile ?? handOver)(file),
  })
  #parts = new PadParts({
    canvases: [this.#view.stage, this.#view.ink],
    trays: {
      stickers: this.#trays.stickers.element,
      letters: this.#trays.letters.element,
    },
    page: this.#page,
    onPick: (tool) => this.#pick(tool),
  })
  /** Color of the bot, and of a line drawn with it, as `#rrggbb`. */
  #coat = DARK
  #wax = DARK

  // What is on the paper
  #drawing = new Drawing()
  /** Lines that show as crayon, because they are not clay yet. */
  #ink: readonly Ink[] = []
  /** What the bot on the paper was made from. */
  #shown: Result | null = null
  /** A finished body that waits until the browser can draw it. */
  #next: Result | null = null
  #puppet = new Puppet()
  /** The drawing that the app knows, as the last text that it gave or received. */
  #known: string | undefined
  /** When the app received each text. */
  #reports = new Map<string | undefined, number>()

  // Tools
  #tool: Tool = 'draw'
  #crayon: Crayon = 'main'
  /** Color of new stickers, or `null` for their own colors. */
  #tint: Crayon | null = null
  #thickness = 1
  #hand: Hand | null = null
  /** Pointer that belongs to the hand. */
  #finger = -1
  #ghost: Ghost | null = null
  /** Position of the chosen sticker among the steps of the drawing, or -1. */
  #chosen = -1
  /** Box around it in the space of the drawing. */
  #outline: Box | null = null
  #word: Word | null = null
  #show: Show | null = null
  #sketch = Math.floor(Math.random() * SKETCH_IDS.length)

  // Time in seconds, apart from the timestamp of the latest frame
  #time = -1
  #rate = 0
  #lively = 0
  /** Until the lines on the paper become clay. */
  #rest = Infinity
  #pace: number = PACES[0]
  #sinceLift = 0
  #attention = 0
  #preview = 0
  #greeting = Infinity
  /** Opacity of closed lines. */
  #wash = 0
  /** Lines that have just become clay, and how much of them is left. */
  #fading: { lines: readonly Ink[]; alpha: number } = {
    lines: [],
    alpha: 0,
  }
  /** How much is left of a bot that leaves the paper. */
  #leaving = 0
  #pointer: Place = [0, 0]
  #isMouse = false
  #stopFrames: (() => void) | null = null
  /** Whether the lines have to be drawn once more. */
  #isDirty = true
  /** Trays that do not have all pictures yet. */
  #unpainted: readonly Tray[] = []
  /** Whether pictures and films take the place of the paper. */
  #isSharing = false
  #isVisible = true
  #resize: ResizeObserver | null = null
  #watch: IntersectionObserver | null = null
  #media: MediaQueryList | null = null

  constructor(options: DoodlePadOptions) {
    this.#options = { ...options }
    this.#texts = readTexts(options.labels)
    this.#media = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null
    this.#listen()
    options.target.append(this.element)
    this.#read()
    this.#pick('draw')
    this.#fit()
    this.#open(options.doodle)
  }

  get element(): HTMLElement {
    return this.#parts.element
  }

  get doodle(): string | undefined {
    return this.#drawing.settle()?.text
  }

  update(options: Partial<Omit<DoodlePadOptions, 'target'>>) {
    if (this.#destroyed) {
      return
    }

    const { material, artStyle, color } = this.#options
    Object.assign(this.#options, options)
    this.#read()
    const isRestyled = this.#options.material !== material || this.#options.artStyle !== artStyle
    const isReplaced = 'doodle' in options && !this.#isKnown(options.doodle)

    if (isReplaced) {
      this.#open(options.doodle)
    } else if (isRestyled) {
      // Another material or art style needs another body.
      this.#refit()
    }

    if (this.#isSharing && (isReplaced || isRestyled || this.#options.color !== color)) {
      this.#sharePicture()
    }
  }

  destroy() {
    if (this.#destroyed) {
      return
    }

    this.#flush()
    this.#destroyed = true
    this.#stopFrames?.()
    this.#resize?.disconnect()
    this.#watch?.disconnect()
    this.#media?.removeEventListener('change', this.#refresh)
    document.removeEventListener('visibilitychange', this.#hide)
    window.removeEventListener('pagehide', this.#flush)
    this.#page.clear()
    this.#parts.destroy()
    this.#leave()
  }

  #createTray(stickers: readonly AgentSticker[]) {
    return new Tray({
      stickers,
      onTap: (sticker) => this.#stick(sticker),
      onBring: (sticker, button, event) => this.#bring(sticker, button, event),
    })
  }

  #listen() {
    const { root, element, paper, crayons, handles, ...parts } = this.#parts
    parts.undo.addEventListener('click', this.#goBack)
    parts.clear.addEventListener('click', this.#wipe)
    parts.surprise.addEventListener('click', this.#perform)
    parts.pill.addEventListener('click', this.#perform)
    parts.save.addEventListener('click', this.#keep)
    parts.share.addEventListener('click', this.#openPage)
    parts.slider.addEventListener('input', this.#widen)
    this.#page.close.addEventListener('click', this.#closePage)
    element.addEventListener('keydown', this.#type)

    for (const [crayon, button] of Object.entries(crayons)) {
      button.addEventListener('click', () => this.#dip(crayon as Crayon))
    }

    handles.smaller.addEventListener('click', () =>
      this.#adjust((doodle, at) => scaleSticker(doodle, at, 1 / 1.2)),
    )
    handles.larger.addEventListener('click', () =>
      this.#adjust((doodle, at) => scaleSticker(doodle, at, 1.2)),
    )
    handles.turn.addEventListener('click', () =>
      this.#adjust((doodle, at) => turnSticker(doodle, at, Math.PI / 8)),
    )
    handles.remove.addEventListener('click', () => this.#remove())

    // Buttons on the paper are not paper.
    for (const part of [parts.bar, parts.pill]) {
      part.addEventListener('pointerdown', (event) => event.stopPropagation())
    }

    // A piece from the tray sends the events of its pointer from there.
    paper.addEventListener('pointerdown', this.#pressDown)
    root.addEventListener('pointermove', this.#pressMove as EventListener)
    root.addEventListener('pointerup', this.#pressUp as EventListener)
    root.addEventListener('pointercancel', this.#pressUp as EventListener)

    // A graphics driver that restarts takes the pictures with it.
    this.#view.stage.addEventListener('contextrestored', this.#refresh)
    this.#view.ink.addEventListener('contextrestored', this.#refresh)
    this.#media?.addEventListener('change', this.#refresh)
    document.addEventListener('visibilitychange', this.#hide)
    window.addEventListener('pagehide', this.#flush)

    if (typeof ResizeObserver !== 'undefined') {
      this.#resize = new ResizeObserver(this.#fit)
      this.#resize.observe(element)
      this.#resize.observe(paper)
    }

    if (typeof IntersectionObserver !== 'undefined') {
      this.#watch = new IntersectionObserver((entries) => {
        this.#isVisible = entries.at(-1)?.isIntersecting ?? true
        this.#refresh()
      })
      this.#watch.observe(element)
    }
  }

  /** Apply the options, except for the drawing. */
  #read() {
    const { labels, color, share = true, onSave } = this.#options
    this.#texts = readTexts(labels)
    this.#parts.name(this.#texts, labels)
    this.#page.name(this.#texts)
    this.#parts.save.hidden = !onSave
    this.#parts.share.hidden = !share
    this.#trays.stickers.element.setAttribute('aria-label', this.#texts.stickers)
    this.#trays.letters.element.setAttribute('aria-label', this.#texts.letters)
    this.#puppet.color = color
    this.#dye()
    this.#mark()
    this.#refresh()
  }

  /** Show the color of the bot on its crayon and on the stickers. */
  #dye() {
    const { artStyle, material, labels } = this.#options
    const coat = this.#puppet.palette(resolveFigure(undefined, material, artStyle)).coat.base
    this.#coat = toHex(coat)
    this.#wax = pickWax(coat)
    this.#parts.dye(
      (crayon) => (crayon === 'main' ? this.#coat : PAINTS[crayon]),
      toLch(coat)[0] > 0.7 ? DARK : '#fff3dc',
    )

    this.#unpainted = Object.values(this.#trays)

    for (const tray of this.#unpainted) {
      tray.update((sticker) => namePiece(sticker, labels), {
        crayon: this.#tint,
        main: this.#coat,
      })
    }

    this.#touch()
  }

  /** Color of a line on the paper. */
  #colorOf(crayon: Crayon) {
    return crayon === 'main' ? this.#wax : PAINTS[crayon]
  }

  // Tools

  #pick(tool: Tool) {
    this.#tool = tool
    this.#word = null
    this.#choose(-1)
    this.#parts.pick(tool)

    // Other tools need clay, so there is no reason to wait any longer.
    if (tool !== 'draw' && this.#rest < Infinity) {
      this.#rest = 0
    }

    this.#mark()
    this.#touch()
  }

  /** Take a crayon. For stickers, choosing it once more gives them back their own colors. */
  #dip(crayon: Crayon) {
    if (this.#tool === 'draw') {
      this.#crayon = crayon

      // Someone who changes the color is about to draw another line.
      if (this.#rest < Infinity) {
        this.#rest = Math.max(this.#rest, this.#pace)
      }
    } else {
      this.#tint = this.#tint === crayon ? null : crayon
      this.#dye()
      this.#adjust((doodle, at) => changeStep(doodle, at, { crayon: this.#tint ?? undefined }))
    }

    this.#mark()
    this.#touch()
  }

  #widen = () => {
    this.#thickness = Number(this.#parts.slider.value) / 10
    this.#preview = 0.9
    this.#touch()
  }

  /** Show which buttons can be used and which are chosen. */
  #mark() {
    const { undo, clear, share, save } = this.#parts
    const isEmpty = isBlank(this.#drawing.sheet)
    undo.disabled = !this.#drawing.canGoBack
    clear.disabled = isEmpty
    share.disabled = isEmpty
    save.disabled = isEmpty
    this.#parts.isEmpty = isEmpty && !this.#hand
    this.#parts.dip(this.#tool === 'draw' ? this.#crayon : this.#tint)
  }

  // The drawing

  /** Put a saved drawing on the paper, without a way back to the one before. */
  #open(text: string | undefined) {
    const model = text ? openModel(text) : null
    this.#known = text
    this.#reports.clear()
    this.#endHand()
    this.#show = null
    this.#ink = []
    this.#drawing.reset({
      ...createSheet(),
      model,
    })
    this.#view.zoom = 1

    if (model) {
      const [left, bottom, right, top] = measureDoodle(model.doodle)
      const size = Math.max(right - left, top - bottom, 0.01)
      this.#view.zoom = clamp((FILL * SPAN) / size, 1, MOST_ZOOM)
    }

    this.#forget()
    this.#begin()
    this.#mark()
  }

  /** Whether the app sends back what it has just received. Some do so only after the next change. */
  #isKnown(text: string | undefined) {
    return (
      text === this.#known ||
      performance.now() - (this.#reports.get(text) ?? Number.NEGATIVE_INFINITY) < ECHO
    )
  }

  /** Tell the app about a drawing that it does not know. */
  #report(text: string | undefined) {
    if (text === this.#known) {
      return
    }

    const now = performance.now()

    for (const [old, at] of this.#reports) {
      if (now - at > ECHO) {
        this.#reports.delete(old)
      }
    }

    this.#known = text
    this.#reports.set(text, now)
    this.#options.onChange?.(text)
  }

  /** Let the app know the latest lines, because the page may not go on. */
  #flush = () => {
    if (this.#rest < Infinity || this.#drawing.isBusy) {
      this.#report(this.doodle)
    }
  }

  #hide = () => {
    if (document.visibilityState === 'hidden') {
      this.#flush()
    }

    this.#refresh()
  }

  /** Let go of the chosen sticker and of the word, because the clay under them has changed. */
  #forget() {
    this.#word = null
    this.#choose(-1)
  }

  /** Turn everything on the paper into a body. */
  #begin() {
    this.#rest = Infinity
    this.#next = null
    this.#drawing.stop()

    if (isBlank(this.#drawing.sheet)) {
      this.#dismiss()
    } else {
      this.#drawing.start(this.#options)
    }

    this.#touch()
  }

  /** Make another body of the same drawing, unless its lines still wait. */
  #refit() {
    if (this.#rest === Infinity && !this.#hand) {
      this.#begin()
    }
  }

  /** Let the bot leave the paper. */
  #dismiss() {
    if (this.#shown) {
      this.#shown = null
      this.#leaving = 1
    }

    this.#greeting = Infinity
    this.#parts.announce('')
  }

  /** The clay on the paper, together with the lines that still wait. */
  #feel(): { model: Model; clay: Sculpture } | null {
    const model = this.#drawing.settle()

    if (!model) {
      return null
    }

    const { model: shown, clay } = this.#shown ?? {}

    return {
      model,
      clay: shown === model && clay ? clay : finish(sculptDoodle(model.text))!,
    }
  }

  /**
   * Work on the clay. `isPart` tells that the change goes back together with the one before.
   *
   * @returns Whether anything has changed.
   */
  #edit(change: (doodle: Doodle, clay: Sculpture) => Doodle | null, isPart = false): boolean {
    const found = this.#feel()
    const doodle = found && change(found.model.doodle, found.clay)

    if (!found || !doodle || doodle === found.model.doodle) {
      return false
    }

    const model = keepModel(doodle, found.model.at)

    if (!model) {
      this.#parts.say(this.#texts.full)

      return false
    }

    this.#drawing.change(
      {
        ...this.#drawing.sheet,
        lines: [],
        model,
      },
      isPart,
    )
    this.#begin()
    this.#report(model.text)
    this.#mark()

    return true
  }

  /** Whether one more thing fits on the paper. Otherwise it says so. */
  #hasRoom() {
    if (isCrowded(this.#drawing.sheet)) {
      this.#parts.say(this.#texts.full)

      return false
    }

    return true
  }

  #goBack = () => {
    if (!this.#drawing.canGoBack) {
      return
    }

    this.#endHand()
    this.#show = null
    this.#drawing.goBack()
    const { lines } = this.#drawing.sheet
    this.#ink = this.#ink.filter((line) => lines.includes(line))
    this.#forget()
    this.#begin()
    this.#report(this.doodle)
    this.#mark()
  }

  #wipe = () => {
    if (isBlank(this.#drawing.sheet)) {
      return
    }

    this.#endHand()
    this.#show = null
    this.#ink = []
    this.#drawing.change(createSheet())
    this.#view.zoom = 1
    this.#forget()
    this.#begin()
    this.#report(undefined)
    this.#mark()
  }

  #keep = () => {
    const { doodle } = this

    if (doodle) {
      this.#report(doodle)
      this.#options.onSave?.(doodle)
    }
  }

  /** Show pictures and films of the bot instead of the paper. */
  #openPage = () => {
    if (!this.doodle) {
      return
    }

    this.#endHand()
    this.#show = null
    this.#choose(-1)
    this.#isSharing = true
    this.#parts.isSharing = true
    this.#sharePicture()
    this.#page.tabs.focus()

    // Films need all the time that the device has.
    this.#schedule()
  }

  /** Begin with a picture of what is on the paper. */
  #sharePicture() {
    const { doodle } = this

    if (!doodle) {
      this.#closePage()

      return
    }

    const { material, artStyle, color } = this.#options
    this.#page.open(
      {
        doodle,
        material,
        artStyle,
        color,
        background: getComputedStyle(this.#parts.paper).backgroundColor,
      },
      this.#isCalm(),
    )
  }

  #closePage = () => {
    this.#page.clear()
    this.#isSharing = false
    this.#parts.isSharing = false
    this.#parts.share.focus()
    this.#touch()
  }

  /** Let a drawing draw itself. */
  #perform = () => {
    const drawn = drawSketch(SKETCH_IDS[this.#sketch++ % SKETCH_IDS.length]!)
    const [, bottom, , top] = boxOf(drawn.flat())
    const middle = (bottom + top) / 2
    let hue = RAINBOW.indexOf(this.#crayon)
    const lines = drawn.map((line, i): Ink => {
      hue += i > 1 && drawn.length > 3 ? 2 : 1

      return {
        points: line.map(([x, y]): Place => [x, y - middle]),
        crayon: i > 0 ? RAINBOW[hue % RAINBOW.length]! : this.#crayon,
        width: 1,
      }
    })
    this.#endHand()
    this.#drawing.change({
      ...createSheet(),
      lines,
    })
    this.#ink = lines
    this.#next = null
    this.#forget()
    this.#dismiss()
    this.#view.zoom = 1
    this.#aim()
    this.#rest = 0
    this.#show = this.#isCalm()
      ? null
      : {
          line: 0,
          points: 0,
          pause: 0,
        }
    this.#mark()
    this.#touch()
  }

  // Stickers

  /** Mark a sticker on the bot, or none with -1. */
  #choose(at: number) {
    if (at !== this.#chosen) {
      this.#chosen = at
      this.#outline = null
    }

    const step = this.#findPiece()
    this.#parts.handles.turn.hidden = step !== null && UPRIGHT.has(step.sticker)
    this.#touch()
  }

  /** The chosen sticker. */
  #findPiece(): StickerStep | null {
    const step = this.#chosen < 0 ? undefined : this.#drawing.settle()?.doodle.steps[this.#chosen]

    return step?.kind === 'sticker' ? step : null
  }

  /** Middle of a sticker in CSS pixels. */
  #findPoint(piece: StickerStep, { at }: Model): Place {
    const [x, y] = findMiddle(piece)

    return this.#view.toPoint([x + at[0], y + at[1]])
  }

  /** Choose the sticker that has just been added. */
  #chooseLast() {
    this.#choose((this.#drawing.sheet.model?.doodle.steps.length ?? 0) - 1)
  }

  /** Press a sticker onto the bot where such a thing belongs, or set a letter behind the others. */
  #stick(sticker: AgentSticker) {
    if (!this.#hasRoom()) {
      return
    }

    this.#show = null
    const isFirst = isBlank(this.#drawing.sheet)

    if (isFirst && this.#mold(sticker, [0, 0])) {
      return
    }

    const crayon = this.#tint ?? undefined

    if (isLetter(sticker)) {
      const word = this.#word
      this.#choose(-1)
      this.#edit((doodle, clay) => {
        const spelled = addLetter(doodle, clay, sticker, word, crayon)
        this.#word = spelled.word

        return spelled.doodle
      }, isFirst)
    } else {
      this.#word = null
      this.#edit((doodle, clay) => addSticker(doodle, clay, sticker, undefined, crayon), isFirst)
      this.#chooseLast()
    }
  }

  /**
   * Make clay for a sticker on empty paper.
   *
   * @returns Whether the sticker is a body itself, so that nothing is left to do.
   */
  #mold(sticker: AgentSticker, place: Place): boolean {
    const { points, isWhole } = createBlank(sticker, place)
    const own = STICKERS[sticker].paint as Crayon
    this.#forget()
    this.#drawing.change({
      ...createSheet(),
      lines: [
        {
          points,
          crayon: isWhole ? (this.#tint ?? own) : 'main',
          width: 1,
        },
      ],
    })

    if (isWhole) {
      this.#begin()
      this.#mark()
    }

    return isWhole
  }

  /** Change the chosen sticker. */
  #adjust(change: (doodle: Doodle, at: number) => Doodle) {
    const at = this.#chosen

    if (at >= 0) {
      this.#word = null
      this.#edit((doodle) => change(doodle, at))
    }
  }

  #remove() {
    const at = this.#chosen

    if (at >= 0) {
      this.#forget()
      this.#edit((doodle) => removeStep(doodle, at))
    }
  }

  /** Take away the last letter. */
  #erase() {
    const word = this.#word
    this.#choose(-1)
    this.#edit((doodle, clay) => {
      const left = removeLetter(doodle, clay, word)
      this.#word = left?.word ?? null

      return left?.doodle ?? null
    })
  }

  // Hands

  /** Point of an event in CSS pixels, measured from the corner of the paper. */
  #locate({ clientX, clientY }: PointerEvent): Place {
    const { left, top } = this.#parts.paper.getBoundingClientRect()

    return [clientX - left, clientY - top]
  }

  /** Place in the space of a drawing that is seen at a place on the paper. */
  #toClay(place: Place, { at }: Model): Place {
    const [x, y] = this.#puppet.reach(place)?.place ?? place

    return [x - at[0], y - at[1]]
  }

  /** Let the bot look at a point in CSS pixels for a while. */
  #watchPointer(event: PointerEvent, point: Place) {
    this.#pointer = point
    this.#isMouse = event.pointerType === 'mouse'
    this.#attention = ATTENTION
  }

  #pressDown = (event: PointerEvent) => {
    if (event.button !== 0 || this.#hand) {
      return
    }

    const { paper } = this.#parts
    const point = this.#locate(event)
    const place = this.#view.toPaper(...point)
    this.#watchPointer(event, point)
    this.#show = null

    // Keys only arrive while something in the pad has the focus.
    event.preventDefault()
    paper.focus({
      preventScroll: true,
    })
    this.#hand = this.#tool === 'draw' ? this.#startLine(place) : this.#grab(point, place)

    if (this.#hand) {
      this.#finger = event.pointerId
      paper.setPointerCapture(event.pointerId)
      paper.classList.add('busy')
      this.#mark()
    }

    this.#touch()
  }

  #startLine(place: Place): Pen {
    // A hand that takes its time between two lines gets more of it.
    if (this.#ink.length > 0) {
      this.#pace = clamp(this.#sinceLift * 1.8, this.#pace, PACES[1])
    }

    this.#rest = Infinity
    this.#next = null
    this.#drawing.stop()

    return {
      kind: 'draw',
      points: [place],
    }
  }

  /** Take hold of the clay or of a sticker on it. */
  #grab(point: Place, place: Place): Press | Carry | null {
    const found = this.#feel()

    if (!found) {
      return null
    }

    const { model, clay } = found
    const spot = this.#toClay(place, model)

    if (this.#tool === 'knead') {
      const print = this.#hasRoom() ? startPrint(clay, spot) : null
      this.#puppet.press = print && this.#findPress(place)

      return (
        print && {
          kind: 'press',
          print,
        }
      )
    }

    this.#word = null
    this.#choose(findSticker(model.doodle, clay, spot))
    const piece = this.#findPiece()

    if (!piece) {
      return null
    }

    const [x, y] = this.#findPoint(piece, model)

    return {
      kind: 'carry',
      step: this.#chosen,
      piece,
      from: point,
      grip: [x - point[0], y - point[1]],
      isMoved: false,
    }
  }

  /** Where a finger on the paper touches the body. */
  #findPress(place: Place): Vector | null {
    return this.#puppet.reach(place)?.at ?? null
  }

  /** Bring a new sticker from the tray. */
  #bring(sticker: AgentSticker, button: HTMLElement, event: PointerEvent) {
    if (this.#hand || !this.#hasRoom()) {
      return
    }

    this.#show = null
    this.#forget()
    const found = this.#feel()
    const crayon = this.#tint ?? undefined

    // It takes the size and the color that it would get where it belongs.
    const step =
      found && addSticker(found.model.doodle, found.clay, sticker, undefined, crayon).steps.at(-1)
    const piece: StickerStep =
      step?.kind === 'sticker'
        ? step
        : {
            kind: 'sticker',
            sticker,
            at: [0, 0],
            size: FIRST_SIZE,
            turn: 0,
            ...(crayon && { crayon }),
          }
    const point = this.#locate(event)
    const hand: Carry = {
      kind: 'carry',
      step: -1,
      piece,
      from: point,

      // A finger would hide it.
      grip: [0, event.pointerType === 'touch' ? -LIFT : 0],
      isMoved: true,
    }
    button.setPointerCapture(event.pointerId)
    this.#hand = hand
    this.#finger = event.pointerId
    this.#watchPointer(event, point)
    this.#lift(piece)
    this.#carry(point, hand)
    this.#mark()
    this.#touch()
  }

  #pressMove = (event: PointerEvent) => {
    const { left, top } = this.#parts.paper.getBoundingClientRect()
    this.#watchPointer(event, [event.clientX - left, event.clientY - top])

    if (this.#hand && event.pointerId === this.#finger) {
      // The button of the mouse came up where nobody saw it.
      if (event.pointerType === 'mouse' && event.buttons === 0) {
        this.#pressUp(event)

        return
      }

      const events = event.getCoalescedEvents?.() ?? []

      for (const { clientX, clientY } of events.length > 0 ? events : [event]) {
        this.#move([clientX - left, clientY - top])
      }

      this.#isDirty = true
    }

    this.#schedule()
  }

  #move(point: Place) {
    const hand = this.#hand!
    const place = this.#view.toPaper(...point)

    if (hand.kind === 'draw') {
      const [x, y] = hand.points.at(-1)!

      if (Math.hypot(place[0] - x, place[1] - y) > STEP) {
        hand.points.push(place)
      }
    } else if (hand.kind === 'carry') {
      this.#carry(point, hand)
    } else {
      this.#knead(place, hand)
    }
  }

  #knead(place: Place, hand: Press | Pull) {
    const { model, clay } = this.#feel()!
    const spot = this.#toClay(place, model)

    if (hand.kind === 'pull') {
      hand.path = dragLimb(clay, hand.path, spot)

      return
    }

    const print = dragPrint(clay, hand.print, spot)

    if (print) {
      hand.print = print
      this.#puppet.press = this.#findPress(place)
    } else {
      // Past the edge it was never a dent, but a handful of clay.
      this.#puppet.press = null
      this.#hand = {
        kind: 'pull',
        path: dragLimb(clay, startLimb(hand.print), spot),
      }
    }
  }

  #pressUp = (event: PointerEvent) => {
    const hand = this.#hand

    if (!hand || event.pointerId !== this.#finger) {
      return
    }

    const isCanceled = event.type === 'pointercancel'
    this.#release()

    if (hand.kind === 'draw') {
      this.#endLine(hand.points, isCanceled)
    } else if (hand.kind === 'carry') {
      this.#drop(this.#locate(event), hand, isCanceled)
    } else if (!isCanceled) {
      this.#edit((doodle, clay) =>
        hand.kind === 'press' ? addPrint(doodle, clay, hand.print) : addLimb(doodle, clay, hand.path),
      )
    }

    this.#mark()
    this.#touch()
  }

  #release() {
    this.#hand = null
    this.#finger = -1
    this.#puppet.press = null
    this.#parts.paper.classList.remove('busy')
  }

  /** Let go of everything without a change. */
  #endHand() {
    this.#release()
    this.#removeGhost()
  }

  /** Keep a finished line. A tap leaves a dot. */
  #endLine(points: readonly Place[], isCanceled: boolean) {
    const isDot = sizeOf(points) <= DOT
    const { sheet } = this.#drawing

    // A second finger or a gesture of the system ends a touch that was never meant to draw.
    if ((isDot && isCanceled) || !this.#hasRoom()) {
      if (this.#ink.length > 0) {
        this.#rest = this.#pace
      } else {
        this.#begin()
      }

      return
    }

    const width = this.#thickness
    const radius = isBlank(sheet) ? DOTS[1] * Math.sqrt(width) : DOTS[0] * width
    const line: Ink = {
      points: isDot ? drawDot(points[0]!, radius) : simplify(points),
      crayon: this.#crayon,
      width: isDot ? 1 : width,
    }
    const shown = this.#shown?.sheet === sheet ? this.#shown.model : null

    // Lines go on top of clay that hands have worked on, and then they are a part of it. Without such clay
    // the whole drawing puffs up again.
    this.#drawing.change(
      sheet.model && shown
        ? {
            ...sheet,
            model: shown,
            lines: [line],
          }
        : {
            ...sheet,
            lines: [...sheet.lines, line],
          },
    )
    this.#ink = [...this.#ink, line]
    this.#forget()
    this.#sinceLift = 0
    this.#rest = this.#ink.length < PATIENCE ? this.#pace : 0
  }

  /** Show a sticker in the hand. */
  #lift({ sticker, size, turn, crayon }: StickerStep) {
    this.#removeGhost()
    const { scale } = this.#view.sight
    const width = Math.max(1, STICKERS[sticker].frame[1] * size * scale)
    const picture = this.#trays[isLetter(sticker) ? 'letters' : 'stickers'].pictureOf(sticker)
    const canvas = create('canvas', 'ghost')
    canvas.style.width = `${width}px`
    canvas.style.height = `${width}px`

    // The picture from the tray is a little blurred, but it is there at once.
    if (picture && picture.width > 0) {
      canvas.width = picture.width
      canvas.height = picture.height
      canvas.getContext('2d')?.drawImage(picture, 0, 0)
    }

    this.#parts.root.append(canvas)
    this.#ghost = {
      canvas,
      width,
      turn: -turn,
      work: paintStamp(
        sticker,
        Math.ceil(Math.min(MOST_GHOST, width * this.#view.density)),
        crayon,
        this.#coat,
      ),
      isDropped: false,
    }
  }

  /** Move the sticker in the hand. */
  #carry(point: Place, hand: Carry) {
    const { from, grip, piece, step } = hand

    if (!hand.isMoved) {
      if (Math.hypot(point[0] - from[0], point[1] - from[1]) < DRAG) {
        return
      }

      hand.isMoved = true
      this.#lift(piece)
      const { model } = this.#feel()!
      const rest = keepModel(removeStep(model.doodle, step), model.at)

      // Meanwhile, the bot does without it.
      if (rest) {
        this.#next = null
        this.#drawing.start(this.#options, rest)
      }
    }

    this.#hold([point[0] + grip[0], point[1] + grip[1]])
  }

  /** Put the picture of the sticker in the hand at a point of the paper. */
  #hold([x, y]: Place) {
    if (!this.#ghost) {
      return
    }

    const { canvas, width, turn } = this.#ghost
    const paper = this.#parts.paper.getBoundingClientRect()
    const pad = this.element.getBoundingClientRect()
    const left = paper.left - pad.left - this.element.clientLeft + x - width / 2
    const top = paper.top - pad.top - this.element.clientTop + y - width / 2
    canvas.style.transform = `translate(${left}px, ${top}px) rotate(${turn}rad)`
  }

  /** Let go of a sticker. */
  #drop([x, y]: Place, { step, piece, grip, isMoved }: Carry, isCanceled: boolean) {
    if (!isMoved) {
      return
    }

    const { width, height } = this.#view
    const isInside = x >= 0 && y >= 0 && x <= width && y <= height
    const place = this.#view.toPaper(x + grip[0], y + grip[1])
    const isDone =
      !isCanceled &&
      (step < 0 ? isInside && this.#putOn(piece.sticker, place) : this.#putBack(step, piece, place))
    const model = isDone ? this.#drawing.settle() : null
    const kept = isDone ? this.#findPiece() : null

    // Its picture stays until the clay has caught up.
    if (this.#ghost && model && kept) {
      this.#ghost.isDropped = true
      this.#hold(this.#findPoint(kept, model))
    } else {
      this.#removeGhost()
    }

    if (!isDone) {
      this.#begin()
    }
  }

  /** Press a new sticker onto the clay at a place on the paper. */
  #putOn(sticker: AgentSticker, place: Place): boolean {
    const isFirst = isBlank(this.#drawing.sheet)

    if (isFirst && this.#mold(sticker, place)) {
      return true
    }

    const isDone = this.#edit((doodle, clay) => {
      const spot = isFirst ? undefined : this.#toClay(place, this.#drawing.settle()!)

      return addSticker(doodle, clay, sticker, spot, this.#tint ?? undefined)
    }, isFirst)
    this.#chooseLast()

    return isDone
  }

  /** Move a sticker to another place, or take it off when that is not on the clay. */
  #putBack(step: number, piece: StickerStep, place: Place): boolean {
    const { model, clay } = this.#feel()!
    const middle = this.#toClay(place, model)
    const { sticker, size } = piece

    if (isOff(clay, piece, middle)) {
      this.#choose(-1)

      return this.#edit((doodle) => removeStep(doodle, step))
    }

    // Shoes stay under the feet.
    return (
      sticker !== 'shoes' &&
      this.#edit((doodle) => changeStep(doodle, step, { at: settle(clay, sticker, middle, size) }))
    )
  }

  /** Take away the picture of the sticker in the hand. */
  #removeGhost() {
    this.#ghost?.canvas.remove()
    this.#ghost = null
  }

  // Keys

  #type = (event: KeyboardEvent) => {
    const { key, metaKey, ctrlKey, altKey, shiftKey, isComposing } = event

    if (event.defaultPrevented || altKey || isComposing) {
      return
    }

    if (this.#isSharing) {
      if (key === 'Escape') {
        event.preventDefault()
        this.#closePage()
      }

      return
    }

    if ((metaKey || ctrlKey ? this.#command(key, shiftKey) : this.#press(key)) === true) {
      event.preventDefault()
    }
  }

  /** Use a key together with Ctrl or Cmd. The result tells whether it does anything. */
  #command(key: string, isShifted: boolean): boolean {
    const isUndo = key.toLowerCase() === 'z' && !isShifted

    if (isUndo) {
      this.#goBack()
    }

    return isUndo
  }

  /** Use a key on its own. The result tells whether it does anything. */
  #press(key: string): boolean {
    const letter = LETTERS.find((id) => id === key.toUpperCase())
    const hasPiece = this.#chosen >= 0

    if (this.#tool === 'letters' && letter) {
      this.#stick(letter)
    } else if (hasPiece && key === 'Escape') {
      this.#choose(-1)
    } else if (hasPiece && Object.hasOwn(ARROWS, key)) {
      const [dx, dy] = ARROWS[key as keyof typeof ARROWS]
      this.#adjust((doodle, at) => {
        const [x, y] = (doodle.steps[at] as StickerStep).at

        return changeStep(doodle, at, { at: [x + dx * NUDGE, y + dy * NUDGE] })
      })
    } else if (key === 'Backspace' || key === 'Delete') {
      if (hasPiece) {
        this.#remove()
      } else if (this.#tool === 'letters') {
        this.#erase()
      } else {
        return false
      }
    } else {
      return false
    }

    return true
  }

  // Frames

  #isCalm() {
    const { motion = 'auto' } = this.#options

    return motion === 'reduced' || (motion === 'auto' && this.#media?.matches === true)
  }

  #fit = () => {
    const { clientWidth, clientHeight } = this.element
    const [least, ratio] = WIDE
    this.element.classList.toggle('wide', clientWidth >= least && clientWidth > clientHeight * ratio)
    const { clientWidth: width, clientHeight: height } = this.#parts.paper

    if (this.#view.resize(width, height)) {
      this.#aim()
      this.#view.advance(Infinity)
      this.#touch()
    }
  }

  /** Bring everything on the paper into view. */
  #aim() {
    let room = this.#shown ? this.#puppet.room : null

    for (const { points } of this.#ink) {
      room = join(room, boxOf(points))
    }

    this.#view.aim(room)
  }

  /** Redraw everything, for example after the system has changed a setting. */
  #refresh = () => {
    this.#puppet.reduced = this.#isCalm()
    this.#touch()
  }

  /** Draw at the full rate for a moment. */
  #touch() {
    this.#lively = Math.max(this.#lively, 0.5)
    this.#isDirty = true
    this.#schedule()
  }

  /** Draw as often as needed, or not at all while nothing changes or nobody can see it. */
  #schedule() {
    if (this.#destroyed) {
      return
    }

    const isHidden = !this.#isVisible || this.#isSharing || document.visibilityState === 'hidden'
    const isBusy =
      this.#hand !== null ||
      this.#ghost !== null ||
      this.#show !== null ||
      this.#next !== null ||
      this.#drawing.isBusy ||
      this.#view.isMoving ||
      this.#isPainting() ||
      this.#rest < Infinity ||
      this.#greeting < Infinity ||
      Math.max(this.#lively, this.#preview, this.#leaving, this.#fading.alpha) > 0
    const isAlive = this.#shown !== null && !this.#isCalm()
    const rate = isHidden ? 0 : isBusy ? 60 : isAlive ? 30 : 0

    if (rate === this.#rate) {
      return
    }

    this.#rate = rate
    this.#stopFrames?.()
    this.#stopFrames = rate > 0 ? subscribeFrames(rate, this.#frame) : null
    this.#time = -1
  }

  #frame = (ms: number) => {
    const seconds = this.#time < 0 ? 1 / 60 : (ms - this.#time) / 1000

    if (this.#time >= 0) {
      shared.control.measure(ms, seconds, this.#rate)
    }

    this.#time = ms
    this.#wait(seconds)
    this.#sculpt()
    this.#live(seconds)
    this.#draw()
    this.#schedule()
  }

  /** Let time pass for everything that waits. */
  #wait(seconds: number) {
    this.#lively -= seconds
    this.#attention -= seconds
    this.#preview -= seconds
    this.#sinceLift += seconds
    this.#fading.alpha -= seconds / FADE

    if (this.#show) {
      this.#reveal(this.#show, seconds)
    } else if (!this.#hand && this.#rest < Infinity) {
      this.#rest -= seconds

      if (this.#rest <= 0) {
        this.#begin()
      }
    }

    if (this.#leaving > 0) {
      this.#leaving -= seconds / FADE

      if (this.#leaving <= 0) {
        this.#puppet.wear(null, 0)
      }
    }

    this.#greeting -= seconds

    if (this.#greeting <= 0) {
      this.#greeting = Infinity
      this.#puppet.play('hello')
    }
  }

  /** Go on with a drawing that draws itself. */
  #reveal(show: Show, seconds: number) {
    const [pace, pause] = SHOW
    const line = this.#ink[show.line]
    show.pause -= seconds

    if (show.pause > 0) {
      return
    }

    show.points += seconds * pace

    if (line && show.points < line.points.length) {
      return
    }

    show.line++
    show.points = 0
    show.pause = pause

    if (show.line >= this.#ink.length) {
      this.#show = null
    }
  }

  /** Go on with everything that takes long. */
  #sculpt() {
    if (this.#drawing.isBusy) {
      this.#next = this.#drawing.advance(SLICES[this.#hand ? 0 : 1])
      shared.control.skip()
    } else if (this.#ghost?.work) {
      this.#sharpen(this.#ghost)
    } else if (!this.#next && !this.#hand) {
      this.#paintTray()
    }

    if (this.#next && this.#dress(this.#next)) {
      this.#next = null
    }
  }

  /** The tray that shows at the moment. */
  #findTray(): Tray | null {
    return this.#tool === 'stickers' || this.#tool === 'letters' ? this.#trays[this.#tool] : null
  }

  /** Whether pictures are missing where people see it. */
  #isPainting() {
    return this.#unpainted.some((tray) => tray === this.#findTray())
  }

  /** Go on with the pictures of the stickers. The other tray gets them as long as there is time. */
  #paintTray() {
    const [first] = this.#unpainted
    const tray = this.#isPainting() ? this.#findTray() : first

    if (tray && !tray.paint(PICTURE_SLICE)) {
      this.#unpainted = this.#unpainted.filter((other) => other !== tray)
    }
  }

  /** Go on with the picture of a sticker in the hand. */
  #sharpen(ghost: Ghost) {
    const done = ghost.work && continueWork(ghost.work, PICTURE_SLICE)

    if (done) {
      const { result } = done
      ghost.work = null
      ghost.canvas.width = result.width
      ghost.canvas.height = result.height
      ghost.canvas.getContext('2d')?.putImageData(result, 0, 0)
    }
  }

  /** Put a finished body on the paper. The result tells whether the browser could draw it already. */
  #dress(result: Result): boolean {
    const { sheet, model, costume, isPreview } = result
    const { sight, density } = this.#view

    if (!model || !costume) {
      this.#refuse()

      return true
    }

    // The next bot does not wait for the last one to leave.
    if (this.#leaving > 0) {
      this.#leaving = 0
      this.#puppet.wear(null, 0)
    }

    if (!this.#puppet.wear(costume, sight.scale * density)) {
      return false
    }

    if (!this.#shown) {
      this.#greeting = GREETING
      this.#parts.announce(this.#texts.ready)
    }

    this.#shown = result
    this.#fading = {
      lines: this.#ink,
      alpha: 1,
    }
    this.#ink = []
    this.#isDirty = true

    if (this.#ghost?.isDropped) {
      this.#removeGhost()
    }

    if (!isPreview && sheet === this.#drawing.sheet) {
      this.#report(model.text)
    }

    return true
  }

  /** Take back the latest line, because the text of the drawing would get too long with it. */
  #refuse() {
    this.#parts.say(this.#texts.full)
    this.#drawing.goBack()
    const { lines } = this.#drawing.sheet
    this.#ink = this.#ink.filter((line) => lines.includes(line))
    this.#rest = 0
    this.#mark()
  }

  /** Move the paper and the bot. */
  #live(seconds: number) {
    const puppet = this.#puppet
    const isWatching = this.#attention > 0

    // The paper holds still under a hand.
    if (!this.#hand) {
      if (this.#ink.length === 0 && !this.#shown?.isPreview) {
        this.#aim()
      }

      this.#view.advance(this.#isCalm() ? Infinity : seconds)
    }

    // So does the bot, or things would land beside the place where someone puts them.
    puppet.still =
      this.#hand !== null ||
      this.#ink.length > 0 ||
      this.#chosen >= 0 ||
      (isWatching && this.#isMouse && this.#tool !== 'draw')
    puppet.look = isWatching && !this.#isCalm() ? this.#findGaze() : null
    puppet.advance(seconds)
  }

  /** Direction from the eyes of the bot to the pointer. */
  #findGaze(): Vector | null {
    const { face } = this.#puppet

    if (!face) {
      return null
    }

    const { sight } = this.#view
    const [x, y] = this.#view.toPoint(face)
    const [dx, dy] = [(this.#pointer[0] - x) / sight.scale, (this.#pointer[1] - y) / sight.scale]
    const length = Math.max(GAZE, Math.hypot(dx, dy))

    return {
      x: dx / length,
      y: dy / length,
    }
  }

  #draw() {
    const { stage, density, sight } = this.#view
    const context = this.#view.open(stage)

    if (context) {
      context.setTransform(1, 0, 0, 1, 0, 0)
      context.globalAlpha = this.#leaving > 0 ? this.#leaving : 1
      this.#puppet.draw(context, {
        x: sight.x * density,
        y: sight.y * density,
        scale: sight.scale * density,
      })
    }

    const isInky =
      this.#hand !== null ||
      this.#ink.length > 0 ||
      this.#view.isMoving ||
      Math.max(this.#fading.alpha, this.#preview) > 0

    if (isInky || this.#isDirty) {
      this.#drawHands()
      this.#frameSticker()

      // Draw once more after the last change.
      this.#isDirty = isInky
    }
  }

  /** Draw everything that is not clay yet. */
  #drawHands() {
    const { ink, sight, width, height } = this.#view
    const context = this.#view.open(ink)

    if (!context) {
      return
    }

    const { lines, alpha } = this.#fading

    if (alpha > 0) {
      context.globalAlpha = alpha

      for (const line of lines) {
        this.#drawLine(context, line, WASH)
      }

      context.globalAlpha = 1
    }

    // Closed lines fill up until the clay takes over.
    const goal = this.#rest < Infinity ? 1 - this.#rest / this.#pace : this.#hand || this.#show ? 0 : 1
    this.#wash += (WASH * clamp(goal, 0, 1) - this.#wash) * 0.2

    for (const [i, line] of this.#ink.entries()) {
      if (!this.#show || i < this.#show.line) {
        this.#drawLine(context, line, this.#show ? 0 : this.#wash)
      } else if (i === this.#show.line && this.#show.points >= 1) {
        this.#drawLine(context, { ...line, points: line.points.slice(0, Math.ceil(this.#show.points)) })
      }
    }

    this.#drawHand(context)

    // The slider shows how thick a line gets.
    if (this.#preview > 0) {
      const radius = (inkWidth(this.#thickness) * sight.scale) / 2
      context.globalAlpha = clamp(this.#preview / 0.2, 0, 1)
      context.fillStyle = this.#colorOf(this.#crayon)
      context.beginPath()
      context.arc(width / 2, height / 2, radius, 0, Math.PI * 2)
      context.fill()
    }
  }

  #drawLine(context: CanvasRenderingContext2D, line: Ink, wash = 0) {
    drawInk(context, line, this.#colorOf(line.crayon), this.#view.sight, wash)
  }

  /** Draw what the hand is doing. */
  #drawHand(context: CanvasRenderingContext2D) {
    const hand = this.#hand
    const { sight } = this.#view

    if (hand?.kind === 'draw') {
      const [first, ...rest] = hand.points as [Place, ...Place[]]
      this.#drawLine(context, {
        // One point alone would not show.
        points: rest.length > 0 ? hand.points : [first, [first[0] + STEP / 4, first[1]]],
        crayon: this.#crayon,
        width: this.#thickness,
      })
    } else if (hand?.kind === 'press' || hand?.kind === 'pull') {
      const { model, clay } = this.#feel()!
      const [x, y] = model.at
      const origin = this.#view.toPoint([x, y])
      const spot = {
        x: origin[0],
        y: origin[1],
        scale: sight.scale,
      }

      if (hand.kind === 'pull') {
        const { crayon } = clay.body
        const color = crayon === 'main' ? this.#coat : PAINTS[crayon]
        drawRoll(context, hand.path, sizeLimb(hand.path, clay.body, clay.limbs), color, spot)
      }
    }
  }

  /** Put a frame around the chosen sticker. */
  #frameSticker() {
    const { model, clay } = this.#shown ?? {}
    const at = this.#chosen

    if (at < 0 || this.#ghost) {
      this.#outline = null
    } else if (model && clay && model === this.#drawing.settle()) {
      this.#outline = outlineSticker(model.doodle, clay, at)
    }

    // As long as the clay has not caught up with the latest change, the frame stays where it is.
    if (!this.#outline || !model) {
      this.#parts.frame(null)

      return
    }

    const [left, bottom, right, top] = this.#outline
    const [x, y] = model.at
    this.#parts.frame([
      ...this.#view.toPoint([left + x, top + y]),
      ...this.#view.toPoint([right + x, bottom + y]),
    ])
  }
}

/**
 * Show paper to draw a bot on. Lines puff up into a body that takes on the material and the art style of
 * the avatar. Hands can press and pull it, and stick ready-made pieces onto it.
 *
 * @example
 * createDoodlePad({
 *   target: document.querySelector('#pad')!,
 *   doodle: settings.doodle,
 *   onSave(doodle) {
 *     settings.doodle = doodle
 *     avatar.update({ doodle })
 *   },
 * })
 */
function createDoodlePad(options: DoodlePadOptions): DoodlePad {
  return new Pad(options)
}

export { createDoodlePad }
export type { DoodlePad, DoodlePadLabels, DoodlePadOptions }
