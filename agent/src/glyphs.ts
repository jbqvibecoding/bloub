import { clamp, lerp } from '@meowsora/bloub-core/internal'
import { WIRE_POINTS } from './pose.js'
import type { AgentState } from './states.js'
import type { WirePose } from './pose.js'

/**
 * Shape of the antenna in one state. Positions are offsets from the crown of the head in body units,
 * with y pointing down.
 */
interface Glyph {
  /** Whether the wire grows out of the head instead of floating above it. */
  attached: boolean
  x: number
  y: number
  length: number
  radius: number
  /** Direction of the wire in degrees at each point. Zero points right and -90 points up. */
  angles: Float32Array
  /** Where the pom-pom sits, or `null` to keep it on the tip of the wire. */
  pom: readonly [number, number] | null
  pomRadius: number
}

/** Center and radius of the ring drawn while working. */
const RING = { x: 0, y: -0.49, radius: 0.19, arc: 250 } as const

function profile(angle: (u: number) => number) {
  return Float32Array.from({ length: WIRE_POINTS }, (_, i) => angle(i / (WIRE_POINTS - 1)))
}

function ramp(u: number, from: number, to: number) {
  const t = clamp((u - from) / (to - from))

  return t * t * (3 - 2 * t)
}

const GLYPHS: Record<AgentState, Glyph> = {
  idle: {
    attached: true,
    x: 0,
    y: 0.04,
    length: 0.68,
    radius: 0.05,
    angles: profile((u) => -103 + 112 * u ** 1.7),
    pom: null,
    pomRadius: 0.108,
  },
  listening: {
    attached: true,
    x: 0,
    y: 0.04,
    length: 0.48,
    radius: 0.052,
    angles: profile(() => -90),
    pom: null,
    pomRadius: 0.125,
  },
  thinking: {
    attached: true,
    x: 0,
    y: 0.06,
    length: 0.02,
    radius: 0.05,
    angles: profile(() => -90),
    pom: [0, -0.46],
    pomRadius: 0.1,
  },
  working: {
    attached: false,
    x: RING.x,
    y: RING.y - RING.radius,
    length: (RING.arc * Math.PI * RING.radius) / 180,
    radius: 0.05,
    angles: profile((u) => RING.arc * u),
    pom: null,
    pomRadius: 0.088,
  },
  speaking: {
    attached: true,
    x: 0,
    y: 0.04,
    length: 0.56,
    radius: 0.05,
    angles: profile((u) => -92 + 14 * u),
    pom: null,
    pomRadius: 0.105,
  },
  asking: {
    attached: false,
    x: 0,
    y: -0.335,
    length: 0.7,
    radius: 0.055,
    angles: profile((u) => lerp(lerp(-90, -30, ramp(u, 0.06, 0.25)), -248, ramp(u, 0.23, 1.08))),
    pom: [0, -0.175],
    pomRadius: 0.07,
  },
  notify: {
    attached: true,
    x: 0,
    y: 0.04,
    length: 0.37,
    radius: 0.05,
    angles: profile(() => -90),
    pom: null,
    pomRadius: 0.16,
  },
  success: {
    attached: false,
    x: -0.21,
    y: -0.42,
    length: 0.66,
    radius: 0.06,
    angles: profile((u) => lerp(47, -53, ramp(u, 0.27, 0.36))),
    pom: null,
    pomRadius: 0,
  },
  failed: {
    attached: false,
    x: 0,
    y: -0.37,
    length: 0.33,
    radius: 0.066,
    angles: profile(() => -90),
    pom: [0, -0.19],
    pomRadius: 0.076,
  },
  asleep: {
    attached: true,
    x: 0,
    y: 0.04,
    length: 0.56,
    radius: 0.047,
    angles: profile((u) => -74 + 128 * u ** 1.1),
    pom: null,
    pomRadius: 0.1,
  },
}

/** Walk along a wire and store its points and directions. Angles are in radians. */
function traceWire(wire: WirePose, x: number, y: number, length: number, angle: (i: number) => number) {
  const { points } = wire
  const segment = length / (WIRE_POINTS - 1)
  let from = angle(0)
  let px = x
  let py = y
  wire.length = length

  for (let i = 0; i < WIRE_POINTS; i++) {
    const at = i * 4
    points[at] = px
    points[at + 1] = py
    points[at + 2] = Math.cos(from)
    points[at + 3] = Math.sin(from)

    if (i < WIRE_POINTS - 1) {
      const to = angle(i + 1)
      const middle = (from + to) / 2
      px += Math.cos(middle) * segment
      py += Math.sin(middle) * segment
      from = to
    }
  }
}

/** Collapse a wire into a pom-pom. */
function placeBall(wire: WirePose, x: number, y: number) {
  const { points } = wire
  wire.length = 0

  for (let at = 0; at < points.length; at += 4) {
    points[at] = x
    points[at + 1] = y
    points[at + 2] = 1
    points[at + 3] = 0
  }
}

export { GLYPHS, RING, placeBall, traceWire }
export type { Glyph }
