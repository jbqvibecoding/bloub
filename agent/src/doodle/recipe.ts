// Ported from recipe.js of claymation by Narinthon Yangngam (MIT). See THIRD_PARTY_NOTICES.md.

import { FIXED_CRAYONS } from './crayons.js'
import { SAVED_STICKERS } from './stickers.js'
import { fromStep, simplify, toStep } from './strokes.js'
import type { Point } from './clay.js'
import type { Crayon } from './crayons.js'
import type { AgentSticker } from './stickers.js'
import type { Place } from './strokes.js'

/** Print of a finger, or the groove that it leaves when it is dragged. */
interface Mark {
  /** Radius of the finger. */
  radius: number
  depth: number
  /** Places on the clay, each with the direction in which the clay faces there. */
  path: readonly {
    at: Point
    normal: Point
  }[]
}

/** Clay that follows a line. A closed line becomes a cushion, and an open one a coil. */
interface StrokeStep {
  kind: 'stroke'
  points: readonly Place[]
  crayon: Crayon
  /** Thickness compared with an ordinary line. */
  width: number
}

/** Arm or leg that was pulled out of the body. */
interface LimbStep {
  kind: 'limb'
  points: readonly Place[]
}

interface MarkStep {
  kind: 'mark'
  mark: Mark
}

interface StickerStep {
  kind: 'sticker'
  sticker: AgentSticker
  at: Place
  size: number
  /** Turn in radians, counterclockwise. */
  turn: number
  /** Color, or the own colors of the piece when omitted. */
  crayon?: Crayon
}

type Step = StrokeStep | LimbStep | MarkStep | StickerStep

/**
 * What was done to a drawing, in order. The first step is the stroke of the body. Its points can lie
 * anywhere on the paper, and those of the other steps start from the middle of its lowest edge.
 */
interface Doodle {
  /** Number from 1 to 255 that decides about small differences. */
  seed: number
  steps: readonly Step[]
}

/** Drawings that claymation can read as well. */
const SHARED = '2'

/** Drawings with a crayon in the color of the avatar. */
const OWN = 'b'

/** Kinds of steps in the order in which a saved drawing counts them. */
const KINDS = ['stroke', 'limb', 'mark', 'sticker', 'wide'] as const

/** Numbers of the colors that are no crayon of claymation. */
const MAIN_COLOR = 30
const DEFAULT_COLOR = 31

/** Points of a line that one byte can count. */
const MOST_POINTS = 255

/** Steps beyond this are left out, because every one takes time to sculpt. */
const MOST_STEPS = 64

const TAU = Math.PI * 2

function clamp(value: number, low: number, high: number) {
  return Math.max(low, Math.min(high, value))
}

function toText(bytes: readonly number[]) {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
}

function toBytes(text: string) {
  return Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (letter) =>
    letter.charCodeAt(0),
  )
}

/** Leave out points of a line that has too many. */
function shorten(points: readonly Place[]) {
  return points.length > MOST_POINTS ? simplify(points) : points
}

function countColor(crayon: Crayon | undefined) {
  if (crayon === undefined) {
    return DEFAULT_COLOR
  }

  return crayon === 'main' ? MAIN_COLOR : FIXED_CRAYONS.indexOf(crayon)
}

function findCrayon(color: number): Crayon | undefined {
  return color === MAIN_COLOR ? 'main' : FIXED_CRAYONS[color]
}

/** Write a drawing as a short text for a setting, a database or a link. */
function encodeDoodle({ seed, steps: all }: Doodle): string {
  const steps = all.slice(0, MOST_STEPS)
  const bytes = [seed & 255, steps.length]

  function addPair(a: number, b: number) {
    const both = (toStep(a) << 12) | toStep(b)
    bytes.push(both >> 16, (both >> 8) & 255, both & 255)
  }

  function addHead(kind: (typeof KINDS)[number], color: number) {
    bytes.push((KINDS.indexOf(kind) << 5) | color)
  }

  for (const step of steps) {
    switch (step.kind) {
      case 'stroke': {
        const points = shorten(step.points)
        const width = clamp(Math.round(step.width * 10), 1, 255)
        addHead(width === 10 ? 'stroke' : 'wide', countColor(step.crayon))
        bytes.push(points.length)

        if (width !== 10) {
          bytes.push(width)
        }

        for (const [x, y] of points) {
          addPair(x, y)
        }

        break
      }

      case 'limb': {
        const points = shorten(step.points)
        addHead('limb', 0)
        bytes.push(points.length)

        for (const [x, y] of points) {
          addPair(x, y)
        }

        break
      }

      case 'mark': {
        const { radius, depth, path } = step.mark
        addHead('mark', 0)
        bytes.push(
          path.length,
          Math.round(clamp(radius / 0.5, 0, 1) * 255),
          Math.round(clamp(depth / 0.25, 0, 1) * 255),
        )

        for (const { at, normal } of path) {
          addPair(at[0], at[1])
          addPair(at[2], 0)
          bytes.push(
            Math.round((normal[1] * 0.5 + 0.5) * 255),
            Math.round((Math.atan2(normal[0], normal[2]) / TAU + 0.5) * 255),
          )
        }

        break
      }

      case 'sticker':
        addHead('sticker', countColor(step.crayon))
        bytes.push(SAVED_STICKERS.indexOf(step.sticker) + 1)
        addPair(...step.at)
        bytes.push(
          Math.max(1, Math.round(clamp(step.size / 2, 0, 1) * 255)),
          Math.round((step.turn / TAU) * 256) & 255,
        )
    }
  }

  const isOwn = steps.some((step) => 'crayon' in step && step.crayon === 'main')

  return (isOwn ? OWN : SHARED) + toText(bytes)
}

