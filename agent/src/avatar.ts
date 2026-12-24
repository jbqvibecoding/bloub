import { clamp } from '@meowsora/bloub-core/internal'
import { observeWidth, subscribeFrames } from '@meowsora/bloub-core/runtime'
import { createPalette, resolveCoat } from './coats.js'
import { FULL, drawFlat, paintFlat } from './flat.js'
import { FurRenderer } from './gl/renderer.js'
import { Rig } from './rig.js'
import { STATES, isAgentState } from './states.js'
import type { Coat, CoatId } from './coats.js'
import type { View } from './gl/renderer.js'
import type { Gesture, RigInput, Vector } from './rig.js'
import type { AgentState } from './states.js'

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
  /** Preset coat, six-digit hex color or complete coat. Defaults to `blue`. */
  color?: CoatId | (string & {}) | Coat | undefined
  /** Width and height in CSS pixels. Fills the width of the target when omitted. */
  size?: number | undefined
  /** Look toward the pointer. Defaults to `true`. */
  follow?: boolean | undefined
  /** Let the pointer brush and press the fur. Defaults to `false`. */
  interactive?: boolean | undefined
  /** Contact shadow under the body. Defaults to `true`. */
  shadow?: boolean | undefined
  /**
   * Draw fur or flat shapes. `auto`, the default, draws fur from 28 pixels up and falls back to
   * flat shapes when WebGL 2 is unavailable.
   */
  finish?: AvatarFinish | undefined
  /**
   * Show still poses instead of animating. `auto`, the default, follows the system's reduced
   * motion setting.
   */
  motion?: 'auto' | 'full' | 'reduced' | undefined
  /** Highest frame rate. Calm states run at half of it. Defaults to 60. */
  fps?: number | undefined
  /** Accessible name. Defaults to an English description of the state. */
  ariaLabel?: string | undefined
}

/** Smallest display size that still shows individual fibers, in CSS pixels. */
const FUR_SIZE = 28

const TUFT_SIZE = 40

const FADE = 160

/** Seconds without pointer movement before the eyes wander again. */
const BOREDOM = 3.5

const CALM: ReadonlySet<AgentState> = new Set(['idle', 'asking', 'notify', 'success', 'failed', 'asleep'])

interface Shared {
  renderer: FurRenderer | null
  users: number
  /** Share of the fibers to draw. Falls when frames arrive late. */
  detail: number
  late: number
}

const shared: Shared = {
  renderer: null,
  users: 0,
  detail: 1,
  late: 0,
}

let unavailable = false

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

function getRenderer() {
  if (!shared.renderer && !unavailable) {
    shared.renderer = FurRenderer.create()
    unavailable = shared.renderer === null
  }

  return shared.renderer?.lost ? null : shared.renderer
}

/** Enlarge the eyes and the antenna at small sizes, where they carry the whole expression. */
function opticsFor(size: number) {
  const small = clamp((72 - size) / 48)

  return {
    eyes: 1 + 0.26 * small,
    wires: 1 + 0.08 * small,
  }
}

/** Animated avatar that shows what an agent is doing. */
class AgentAvatar {
  /** Canvas appended to the target. Attach click handlers here or on a surrounding button. */
  readonly canvas: HTMLCanvasElement
  #options: AgentAvatarOptions
  #context: CanvasRenderingContext2D
  #rig: Rig
  #input: RigInput
  #palette = createPalette(resolveCoat())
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
  #ghost: { canvas: HTMLCanvasElement; from: number; gone: number } | null = null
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
      throw new Error('AgentAvatar needs a 2D canvas.')
    }

    this.#context = context
    this.#media = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null
    this.#input = {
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
    shared.users++
    options.target.append(this.canvas)

    this.#media?.addEventListener('change', this.#refresh)
    document.addEventListener('visibilitychange', this.#refresh)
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
    const scale = FULL.size / (this.#cssSize || 1)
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

    return Math.hypot(x / 1.1, (y - 0.02) / 1.02) <= 1 || (Math.abs(x) < 0.4 && y > -1.75 && y < 0)
  }

  /** Stop the animation, release listeners and remove the canvas. */
  destroy() {
    if (this.#destroyed) {
      return
    }

    this.#destroyed = true
    this.#stopFrames?.()
    this.#stopPointer?.()
    this.#resize?.disconnect()
    this.#sight?.disconnect()
    this.#media?.removeEventListener('change', this.#refresh)
    document.removeEventListener('visibilitychange', this.#refresh)
    this.canvas.remove()

    // Browsers limit the number of live WebGL contexts, so return this one with its last user.
    if (--shared.users === 0) {
      shared.renderer?.dispose()
      shared.renderer = null
      shared.detail = 1
    }
  }

  #read() {
    const { state, progress, color, size, motion = 'auto', ariaLabel, interactive } = this.#options
    this.#input.state = isAgentState(state) ? state : 'idle'
    this.#input.progress =
      typeof progress === 'number' && Number.isFinite(progress) ? clamp(progress) : null
    this.#input.reduced = motion === 'reduced' || (motion === 'auto' && this.#media?.matches === true)
    this.#palette = createPalette(resolveCoat(color))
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
    const rate = idle || hidden ? 0 : calm ? fps / 2 : fps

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
    const late = this.#time >= 0 && seconds > 1.6 / this.#rate && seconds < 0.5
    this.#time = ms
    this.#lively -= seconds

    // Draw fewer fibers after a run of late frames. One slow frame proves nothing.
    shared.late = clamp(shared.late + (late ? 1 : -0.5), 0, 24)

    if (shared.late >= 24 && shared.detail > 0.25) {
      shared.detail *= 0.6
      shared.late = 0
    }

    if (this.#stopPointer) {
      this.#gaze(ms)
    }

    if (this.#ghost) {
      this.#ghost.from = Math.min(this.#ghost.from, ms)
      this.#ghost.gone = clamp((ms - this.#ghost.from) / FADE)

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

  #draw() {
    const { finish = 'auto', shadow = true } = this.#options
    const size = this.#pixels
    const furry = finish === 'fur' || (finish === 'auto' && this.#cssSize >= FUR_SIZE)
    const renderer = furry ? getRenderer() : null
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

    if (renderer) {
      const scale = size / FULL.size
      const view: View = {
        width: size,
        height: size,
        scale,
        x: -FULL.x * scale,
        y: -FULL.y * scale,
      }
      renderer.draw(pose, this.#palette, view, shared.detail)
      context.globalAlpha = ghost?.gone ?? 1
      context.drawImage(renderer.canvas, 0, renderer.canvas.height - size, size, size, 0, 0, size, size)
      context.globalAlpha = 1
    } else {
      context.globalAlpha = 1
      paintFlat(context, drawFlat(pose, this.#palette, { tufts: this.#cssSize >= TUFT_SIZE }), FULL, size)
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
      from: Infinity,
      gone: 0,
    }
  }

  #toBody(clientX: number, clientY: number): Vector {
    const box = this.canvas.getBoundingClientRect()
    const scale = FULL.size / (box.width || 1)

    return {
      x: (clientX - box.left) * scale + FULL.x,
      y: (clientY - box.top) * scale + FULL.y,
    }
  }

  #pressDown = (event: PointerEvent) => {
    if (!this.#options.interactive || this.#input.reduced || event.button !== 0) {
      return
    }

    const at = this.#toBody(event.clientX, event.clientY)

    if (Math.hypot(at.x / 1.12, at.y / 1.05) > 1) {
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
      if (this.#hover && Math.hypot(at.x, at.y) < 1.15) {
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
