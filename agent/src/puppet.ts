import { DEPTH, GROUND } from './body.js'
import { pickPalette } from './coats.js'
import { RELIEF_SIZE, toCell } from './doodle/relief.js'
import { frameFull } from './flat.js'
import { paintPose, renderPose } from './picture.js'
import { deform } from './pose.js'
import { Rig } from './rig.js'
import { shared } from './shared.js'
import { ART_STYLES } from './styles.js'
import type { AgentAvatarOptions } from './avatar.js'
import type { Sight } from './doodle/ink.js'
import type { Box, Place } from './doodle/strokes.js'
import type { Figure } from './figure.js'
import type { Look } from './looks.js'
import type { Gesture, RigInput, Vector } from './rig.js'

/** A drawing that became a body, and the place on the paper where the space of the drawing begins. */
interface Costume {
  figure: Figure
  at: Place
}

/** Square on the paper that holds a picture of the bot, in units of the paper with y pointing up. */
interface Square {
  left: number
  top: number
  size: number
}

/** Largest picture in pixels, on the paper and to keep. Larger ones are enlarged. */
const MOST_PIXELS = [1400, 4096] as const

/** Steps that find the place on the clay under a finger. */
const STEPS = 6

/** Height of the antenna above the head, and half of the room for it, in body units. */
const ANTENNA = [0.72, 0.3] as const

/** Room for hair, for outlines and for the shadow under the feet, in body units. */
const HAIR = 0.13
const OUTLINE = 0.03
const SHADOW = 0.07

/** Whether the art style paints a whole picture around the body. */
function isScene({ artStyle, look }: Figure) {
  return look?.tile === true || ART_STYLES[artStyle].group === 'more'
}

/** The square of the paper that a body with everything around it takes. */
function findSquare({ figure, at }: Costume): Square {
  const { mapping } = figure.clay!
  const frame = frameFull(figure)

  return {
    left: at[0] + mapping.x + frame.x / mapping.scale,
    top: at[1] + mapping.y - (frame.y - figure.y) / mapping.scale,
    size: frame.size / mapping.scale,
  }
}

/** The part of the paper that has to be in view. */
function findRoom(costume: Costume): Box {
  const { figure, at } = costume
  const { mapping, crown, ridge, relief } = figure.clay!
  const edge = figure.pile && !figure.look ? HAIR : OUTLINE

  if (isScene(figure)) {
    const { left, top, size } = findSquare(costume)

    return [left, top - size, left + size, top]
  }

  const points = relief.loops.flatMap((loop) => loop.points)
  const [height, half] = ANTENNA
  const left = Math.min(crown - half, ...points.map(({ x }) => x - edge))
  const right = Math.max(crown + half, ...points.map(({ x }) => x + edge))
  const bottom = Math.max(GROUND - figure.y + SHADOW, ...points.map(({ y }) => y + edge))
  const top = figure.top - figure.y - ridge - height
  const [x, y] = [at[0] + mapping.x, at[1] + mapping.y]

  return [
    x + left / mapping.scale,
    y - bottom / mapping.scale,
    x + right / mapping.scale,
    y - top / mapping.scale,
  ]
}

