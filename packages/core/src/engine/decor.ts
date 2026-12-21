import { TAU, clamp, createRng, r2 } from './math.js'

/** A particle in body units for a `Pose` or SVG units for a `BotFrame`. */
interface DotRender {
  /** Horizontal center coordinate. */
  x: number
  /** Vertical center coordinate. */
  y: number
  /** Particle radius. */
  r: number
  /** Particle opacity from 0 to 1. */
  opacity: number
  /** Explicit fill color, overriding the depth-based color. */
  color?: string
  /** Mix from paper at 0 to ink at 1. Omitting this uses ink. */
  depth?: number
  /** Optional SVG path in body units to draw in place of a circle. */
  d?: string
  /** Rotation of the custom path in degrees. */
  rot?: number
}

/** Parameters for a single orbit at a given animation time. */
interface ArcSpec {
  /** Identifier for the orbit and its gradient. */
  id: string
  /** Shape, speed and colors of the orbit. */
  seed: ArcSeed
  /** Elapsed time in seconds for this orbit. */
  t: number
  /** Orbit opacity from 0 to 1. */
  opacity: number
}

/** Projected SVG paths and gradient for one orbit. */
interface ArcRender {
  /** Key shared by the two paths and their gradient. */
  id: string
  /** SVG path data for the segment in front of the body. */
  front: string
  /** SVG path data for the segment behind the body. */
  back: string
  /** Stroke width in SVG units. */
  width: number
  /** Stroke opacity from 0 to 1. */
  opacity: number
  /** Linear gradient endpoints in SVG units and evenly spaced color stops. */
  grad: {
    x1: number
    y1: number
    x2: number
    y2: number
    stops: string[]
  }
}

/** Geometry and color parameters for an orbit before projection. */
interface ArcSeed {
  /** Major radius in body units. */
  a: number
  /** Ratio of the projected minor radius to the major radius. */
  k: number
  /** Angle of the major axis in radians. */
  tilt: number
  /** Revolutions per second. */
  speed: number
  /** Starting angle in radians. */
  phase: number
  /** Fraction of a full turn covered by the stroke. */
  sweep: number
  /** Starting hue in degrees. */
  hue: number
  /** Hue change across the gradient in degrees. */
  hueSpan: number
  /** Stroke width in body units. */
  width: number
  /** Horizontal center in body units. */
  cx: number
  /** Vertical center in body units. */
  cy: number
}

function wheel(hue: number, s = 0.55, l = 0.62): string {
  const h = ((hue % 360) + 360) % 360
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2

  const [r, g, b] =
    h < 60
      ? [c, x, 0]
      : h < 120
        ? [x, c, 0]
        : h < 180
          ? [0, c, x]
          : h < 240
            ? [0, x, c]
            : h < 300
              ? [x, 0, c]
              : [c, 0, x]

  function hex(v: number) {
    return Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, '0')
  }

  return `#${hex(r)}${hex(g)}${hex(b)}`
}

// Split each orbit by depth so the SVG can draw sections behind and in front of the body.
function arcRender(seed: ArcSeed, t: number, scale: number, id: string, opacity = 1): ArcRender {
  const rx = seed.a * scale
  const ry = rx * seed.k
  const cx = seed.cx * scale
  const cy = seed.cy * scale
  const cu = Math.cos(seed.tilt)
  const su = Math.sin(seed.tilt)
  const arc = `A${r2(rx)} ${r2(ry)} ${r2((seed.tilt * 180) / Math.PI)} 0 1 `

  function point(angle: number) {
    const x = rx * Math.cos(angle)
    const y = ry * Math.sin(angle)

    return `${r2(cx + x * cu - y * su)} ${r2(cy + x * su + y * cu)}`
  }

  let from = (seed.phase + t * seed.speed * TAU) % TAU
  const end = from + seed.sweep * TAU
  let start = point(from)
  let front = ''
  let back = ''

  // Depth changes sign every half turn. Split long arcs to avoid SVG center drift
  // when rounding leaves their endpoints almost diametrically opposite.
  for (let half = Math.floor(from / Math.PI); from < end; half++) {
    const to = Math.min(end, (half + 1) * Math.PI)
    const finish = point(to)

    if (start !== finish) {
      const mid = to - from > Math.PI / 2 ? arc + point((from + to) / 2) : ''
      const path = `M${start}${mid}${arc}${finish}`

      if (seed.k < 1 && half % 2 !== 0) {
        back += path
      } else {
        front += path
      }
    }

    from = to
    start = finish
  }

  const gx = cu * rx
  const gy = su * rx

  return {
    id,
    front,
    back,
    width: seed.width * scale,
    opacity,
    grad: {
      x1: r2(cx - gx),
      y1: r2(cy - gy),
      x2: r2(cx + gx),
      y2: r2(cy + gy),
      stops: [wheel(seed.hue), wheel(seed.hue + seed.hueSpan * 0.5), wheel(seed.hue + seed.hueSpan)],
    },
  }
}

