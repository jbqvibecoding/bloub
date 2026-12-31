import { PROFILE_SAMPLES, SHAPE_BY_ID, TAU, lerp, radiusAtAngle } from '@meowsora/bloub-core/internal'
import type { Mapping, Relief } from './doodle/relief.js'

/** Outline of the body. */
type AgentShape =
  /** A ball that is a little wider than tall and rests on a flat base. */
  | 'round'
  | 'circle'
  | 'squircle'
  | 'hexagon'
  /** A hexagon with very soft corners. */
  | 'cushion'
  | 'triangle'
  /** A pill that lies on its side. */
  | 'capsule'
  | 'cloud'
  | 'droplet'
  /** A dome with a wavy hem. */
  | 'ghost'
  /** A wide bell with a scalloped edge. */
  | 'jellyfish'
  /** A round head on four feet. */
  | 'octopus'

/** Place in body units. */
interface Point {
  x: number
  y: number
}

/** How one eye of a drawing differs from that of the usual face. */
interface EyeChange {
  /** Shift in body units. */
  x: number
  y: number
  /** Size compared with the eyes of the face. */
  size: number
  /** Clockwise turn in radians. */
  turn: number
}

/** Where the eyes sit and how far they travel. The usual face fills a ball with a radius of 1. */
interface Face {
  /** Height of the point that the eyes turn around, in body units. */
  y: number
  /** Reach of the gaze to each side. */
  width: number
  /** Reach of the gaze up and down. */
  height: number
  /** Scale of the eyes. */
  eyes: number
  /** What a drawing changes about its face. */
  drawn?: {
    /** Middle between the eyes. */
    x: number
    /** How far the clay under the eyes slides as the body turns, compared with the closest point. */
    rise: number
    left: EyeChange
    right: EyeChange
    /** Whether only one eye shows, because the head is seen from the side. */
    isSingle: boolean
  }
}

/** What a drawing in clay has instead of a round outline. */
interface Clay {
  relief: Relief
  /** The place of the drawing that is the center of the body, and body units per unit of the paper. */
  mapping: Mapping
  /** Place of the top of the head from side to side. */
  crown: number
  /** How far the highest point near the head rises above that. */
  ridge: number
  /** Whether something there would hide the antenna, such as ears. It stands in front of them then. */
  isCrowded: boolean
  /** Middle of the contact shadow from side to side. */
  foot: number
  /** Width and height of the drawn eyes together, compared with those of the usual face. */
  gauge: readonly [number, number]
  /** Numbers of the dye of the head, and of the one right under the eyes. */
  head: number
  under: number
  /** Largest circle that fits on the body: its middle, relative to the center, and its radius. */
  disc: {
    x: number
    y: number
    radius: number
  }
}

/** Everything that depends on the outline alone. Lengths are in body units with y pointing down. */
interface Form {
  /** Distances from the center to the outline, clockwise from the positive x-axis at equal angles. */
  radii: readonly number[]
  /** Height of the center. It lies in the middle, so its x is 0. */
  y: number
  /** Height of the top of the head, where the antenna grows. */
  top: number
  /** Points of the outline for flat drawings, relative to the center. */
  contour: readonly Point[]
  /** Length of the outline compared with that of the default body. */
  girth: number
  face: Face
  /** Half of the width of the contact shadow. */
  base: number
  /** Share of the usual fiber length. Small features need a shorter coat. */
  trim: number
  /**
   * Whether fibers spread evenly by area and corners fade out toward the middle. The default body
   * does neither, which keeps its look.
   */
  refined: boolean
  /** Set for drawings. The outline above is only the farthest one around it then. */
  clay?: Clay
}

interface FormOptions extends Pick<Form, 'radii' | 'face' | 'base'> {
  /** Half of the width. */
  width: number
  height: number
  trim?: number
}

type SourceId = Exclude<AgentShape, 'round' | 'cushion'>

/** Lowest point of every outline. The fibers below it reach the floor. */
const BASE = 0.87

/** Directions in a finished outline. */
const SAMPLES = 256

/** Points of an outline in a flat drawing. */
const CONTOUR = 96

/** Steps along the curve between two source points. */
const STEPS = 12

