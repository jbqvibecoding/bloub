import { clamp } from '@meowsora/bloub-core/internal'
import { observeWidth, subscribeFrames } from '@meowsora/bloub-core/runtime'
import { pickPalette } from './coats.js'
import { budget, continueWork } from './doodle/work.js'
import { resolveFigure, resolveFigureSlowly } from './figure.js'
import { frameFull } from './flat.js'
import { copyPicture, opticsFor, paintPose, renderPose } from './picture.js'
import { Rig } from './rig.js'
import { joinShared, shared } from './shared.js'
import { STATES, isAgentState } from './states.js'
import { reaches, touchArea, touches } from './touch.js'
import type { Coat, CoatId } from './coats.js'
import type { Work } from './doodle/work.js'
import type { Figure } from './figure.js'
import type { FurRenderer } from './gl/renderer.js'
import type { Look } from './looks.js'
import type { AgentMaterial } from './materials.js'
import type { Gesture, RigInput, Vector } from './rig.js'
import type { AgentShape } from './shapes.js'
import type { AgentState } from './states.js'
import type { AgentArtStyle } from './styles.js'

/** How to draw the character. */
type AvatarFinish = 'auto' | 'fur' | 'flat'

interface AgentAvatarOptions {
  /** Element that receives the canvas. */
  target: Element
  /** What the agent is doing. Defaults to `idle`. */
  state?: AgentState | undefined
  /**
   * Completed share of the current task, from 0 to 1. While `working`, the ring fills to match.
   * Leave it out when the amount of work is unknown, and the ring spins instead.
   */
  progress?: number | null | undefined
  /** Outline of the body. Defaults to `round`. */
  shape?: AgentShape | undefined
  /**
   * A drawing that becomes the body and replaces `shape`, as the text that `createDoodlePad` gives. A
   * link to a drawing made with claymation works as well. Any other text is ignored.
   */
  doodle?: string | undefined
  /**
   * What the character is made of. Defaults to `fur`. Art styles that are a material themselves, such
   * as `knit`, replace it.
   */
  material?: AgentMaterial | undefined
  /** How the character is drawn. Defaults to `original`, which shows the material itself. */
  artStyle?: AgentArtStyle | undefined
  /**
   * Preset coat, six-digit hex color or complete coat. Defaults to `blue`, or to the colors of the
   * art style.
   */
  color?: CoatId | (string & {}) | Coat | undefined
  /** Width and height in CSS pixels. Fills the width of the target when omitted. */
  size?: number | undefined
  /** Look toward the pointer. Defaults to `true`. */
  follow?: boolean | undefined
  /** Let the pointer brush and press the body. Defaults to `false`. */
  interactive?: boolean | undefined
  /** Contact shadow under the body. Defaults to `true`. */
  shadow?: boolean | undefined
  /**
   * Draw the material or flat shapes. `auto`, the default, draws the material from 28 pixels up and
   * falls back to flat shapes when WebGL 2 is unavailable. `fur` draws every material and every art
   * style at any size.
   */
  finish?: AvatarFinish | undefined
  /**
   * Show still poses instead of animating. `auto`, the default, follows the system's reduced
   * motion setting.
   */
  motion?: 'auto' | 'full' | 'reduced' | undefined
  /**
   * Highest frame rate. Calm states run at half of it, and `claymation` shows 12 pictures per second.
   * Defaults to 60.
   */
  fps?: number | undefined
  /** Accessible name. Defaults to an English description of the state. */
  ariaLabel?: string | undefined
}

/** Smallest display size that still shows the material, in CSS pixels. */
const FUR_SIZE = 28

/** Seconds in which one still picture dissolves into the next with reduced motion. */
const FADE = 0.16

/** Seconds without pointer movement before the eyes wander again. */
const BOREDOM = 3.5

/** Milliseconds per frame for turning a drawing into a body. */
const SLICE = 6

const CALM: ReadonlySet<AgentState> = new Set(['idle', 'asking', 'notify', 'success', 'failed', 'asleep'])

const pointer = {
  x: 0,
  y: 0,
  at: -Infinity,
  watchers: 0,
}

function movePointer(clientX: number, clientY: number) {
  pointer.x = clientX
  pointer.y = clientY
  pointer.at = performance.now()
}

function trackPointer(event: PointerEvent) {
  movePointer(event.clientX, event.clientY)
}

function losePointer() {
  pointer.at = -Infinity
}