/** The bot on the paper of the drawing pad. */
class Puppet {
  #rig: Rig | null = null
  #costume: Costume | null = null
  #room: Box | null = null
  #color: AgentAvatarOptions['color']
  #palettes = new Map<Look | null, ReturnType<typeof pickPalette>>()
  #scratch: HTMLCanvasElement | null = null
  /** Seconds since the last step of the bot. */
  #pause = 0
  #hasShadow = true
  #input: Omit<RigInput, 'figure'> = {
    state: 'idle',
    progress: null,
    level: null,
    look: null,
    press: null,
    still: false,
    reduced: false,
    optics: {
      eyes: 1,
      wires: 1,
    },
  }

  /** What is on the paper now. */
  get costume(): Costume | null {
    return this.#costume
  }

  /** The part of the paper that it needs. */
  get room(): Box | null {
    return this.#room
  }

  set color(color: AgentAvatarOptions['color']) {
    this.#color = color
    this.#palettes.clear()
  }

  /** Whether to show still poses. */
  set reduced(isReduced: boolean) {
    this.#input.reduced = isReduced
  }

  /** Direction in which the bot looks, from -1 to 1 on each axis. */
  set look(look: Vector | null) {
    this.#input.look = look
  }

  /** Place of a finger in body units. */
  set press(press: Vector | null) {
    this.#input.press = press
  }

  /** Whether the bot throws a shadow on the paper. */
  set shadow(hasShadow: boolean) {
    this.#hasShadow = hasShadow
  }

  /** Whether a hand works on the clay, so that it has to hold still. */
  set still(isStill: boolean) {
    this.#input.still = isStill
  }

  /**
   * Put on another body. The first one rises from the paper, one with another drawing takes its place at
   * once, and the same drawing in another style folds up in between.
   *
   * @param scale - Pixels of the canvas per unit of the paper.
   * @returns Whether that worked. The browser may still have to build what a new style needs.
   */
  wear(costume: Costume | null, scale: number): boolean {
    if (!costume) {
      this.#rig = null
      this.#costume = null
      this.#room = null

      return true
    }

    const { figure } = costume
    const before = this.#costume?.figure

    if (figure === before) {
      this.#costume = costume
      this.#room = findRoom(costume)

      return true
    }

    const renderer = shared.pool.get()

    if (renderer && !renderer.prepare(figure)) {
      return false
    }

    const isNew = !this.#rig
    const input = { ...this.#input, figure }
    const rig = this.#rig ?? new Rig(input)

    // The first picture of a body takes longest. Draw one that nobody sees before it starts to move.
    if (renderer) {
      const pixels = Math.max(1, Math.round(Math.min(findSquare(costume).size * scale, MOST_PIXELS[0])))
      renderPose(renderer, { ...rig.pose, figure }, this.palette(figure), pixels)
      renderer.finish()
    }

    this.#rig = rig
    this.#costume = costume
    this.#room = findRoom(costume)

    if (isNew) {
      rig.arise()
    } else if (figure.outline !== before?.outline) {
      rig.reshape(figure)
    }

    return true
  }

  /** Colors of a body. */
  palette({ look }: Pick<Figure, 'look'>) {
    const known = this.#palettes.get(look)

    if (known) {
      return known
    }

    const palette = pickPalette(look, this.#color)
    this.#palettes.set(look, palette)

    return palette
  }

  play(gesture: Gesture) {
    this.#rig?.play(gesture)
  }

  advance(seconds: number) {
    if (!this.#costume) {
      return
    }

    const { figure } = this.#costume
    const { fps } = figure.look ?? {}
    this.#pause += seconds

    // Some art styles move in steps.
    if (!fps || this.#pause >= 1 / fps - 0.004 || seconds === 0) {
      this.#rig?.advance(this.#pause, { ...this.#input, figure })
      this.#pause = 0
    }
  }

  /**
   * Draw the bot on a canvas. `sight` counts in pixels of the canvas. A picture to keep has as many
   * samples as wanted for each pixel, along both sides. Without `samples`, it has as much detail as the
   * device has time for.
   */
  draw(context: CanvasRenderingContext2D, sight: Sight, samples?: number) {
    if (!this.#rig || !this.#costume) {
      return
    }

    const { pose } = this.#rig

    if (!this.#hasShadow) {
      pose.shadow.alpha = 0
    }

    const { left, top, size } = findSquare({ ...this.#costume, figure: pose.figure })
    const place = [sight.x + left * sight.scale, sight.y - top * sight.scale] as const
    const wide = size * sight.scale
    const most = MOST_PIXELS[samples === undefined ? 0 : 1]
    const pixels = Math.max(1, Math.round(Math.min(wide * (samples ?? 1), most)))
    const detail = samples === undefined ? shared.control.detail : 1
    const palette = this.palette(pose.figure)
    const renderer = shared.pool.get()
    const drawn = renderer ? renderPose(renderer, pose, palette, pixels, detail) : 0

    if (renderer && drawn > 0) {
      const { canvas } = renderer
      context.drawImage(canvas, 0, canvas.height - drawn, drawn, drawn, ...place, wide, wide)

      return
    }

    // Flat pictures bring a coordinate system of their own.
    const scratch = (this.#scratch ??= document.createElement('canvas'))
    scratch.width = pixels
    scratch.height = pixels
    const flat = scratch.getContext('2d')

    if (flat) {
      paintPose(flat, pose, palette, pixels, wide)
      context.drawImage(scratch, ...place, wide, wide)
    }
  }

  /** Middle of the face on the paper, while the bot rests. */
  get face(): Place | null {
    if (!this.#costume) {
      return null
    }

    const { figure, at } = this.#costume
    const { mapping } = figure.clay!
    const { drawn, y } = figure.face

    return [
      at[0] + mapping.x + (drawn?.x ?? 0) / mapping.scale,
      at[1] + mapping.y - (y - figure.y) / mapping.scale,
    ]
  }

  /**
   * Find out what is seen at a place on the paper: where it is on the paper while the bot rests, and the
   * same place in body units. The bot may lean or turn at that moment.
   */
  reach([x, y]: Place): { place: Place; at: Vector } | null {
    if (!this.#rig || !this.#costume) {
      return null
    }

    const { figure, at } = this.#costume
    const { body } = this.#rig.pose
    const { mapping, relief } = figure.clay!
    const goal: Vector = {
      x: (x - at[0] - mapping.x) * mapping.scale,
      y: figure.y - (y - at[1] - mapping.y) * mapping.scale,
    }
    const found = { ...goal }

    for (let i = 0; i < STEPS; i++) {
      // The closest clay slides farthest as the body turns.
      const column = Math.round(toCell(found.x))
      const row = Math.round(toCell(found.y - figure.y))
      const isInside = column >= 0 && row >= 0 && column < RELIEF_SIZE && row < RELIEF_SIZE
      const lift = isInside ? relief.form[(row * RELIEF_SIZE + column) * 4 + 1]! : 0
      const height = (lift * lift) / DEPTH
      const [u, v] = deform(body, found.x + body.turnX * height, found.y + body.turnY * height)
      found.x += goal.x - u
      found.y += goal.y - v
    }

    return {
      at: found,
      place: [
        at[0] + mapping.x + found.x / mapping.scale,
        at[1] + mapping.y - (found.y - figure.y) / mapping.scale,
      ],
    }
  }
}

export { Puppet }
export type { Costume }