/** Slightly wider than tall and flatter at the base. */
const ROUND: readonly number[] = Array.from({ length: PROFILE_SAMPLES }, (_, i) => {
  const angle = (i / PROFILE_SAMPLES) * TAU
  const x = Math.abs(Math.cos(angle)) / 0.97
  const y = Math.abs(Math.sin(angle))
  const lower = Math.sin(angle) > 0
  const power = lower ? 2.6 : 2.12

  return (x ** power + (y / (lower ? 0.87 : 0.93)) ** power) ** (-1 / power)
})

/** Outline of a flat avatar. */
function source(id: SourceId) {
  return SHAPE_BY_ID.get(id)!.radii
}

/** Follow the Catmull-Rom curve from `b` to `c`. */
function between(a: number, b: number, c: number, d: number, t: number) {
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
}

/** Place the points of an outline around its center. */
function place(radii: readonly number[], sx = 1, sy = 1): Point[] {
  return radii.map((radius, i) => {
    const angle = (i / radii.length) * TAU

    return {
      x: Math.cos(angle) * radius * sx,
      y: Math.sin(angle) * radius * sy,
    }
  })
}

/**
 * Stretch an outline around its center and sample it more finely. Flat avatars draw the same curve
 * through the points, so narrow features stay round.
 */
function refine(radii: readonly number[], sx: number, sy: number) {
  const points = place(radii, sx, sy)
  const count = points.length
  const curve = points.flatMap((b, i) => {
    const a = points[(i + count - 1) % count]!
    const c = points[(i + 1) % count]!
    const d = points[(i + 2) % count]!

    return Array.from({ length: STEPS }, (_, step) => {
      const x = between(a.x, b.x, c.x, d.x, step / STEPS)
      const y = between(a.y, b.y, c.y, d.y, step / STEPS)

      return {
        angle: (Math.atan2(y, x) + TAU) % TAU,
        radius: Math.hypot(x, y),
      }
    })
  })
  curve.sort((a, b) => a.angle - b.angle)
  let next = 0

  return Array.from({ length: SAMPLES }, (_, i) => {
    const angle = (i / SAMPLES) * TAU

    while (next < curve.length && curve[next]!.angle <= angle) {
      next++
    }

    const from = curve[(next + curve.length - 1) % curve.length]!
    const to = curve[next % curve.length]!
    const span = (to.angle - from.angle + TAU) % TAU
    const share = span > 0 ? ((angle - from.angle + TAU) % TAU) / span : 0

    return lerp(from.radius, to.radius, share)
  })
}

function sum(values: readonly number[]) {
  return values.reduce((total, value) => total + value, 0)
}

/** Distance between neighboring points of a closed line, in the same order. */
function measure(points: readonly Point[]) {
  return points.map((from, i) => {
    const to = points[(i + 1) % points.length]!

    return Math.hypot(to.x - from.x, to.y - from.y)
  })
}

/** Angles that cut an outline into pieces of equal length, so narrow features get their share. */
function spaceEvenly(radii: readonly number[], count: number): number[] {
  const steps = radii.length * 4
  const lengths = measure(
    place(Array.from({ length: steps }, (_, i) => radiusAtAngle(radii, (i / steps) * TAU))),
  )
  const total = sum(lengths)
  let step = 0
  let passed = 0

  return Array.from({ length: count }, (_, i) => {
    const target = (i / count) * total

    while (step < steps - 1 && passed + lengths[step]! < target) {
      passed += lengths[step]!
      step++
    }

    return ((step + (target - passed) / lengths[step]!) / steps) * TAU
  })
}

/** Length of the outline of the default body. */
const GIRTH = sum(measure(place(ROUND)))

/** Give an outline its size and stand it on the floor. */
function createForm({ radii, width, height, face, base, trim = 1 }: FormOptions): Form {
  const points = place(radii)
  const xs = points.map(({ x }) => Math.abs(x))
  const ys = points.map(({ y }) => y)
  const sy = height / (Math.max(...ys) - Math.min(...ys))
  const refined = refine(radii, width / Math.max(...xs), sy)
  const contour = spaceEvenly(refined, CONTOUR).map((angle) => {
    const radius = radiusAtAngle(refined, angle)

    return {
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
    }
  })
  const y = BASE - Math.max(...ys) * sy

  return {
    radii: refined,
    y,
    top: y - radiusAtAngle(refined, -TAU / 4),
    contour,
    girth: sum(measure(contour)) / GIRTH,
    face,
    base,
    trim,
    refined: true,
  }
}