function watchPointer() {
  if (pointer.watchers++ === 0) {
    window.addEventListener('pointermove', trackPointer, { passive: true })
    document.documentElement.addEventListener('pointerleave', losePointer)
  }

  return () => {
    if (--pointer.watchers === 0) {
      window.removeEventListener('pointermove', trackPointer)
      document.documentElement.removeEventListener('pointerleave', losePointer)
    }
  }
}

/** Animated avatar that shows what an agent is doing. */
class AgentAvatar {
  /** Canvas appended to the target. Attach click handlers here or on a surrounding button. */
  readonly canvas: HTMLCanvasElement

  /** Called with the new `outline`. A drawing changes it only after some frames. */
  onOutline: ((outline: readonly number[]) => void) | null = null

  #options: AgentAvatarOptions
  #context: CanvasRenderingContext2D
  #rig: Rig
  /** The figure that the options ask for. The rig receives it once it can be drawn. */
  #figure: Figure
  /** Makes the next figure while the avatar still shows this one. */
  #work: Work<Figure> | null = null
  /** What the latest figure was made from. */
  #wish = ''
  #input: RigInput
  /** Colors by art style, because the body wears the old one for the first half of a change. */
  #palettes = new Map<Look | null, ReturnType<typeof pickPalette>>()
  #leave = joinShared()
  #cssSize = 0
  #pixels = 0
  #time = -1
  #lively = 0
  #rate = 0
  #visible = true
  #stopFrames: (() => void) | null = null
  #stopPointer: (() => void) | null = null
  #resize: ResizeObserver | null = null
  #sight: IntersectionObserver | null = null
  #media: MediaQueryList | null = null
  #touch: { id: number; last: Vector } | null = null
  #hover: Vector | null = null
  /** Last frame before a change with reduced motion, and how much of it has dissolved. */
  #ghost: { canvas: HTMLCanvasElement; gone: number } | null = null
  #retry = 0
  #destroyed = false

  constructor(options: AgentAvatarOptions) {
    this.#options = { ...options }
    this.canvas = document.createElement('canvas')
    this.canvas.setAttribute('role', 'img')
    Object.assign(this.canvas.style, {
      display: 'block',
      aspectRatio: '1',
      userSelect: 'none',
      webkitUserSelect: 'none',
      webkitTapHighlightColor: 'transparent',
    })
    const context = this.canvas.getContext('2d')

    if (!context) {
      this.#leave()
      throw new Error('AgentAvatar needs a 2D canvas.')
    }

    this.#context = context
    this.#media = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null
    this.#figure = resolveFigure(options.shape, options.material, options.artStyle, options.doodle)
    this.#input = {
      figure: this.#figure,
      state: 'idle',
      progress: null,
      level: null,
      look: null,
      press: null,
      reduced: false,
      optics: opticsFor(options.size ?? 120),
    }
    this.#read()
    this.#rig = new Rig(this.#input)
    options.target.append(this.canvas)