// Fixed seeds keep the same geometry across renders and server hydration.
const RING_RNG = createRng(0xa11ce)

const RINGS: ArcSeed[] = Array.from({ length: 6 }, (_, i) => ({
  a: 1.3 + RING_RNG() * 0.1,
  k: 0.05 + RING_RNG() * 0.4,
  tilt: (i / 6) * Math.PI + RING_RNG() * 0.5,
  speed: 3 + RING_RNG() * 0.7,
  phase: RING_RNG() * TAU,
  sweep: 0.6 + RING_RNG() * 0.25,
  hue: (i * 360) / 6 + RING_RNG() * 30,
  hueSpan: 60 + RING_RNG() * 60,
  width: 0.05 + RING_RNG() * 0.012,
  cx: 0,
  cy: 0.1,
}))

const SWOOSH: ArcSeed[] = Array.from({ length: 4 }, (_, i) => ({
  a: 0.78 + i * 0.2,
  k: 0.05 + i * 0.02,
  tilt: -0.62 + i * 0.05,
  speed: 0.3,
  phase: 0.06 * i,
  sweep: 0.4,
  hue: 95 + i * 62,
  hueSpan: 100,
  width: 0.05,
  cx: 0,
  cy: -0.12,
}))

const DOT_X = [-0.557, -0.013, 0.532] as const
const DOT_R = 0.165
const DOT_PEAK = 1.25

const P_RNG = createRng(0xbeef)

const PARTICLES = Array.from({ length: 5 }, (_, i) => ({
  birth: i * 0.2,
  angle: P_RNG() * TAU,
  rho: 0.58 + P_RNG() * 0.18,
}))

function particles(t: number): DotRender[] {
  const out: DotRender[] = []

  for (const p of PARTICLES) {
    const u = t - p.birth

    if (u < 0 || u > 0.62) {
      continue
    }

    const rho = p.rho * 0.75 ** (u * 10)
    const a = p.angle + (u * 100 * Math.PI) / 180

    out.push({
      x: Math.cos(a) * rho,
      y: Math.sin(a) * rho,
      r: 0.04 + 0.028 * clamp(u / 0.55),
      depth: clamp(1 - rho / 0.8),
      opacity: clamp(u / 0.06) * clamp((0.62 - u) / 0.08),
    })
  }

  return out
}

const COMET_RNG = createRng(0xc0e7)

const COMET_RIBBONS: ArcSeed[] = Array.from({ length: 4 }, (_, i) => {
  const d = i - 1.5

  return {
    a: 0.85 * (1 + d * 0.03),
    k: (0.15 / 0.85) * (1 + d * 0.16),
    tilt: (34 * Math.PI) / 180 + d * 0.035,
    speed: 210 / 360,
    phase: -i * 0.045 + COMET_RNG() * 0.012,
    sweep: 0.34,
    hue: i * 85 + COMET_RNG() * 20,
    hueSpan: 80,
    width: 0.095,
    cx: 0,
    cy: 0,
  }
})

const COMET_DOT = 0.129

const NOTIF_BLUE = '#2496e8'

const NOTIF_ANGLE = -42
const NOTIF_DIST = 1.003

const NOTIF_R = 0.15
const NOTIF_POP = 1.14
const NOTIF_TIME = 0.45

// The badge and the plush pop share the same measured bounce.
function popCurve(t: number) {
  const p = clamp(t / NOTIF_TIME)

  return p < 1 ? 1 + (NOTIF_POP - 1) * Math.sin(p * Math.PI) * (1 - p * 0.35) : 1
}

const NOTIF_MARGIN = 0.054

export {
  arcRender,
  RINGS,
  SWOOSH,
  DOT_X,
  DOT_R,
  DOT_PEAK,
  particles,
  COMET_RIBBONS,
  COMET_DOT,
  NOTIF_BLUE,
  NOTIF_ANGLE,
  NOTIF_DIST,
  NOTIF_R,
  NOTIF_TIME,
  popCurve,
  NOTIF_MARGIN,
}
export type { DotRender, ArcSpec, ArcRender, ArcSeed }