const FORMS: Record<AgentShape, Form> = {
  round: {
    radii: ROUND,
    y: 0,
    top: -radiusAtAngle(ROUND, -TAU / 4),
    contour: place(ROUND),
    girth: 1,
    face: {
      y: 0,
      width: 1,
      height: 1,
      eyes: 1,
    },
    base: 1.12,
    trim: 1,
    refined: false,
  },
  circle: createForm({
    radii: source('circle'),
    width: 0.91,
    height: 1.8,
    face: {
      y: -0.02,
      width: 0.95,
      height: 0.95,
      eyes: 1,
    },
    base: 0.98,
  }),
  squircle: createForm({
    radii: source('squircle'),
    width: 0.94,
    height: 1.79,
    face: {
      y: -0.04,
      width: 1,
      height: 1,
      eyes: 1,
    },
    base: 1.1,
  }),
  hexagon: createForm({
    radii: source('hexagon'),
    width: 1.02,
    height: 1.78,
    face: {
      y: -0.03,
      width: 0.98,
      height: 0.94,
      eyes: 1,
    },
    base: 1.02,
  }),
  cushion: createForm({
    radii: source('hexagon').map((radius) => lerp(radius, 0.97, 0.55)),
    width: 0.98,
    height: 1.8,
    face: {
      y: -0.03,
      width: 0.98,
      height: 0.96,
      eyes: 1,
    },
    base: 1.04,
  }),
  triangle: createForm({
    radii: source('triangle'),
    width: 1.06,
    height: 1.8,
    face: {
      y: 0.16,
      width: 0.76,
      height: 0.66,
      eyes: 0.92,
    },
    base: 1.16,
  }),
  capsule: createForm({
    radii: source('capsule'),
    width: 1.1,
    height: 1.42,
    face: {
      y: 0.1,
      width: 1,
      height: 0.62,
      eyes: 0.94,
    },
    base: 1.12,
  }),
  cloud: createForm({
    radii: source('cloud'),
    width: 1.08,
    height: 1.66,
    face: {
      y: 0.06,
      width: 0.92,
      height: 0.74,
      eyes: 0.95,
    },
    base: 1.12,
    trim: 0.8,
  }),
  droplet: createForm({
    radii: source('droplet'),
    width: 0.86,
    height: 1.8,
    face: {
      y: 0.17,
      width: 0.74,
      height: 0.64,
      eyes: 0.9,
    },
    base: 0.92,
    trim: 0.92,
  }),
  ghost: createForm({
    radii: source('ghost'),
    width: 0.86,
    height: 1.8,
    face: {
      y: -0.2,
      width: 0.86,
      height: 0.76,
      eyes: 0.95,
    },
    base: 0.98,
    trim: 0.72,
  }),
  jellyfish: createForm({
    radii: source('jellyfish'),
    width: 1.06,
    height: 1.46,
    face: {
      y: 0.02,
      width: 0.9,
      height: 0.56,
      eyes: 0.92,
    },
    base: 1.1,
    trim: 0.62,
  }),
  octopus: createForm({
    radii: source('octopus'),
    width: 1.06,
    height: 1.8,
    face: {
      y: -0.2,
      width: 0.84,
      height: 0.7,
      eyes: 0.95,
    },
    base: 1.14,
    trim: 0.66,
  }),
}

/** Every shape in display order. The first one is the default. */
const SHAPE_IDS = Object.keys(FORMS) as readonly AgentShape[]

function isAgentShape(value: unknown): value is AgentShape {
  return typeof value === 'string' && Object.hasOwn(FORMS, value)
}

export { BASE, FORMS, GIRTH, SAMPLES, SHAPE_IDS, isAgentShape, spaceEvenly }
export type { AgentShape, Clay, EyeChange, Face, Form, Point }
