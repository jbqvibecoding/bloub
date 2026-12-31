import { create } from './dom.js'
import type { Sight } from './doodle/ink.js'
import type { Box, Place } from './doodle/strokes.js'

/** Width or height of the paper in its own units, whichever is shorter. */
const SPAN = 2.2

/** Width and height of the part that a saved drawing can hold. */
const REACH = 4

/** Room between a drawing and the edge of the paper, in CSS pixels. */
const EDGE = 12

/** Largest number of pixels on the paper. */
const MOST_PIXELS = 4e6

/** How fast the view moves to its next place, per second. */
const PACE = 9

function clamp(value: number, low: number, high: number) {
  return Math.max(low, Math.min(high, value))
}

/** The paper on the screen: two canvases on top of each other, and the part of the paper that they show. */
class PadView {
  /** The bot. */
  readonly stage = create('canvas', '')
  /** Lines and everything else that hands do. */
  readonly ink = create('canvas', '')
  /** Enlarges the paper, because a saved drawing can be small. */
  zoom = 1
  /** Size in CSS pixels. */
  width = 0
  height = 0
  /** Pixels of the canvases per CSS pixel. */
  density = 1
  /** Where the paper lies, in CSS pixels. */
  sight: Sight = {
    x: 0,
    y: 0,
    scale: 1,
  }
  #goal: Sight = this.sight

  /** Whether the paper is still on its way to its next place. */
  get isMoving(): boolean {
    return this.sight !== this.#goal
  }

  /** Follow the size of the paper in CSS pixels. The result tells whether it has changed. */
  resize(width: number, height: number): boolean {
    const density = Math.min(window.devicePixelRatio || 1, 3, Math.sqrt(MOST_PIXELS / (width * height)))

    if (!(width > 0 && height > 0)) {
      return false
    }

    if (width === this.width && height === this.height && density === this.density) {
      return false
    }

    this.width = width
    this.height = height
    this.density = density

    for (const canvas of [this.stage, this.ink]) {
      canvas.width = Math.round(width * density)
      canvas.height = Math.round(height * density)
    }

    return true
  }

  /** Bring a part of the paper into view. The paper stays in the middle as long as that part fits. */
  aim(room: Box | null) {
    const { width, height } = this
    const [short, long] = width < height ? [width, height] : [height, width]
    const most = Math.max(short / SPAN, long / REACH) * this.zoom
    const [left, bottom, right, top] = room ?? [0, 0, 0, 0]
    const scale = Math.min(
      most,
      (width - 2 * EDGE) / Math.max(right - left, 0.01),
      (height - 2 * EDGE) / Math.max(top - bottom, 0.01),
    )
    const goal: Sight = {
      x: clamp(width / 2, EDGE - left * scale, width - EDGE - right * scale),
      y: clamp(height / 2, EDGE + top * scale, height - EDGE + bottom * scale),
      scale,
    }
    const { sight } = this
    const distance = Math.hypot(goal.x - sight.x, goal.y - sight.y) + Math.abs(goal.scale - sight.scale)

    // Tiny steps would keep the paper moving forever.
    this.#goal = distance < 0.5 ? sight : goal
  }

  /** Move on for some seconds. `Infinity` goes to the next place at once. */
  advance(seconds: number) {
    if (!this.isMoving) {
      return
    }

    const goal = this.#goal
    const { x, y, scale } = this.sight
    const share = 1 - Math.exp(-seconds * PACE)
    const next: Sight = {
      x: x + (goal.x - x) * share,
      y: y + (goal.y - y) * share,
      scale: scale + (goal.scale - scale) * share,
    }
    const left = Math.hypot(goal.x - next.x, goal.y - next.y) + Math.abs(goal.scale - next.scale)
    this.sight = left < 0.5 ? goal : next
  }

  /** Place on the paper of a point in CSS pixels, never beyond the part that a drawing can hold. */
  toPaper(x: number, y: number): Place {
    const { sight } = this
    const most = REACH / 2

    return [
      clamp((clamp(x, 0, this.width) - sight.x) / sight.scale, -most, most),
      clamp((sight.y - clamp(y, 0, this.height)) / sight.scale, -most, most),
    ]
  }

  /** Point in CSS pixels of a place on the paper. */
  toPoint([x, y]: Place): Place {
    const { sight } = this

    return [sight.x + x * sight.scale, sight.y - y * sight.scale]
  }

  /** Clear a canvas and get ready to draw on it in CSS pixels. */
  open(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
    const context = canvas.getContext('2d')

    if (context) {
      context.setTransform(1, 0, 0, 1, 0, 0)
      context.globalAlpha = 1
      context.clearRect(0, 0, canvas.width, canvas.height)
      context.setTransform(this.density, 0, 0, this.density, 0, 0)
    }

    return context
  }
}

export { PadView, SPAN }