/** Read one drawing, or throw when the bytes end too early. */
function readDoodle(bytes: Uint8Array): Doodle | null {
  let position = 0

  function next() {
    if (position >= bytes.length) {
      throw new RangeError('The drawing is cut off')
    }

    return bytes[position++]!
  }

  function nextPair(): Place {
    const both = (next() << 16) | (next() << 8) | next()

    return [fromStep(both >> 12), fromStep(both & 4095)]
  }

  function nextPoints(count: number) {
    return Array.from({ length: count }, nextPair)
  }

  const seed = next() || 1
  const steps: Step[] = []

  for (let left = next(); left > 0; left--) {
    const head = next()
    const count = next()
    const kind = KINDS[head >> 5]
    const crayon = findCrayon(head & 31)

    if (!kind || !count) {
      return null
    }

    switch (kind) {
      case 'sticker': {
        const sticker = SAVED_STICKERS[count - 1]
        const at = nextPair()
        const size = (Math.max(1, next()) / 255) * 2
        const turn = next()

        if (!crayon && (head & 31) !== DEFAULT_COLOR) {
          return null
        }

        // Pieces from a newer version are left out.
        if (sticker) {
          steps.push({
            kind,
            sticker,
            at,
            size,
            turn: ((turn > 127 ? turn - 256 : turn) / 256) * TAU,
            ...(crayon && { crayon }),
          })
        }

        break
      }

      case 'mark': {
        const radius = Math.max(0.02, (next() / 255) * 0.5)
        const depth = (next() / 255) * 0.25
        const path = Array.from({ length: count }, () => {
          const [x, y] = nextPair()
          const [z] = nextPair()
          const ny = (next() / 255) * 2 - 1
          const angle = (next() / 255 - 0.5) * TAU
          const level = Math.sqrt(Math.max(0, 1 - ny * ny))

          return {
            at: [x, y, z] as Point,
            normal: [Math.sin(angle) * level, ny, Math.cos(angle) * level] as Point,
          }
        })
        steps.push({
          kind,
          mark: {
            radius,
            depth,
            path,
          },
        })
        break
      }

      case 'limb':
        steps.push({
          kind,
          points: nextPoints(count),
        })
        break

      default: {
        if (!crayon) {
          return null
        }

        const width = kind === 'wide' ? Math.max(1, next()) / 10 : 1
        steps.push({
          kind: 'stroke',
          points: nextPoints(count),
          crayon,
          width,
        })
      }
    }
  }

  const [first] = steps

  return first?.kind === 'stroke' && first.points.length > 1
    ? {
        seed,
        steps: steps.slice(0, MOST_STEPS),
      }
    : null
}

/**
 * Read a drawing from its text. A link to a drawing on the page of claymation works as well, and gives
 * the first creature on it. Returns null for anything else.
 */
function decodeDoodle(text: unknown): Doodle | null {
  if (typeof text !== 'string') {
    return null
  }

  const [saved] = text.slice(text.lastIndexOf('#') + 1).split('.')

  if (!saved || !/^[2b][\w-]{8,24000}$/.test(saved)) {
    return null
  }

  try {
    return readDoodle(toBytes(saved.slice(1)))
  } catch {
    return null
  }
}

export { MOST_STEPS, decodeDoodle, encodeDoodle }
export type { Doodle, LimbStep, Mark, MarkStep, Step, StickerStep, StrokeStep }