    this.#media?.addEventListener('change', this.#refresh)
    document.addEventListener('visibilitychange', this.#refresh)

    // A graphics driver that restarts takes still pictures with it.
    this.canvas.addEventListener('contextrestored', this.#refresh)
    this.canvas.addEventListener('pointerdown', this.#pressDown)
    this.canvas.addEventListener('pointermove', this.#pressMove)
    this.canvas.addEventListener('pointerup', this.#pressUp)
    this.canvas.addEventListener('pointercancel', this.#pressUp)
    this.canvas.addEventListener('pointerleave', this.#hoverOut)

    this.#resize = observeWidth(this.canvas, (physical, displaySize) => this.#fit(physical, displaySize))

    if (typeof IntersectionObserver !== 'undefined') {
      this.#sight = new IntersectionObserver((entries) => {
        this.#visible = entries.at(-1)?.isIntersecting ?? true
        this.#refresh()
      })
      this.#sight.observe(this.canvas)
    }

    const size = options.size ?? (this.canvas.getBoundingClientRect().width || 120)
    this.#fit(size * (window.devicePixelRatio || 1), size)
    this.#refresh()
  }

  /** The state on screen. */
  get state(): AgentState {
    return this.#input.state
  }

  /**
   * Loudness of the microphone or the voice, from 0 to 1. Set it as often as you like while
   * `listening` or `speaking`. `null` imitates a voice.
   */
  get level(): number | null {
    return this.#input.level
  }

  set level(value: number | null) {
    this.#input.level = value === null || !Number.isFinite(value) ? null : clamp(value)
  }

  /**
   * Edge of the area that reacts to clicks, as pairs of x and y. They run clockwise from 0 at the top
   * left of the canvas to 1 at the bottom right. A new shape, drawing, material or art style gives a new
   * array.
   */
  get outline(): readonly number[] {
    return touchArea(this.#figure).outline
  }

  /** Change some options. Omitted ones keep their value, and `undefined` restores the default. */
  update(options: Partial<Omit<AgentAvatarOptions, 'target'>>) {
    if (this.#destroyed) {
      return
    }

    const before = this.#input.state
    const progress = this.#input.progress
    const color = this.#options.color
    Object.assign(this.#options, options)

    if (this.#input.reduced && !this.#ghost) {
      this.#haunt()
    }

    this.#read()
    this.#dress()

    if (this.#input.state !== before || this.#options.color !== color) {
      this.#wake(1.6)
    } else if (this.#input.progress !== progress) {
      this.#wake(0.8)
    }

    this.#refresh()
  }

  /** Play a short reaction over the current state. */
  play(gesture: Gesture) {
    this.#rig.play(gesture)
    this.#wake(2.2)
  }

  /**
   * Look toward a point in the viewport, or beyond its edges. A desktop app can pass the position of
   * the cursor anywhere on the screen. The eyes wander again a few seconds after the last call.
   */
  lookAt(clientX: number, clientY: number) {
    movePointer(clientX, clientY)
  }

  /** Let the fur and the antenna trail while the window or the element moves, in CSS pixels. */
  carry(dx: number, dy: number) {
    const scale = frameFull(this.#rig.pose.figure).size / (this.#cssSize || 1)
    this.#rig.carry(dx * scale, dy * scale)
    this.#wake(1.4)
  }

  /** End a press early, for example when the system takes over the drag of a window. */
  release() {
    if (this.#touch) {
      this.#touch = null
      this.#input.press = null
      this.#wake(1.4)
    }
  }

  /** Whether a point in the viewport touches the body, for windows that let other clicks through. */
  contains(clientX: number, clientY: number): boolean {
    const { x, y } = this.#toBody(clientX, clientY)

    return touches(this.#figure, x, y)
  }

  /** Stop the animation, release listeners and remove the canvas. */
  destroy() {
    if (this.#destroyed) {
      return
    }

    this.#destroyed = true
    window.clearTimeout(this.#retry)
    this.#stopFrames?.()
    this.#stopPointer?.()
    this.#resize?.disconnect()
    this.#sight?.disconnect()
    this.#media?.removeEventListener('change', this.#refresh)
    document.removeEventListener('visibilitychange', this.#refresh)
    this.canvas.remove()
    this.#leave()
  }

  #read() {
    const { state, progress, size, motion = 'auto', ariaLabel, interactive } = this.#options
    this.#plan()
    this.#palettes.clear()
    this.#input.state = isAgentState(state) ? state : 'idle'
    this.#input.progress =
      typeof progress === 'number' && Number.isFinite(progress) ? clamp(progress) : null
    this.#input.reduced = motion === 'reduced' || (motion === 'auto' && this.#media?.matches === true)
    const { style } = this.canvas
    const width = size === undefined ? '100%' : `${size}px`
    style.width = width
    style.height = size === undefined ? 'auto' : width

    // Brushing on a touch screen must not scroll the page.
    style.touchAction = interactive ? 'none' : ''
    this.canvas.setAttribute('aria-label', ariaLabel ?? `Agent: ${STATES[this.#input.state].label}`)

    if (this.#input.progress !== null && this.#input.state === 'working') {
      this.canvas.setAttribute('aria-description', `${Math.round(this.#input.progress * 100)}%`)
    } else {
      this.canvas.removeAttribute('aria-description')
    }
  }

  /** Make the figure that the options ask for. A new drawing takes some frames. */
  #plan() {
    const { shape, material, artStyle, doodle } = this.#options
    const wish = JSON.stringify([shape, material, artStyle, doodle])

    if (wish !== this.#wish) {
      this.#wish = wish
      this.#work = resolveFigureSlowly(shape, material, artStyle, doodle)
      this.#sculpt(this.#rate > 0 ? 0 : Infinity)
    }
  }

  /** Go on with a new figure for some milliseconds. */
  #sculpt(milliseconds: number) {
    if (!this.#work) {
      return
    }

    const done = continueWork(this.#work, milliseconds)
    shared.control.skip()

    if (done) {
      const before = this.#figure
      this.#figure = done.result
      this.#work = null

      if (this.onOutline && this.#figure !== before) {
        this.onOutline(this.outline)
      }
    }
  }

  /** Give the rig the figure that the options ask for. */
  #dress() {
    if (this.#input.figure === this.#figure) {
      return
    }

    const renderer = this.#input.reduced ? null : this.#renderer()

    // Browsers build the shaders of an art style in the background. Every frame asks again.
    if (renderer && !renderer.prepare(this.#figure)) {
      return
    }

    // The first frame of a new figure can take a tenth of a second. Draw one that nobody sees before
    // the body starts to move.
    if (renderer && this.#rate > 0) {
      const pose = { ...this.#rig.pose, figure: this.#figure }
      renderPose(renderer, pose, this.#palette(this.#figure), this.#pixels, shared.control.detail)
      renderer.finish()
      this.#time = -1
    }

    this.#input.figure = this.#figure
    this.#wake(1.6)
  }

  #fit(physical: number, displaySize: number) {
    if (this.#destroyed || !(physical > 0)) {
      return
    }

    const pixels = Math.round(Math.min(physical, 1600, displaySize * 3))
    this.#cssSize = displaySize
    this.#input.optics = opticsFor(displaySize)

    if (pixels !== this.#pixels) {
      this.#pixels = pixels
      this.canvas.width = pixels
      this.canvas.height = pixels
      this.#rig?.advance(0, this.#input)
      this.#draw()
    }
  }

  /** Run at the full frame rate for some seconds. */
  #wake(seconds: number) {
    this.#lively = Math.max(this.#lively, seconds)
  }

  #refresh = () => {
    if (this.#destroyed) {
      return
    }

    const before = this.#input.reduced
    const { motion = 'auto', follow = true } = this.#options
    this.#input.reduced = motion === 'reduced' || (motion === 'auto' && this.#media?.matches === true)
    const watching = follow && !this.#input.reduced

    if (watching && !this.#stopPointer) {
      this.#stopPointer = watchPointer()
    } else if (!watching && this.#stopPointer) {
      this.#stopPointer()
      this.#stopPointer = null
      this.#input.look = null
    }

    if (this.#input.reduced !== before) {
      this.#rig.settle()
    }

    if (this.#input.reduced) {
      this.#input.look = null
      this.#input.press = null
      this.#dress()
      this.#rig.advance(0, this.#input)
      this.#draw()
    }

    this.#pace()
  }

  /** Subscribe at the rate the current state needs, or stop while nothing is visible. */
  #pace() {
    const { fps = 60 } = this.#options
    const idle = this.#input.reduced ? this.#ghost === null : false
    const hidden = !this.#visible || document.visibilityState === 'hidden'
    const calm = CALM.has(this.#input.state) && this.#lively <= 0 && !this.#touch && !this.#hover
    const most = this.#rig.pose.figure.look?.fps ?? fps
    const rate = idle || hidden ? 0 : Math.min(most, calm ? fps / 2 : fps)

    if (rate === this.#rate) {
      return
    }

    this.#rate = rate
    this.#stopFrames?.()
    this.#stopFrames = null
    this.#time = -1

    if (rate > 0) {
      this.#stopFrames = subscribeFrames(rate, this.#frame)
    }
  }

  #frame = (ms: number) => {
    const seconds = this.#time < 0 ? 1 / 60 : (ms - this.#time) / 1000

    if (this.#time >= 0) {
      shared.control.measure(ms, seconds, this.#rate)
    }

    this.#time = ms
    this.#lively -= seconds
    this.#sculpt(budget(SLICE, seconds))
    this.#dress()

    if (this.#stopPointer) {
      this.#gaze(ms)
    }

    if (this.#ghost) {
      // The first picture of a new figure holds up a frame. That must not swallow the dissolve.
      this.#ghost.gone += Math.min(seconds, 0.05) / FADE

      if (this.#ghost.gone >= 1) {
        this.#ghost = null
      }
    }

    this.#rig.advance(seconds, this.#input)
    this.#draw()
    this.#pace()
  }

  #gaze(ms: number) {
    if ((ms - pointer.at) / 1000 > BOREDOM) {
      this.#input.look = null
      return
    }

    const box = this.canvas.getBoundingClientRect()
    const dx = pointer.x - (box.left + box.width / 2)
    const dy = pointer.y - (box.top + box.height * 0.63)
    const reach = Math.hypot(dx, dy) + Math.max(90, box.width * 0.7)
    this.#input.look = {
      x: (dx / reach) * 1.15,
      y: (dy / reach) * 1.15,
    }
  }

  /** The renderer of materials, or `null` to draw flat shapes. */
  #renderer(): FurRenderer | null {
    const { finish = 'auto' } = this.#options
    const rich = finish === 'fur' || (finish === 'auto' && this.#cssSize >= FUR_SIZE)
    const renderer = rich ? shared.pool.get() : null

    // Nothing else redraws a still avatar once the browser can draw materials again.
    if (rich && !renderer && this.#input.reduced) {
      window.clearTimeout(this.#retry)
      this.#retry = window.setTimeout(this.#refresh, shared.pool.delay() + 50)
    }

    return renderer
  }

  #palette({ look }: Figure) {
    const known = this.#palettes.get(look)

    if (known) {
      return known
    }

    const palette = pickPalette(look, this.#options.color)
    this.#palettes.set(look, palette)

    return palette
  }

  #draw() {
    const { shadow = true } = this.#options
    const size = this.#pixels
    const context = this.#context
    const { pose } = this.#rig
    const ghost = this.#ghost

    if (!shadow) {
      pose.shadow.alpha = 0
    }

    context.clearRect(0, 0, size, size)

    // Reduced motion replaces the movement between two stills with a short dissolve.
    if (ghost) {
      context.globalAlpha = 1 - ghost.gone
      context.drawImage(ghost.canvas, 0, 0)
    }

    const palette = this.#palette(pose.figure)
    const renderer = this.#renderer()
    const drawn = renderer ? renderPose(renderer, pose, palette, size, shared.control.detail) : 0

    if (renderer && drawn > 0) {
      context.globalAlpha = ghost?.gone ?? 1
      copyPicture(context, renderer, drawn, size)
      context.globalAlpha = 1
    } else {
      context.globalAlpha = 1
      paintPose(context, pose, palette, size, this.#cssSize)
    }
  }

  /** Keep the current frame to dissolve from. */
  #haunt() {
    const canvas = document.createElement('canvas')
    canvas.width = this.canvas.width
    canvas.height = this.canvas.height
    canvas.getContext('2d')?.drawImage(this.canvas, 0, 0)
    this.#ghost = {
      canvas,
      gone: 0,
    }
  }

  #toBody(clientX: number, clientY: number): Vector {
    const box = this.canvas.getBoundingClientRect()
    const frame = frameFull(this.#rig.pose.figure)
    const scale = frame.size / (box.width || 1)

    return {
      x: (clientX - box.left) * scale + frame.x,
      y: (clientY - box.top) * scale + frame.y,
    }
  }

  #pressDown = (event: PointerEvent) => {
    if (!this.#options.interactive || this.#input.reduced || event.button !== 0) {
      return
    }

    const at = this.#toBody(event.clientX, event.clientY)

    if (!reaches(this.#figure, at.x, at.y)) {
      return
    }

    this.canvas.setPointerCapture(event.pointerId)
    this.#touch = {
      id: event.pointerId,
      last: at,
    }
    this.#input.press = at
    this.#pace()
  }

  #pressMove = (event: PointerEvent) => {
    if (!this.#options.interactive) {
      return
    }

    const at = this.#toBody(event.clientX, event.clientY)

    if (this.#touch?.id === event.pointerId) {
      this.#rig.brush(this.#touch.last, at)
      this.#touch.last = at
      this.#input.press = at
    } else if (event.pointerType !== 'touch') {
      if (this.#hover && reaches(this.#figure, at.x, at.y)) {
        // A passing pointer ruffles the coat more gently than a hand.
        const { x, y } = this.#hover
        this.#rig.brush({ x: (x + at.x) / 2, y: (y + at.y) / 2 }, at)
      }

      this.#hover = at
      this.#pace()
    }
  }

  #pressUp = (event: PointerEvent) => {
    if (this.#touch?.id === event.pointerId) {
      this.release()
    }
  }

  #hoverOut = () => {
    this.#hover = null
    this.#wake(1.2)
  }
}

export { AgentAvatar }
export type { AgentAvatarOptions, AvatarFinish }
