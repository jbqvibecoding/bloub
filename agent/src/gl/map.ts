import { TAU, clamp, radiusAtAngle } from '@meowsora/bloub-core/internal'
import { surfaceAt } from '../body.js'
import { RELIEF_SIZE } from '../doodle/relief.js'
import type { Figure } from '../figure.js'

/** Texture that tells a style shader where the body is, sampled around its center. */
interface BodyMap {
  /** Distance to the outline, height, and the normal in x and y, for each cell. */
  form: Float32Array
  /**
   * Cosine and sine of the position along the outline, the room for tufts there, and the dye of a
   * drawing, for each cell.
   */
  lap: Float32Array
  /** Cells along each side. */
  size: number
}

/** Cells along each side of the map. */
const MAP_SIZE = 128

/** Distance from the center to each side of the map, in body units. */
const MAP_REACH = 1.7

/**
 * Measure a body once, so that shaders can look up its outline and its relief at any size.
 * Distances are negative inside.
 */
function createBodyMap(figure: Figure): BodyMap {
  const { clay, radii } = figure

  if (clay) {
    return {
      form: clay.relief.form,
      lap: clay.relief.lap,
      size: RELIEF_SIZE,
    }
  }

  const count = radii.length
  const xs = radii.map((radius, i) => Math.cos((i / count) * TAU) * radius)
  const ys = radii.map((radius, i) => Math.sin((i / count) * TAU) * radius)
  const laps = [0]

  for (let i = 0; i < count; i++) {
    const next = (i + 1) % count
    laps.push(laps[i]! + Math.hypot(xs[next]! - xs[i]!, ys[next]! - ys[i]!))
  }

  const open = laps.slice(0, count).map((lap) => measureRoom(xs, ys, laps, lap))
  const form = new Float32Array(MAP_SIZE * MAP_SIZE * 4)
  const lap = new Float32Array(MAP_SIZE * MAP_SIZE * 4)

  for (let row = 0; row < MAP_SIZE; row++) {
    const y = ((row + 0.5) / MAP_SIZE) * 2 * MAP_REACH - MAP_REACH

    for (let column = 0; column < MAP_SIZE; column++) {
      const x = ((column + 0.5) / MAP_SIZE) * 2 * MAP_REACH - MAP_REACH
      let near = 0
      let best = Infinity

      for (let i = 0; i < count; i++) {
        const size = (xs[i]! - x) ** 2 + (ys[i]! - y) ** 2

        if (size < best) {
          best = size
          near = i
        }
      }

      // The closest point lies on one of the two edges beside the closest corner.
      let share = 0
      best = Infinity

      for (const i of [(near + count - 1) % count, near]) {
        const next = (i + 1) % count
        const dx = xs[next]! - xs[i]!
        const dy = ys[next]! - ys[i]!
        const t = Math.min(1, Math.max(0, ((x - xs[i]!) * dx + (y - ys[i]!) * dy) / (dx * dx + dy * dy)))
        const size = Math.hypot(xs[i]! + dx * t - x, ys[i]! + dy * t - y)

        if (size < best) {
          best = size
          share = (laps[i]! + (laps[i + 1]! - laps[i]!) * t) / laps[count]!
        }
      }

      const angle = Math.atan2(y, x)
      const rho = Math.hypot(x, y) / radiusAtAngle(radii, angle)
      const at = surfaceAt(figure, angle, Math.sqrt(Math.max(0, 1 - rho * rho)))
      const cell = row * MAP_SIZE + column
      form.set([rho < 1 ? -best : best, at.z, at.nx, at.ny], cell * 4)
      lap.set([Math.cos(share * TAU), Math.sin(share * TAU), open[near]!, 0], cell * 4)
    }
  }

  // Halfway between two parts of the outline, tufts of both would mix.
  for (let cell = 0; cell < MAP_SIZE * MAP_SIZE; cell++) {
    const [cos, sin] = lap.subarray(cell * 4)

    for (const beside of [cell + 1, cell + MAP_SIZE]) {
      const [c, s] = lap.subarray(beside * 4)

      if (c !== undefined && Math.hypot(c - cos!, s! - sin!) * (laps[count]! / TAU) > 0.12) {
        lap[cell * 4 + 2] = 0
        lap[beside * 4 + 2] = 0
      }
    }
  }

  return {
    form,
    lap,
    size: MAP_SIZE,
  }
}

/** Room for tufts at a place of the outline: 1 on a bulge and 0 in a narrow corner. */
function measureRoom(xs: number[], ys: number[], laps: number[], lap: number): number {
  const count = xs.length
  const total = laps[count]!
  const at = (place: number) => {
    const wrapped = ((place % total) + total) % total
    const next = laps.findIndex((end) => end > wrapped)
    const i = next - 1
    const t = (wrapped - laps[i]!) / (laps[next]! - laps[i]!)

    return [xs[i]! + (xs[next % count]! - xs[i]!) * t, ys[i]! + (ys[next % count]! - ys[i]!) * t] as const
  }
  const [x, y] = at(lap)
  const [bx, by] = at(lap - 0.13)
  const [ax, ay] = at(lap + 0.13)

  // How far the place lies behind the line between its neighbors.
  const dent = ((ax - bx) * (y - by) - (ay - by) * (x - bx)) / Math.hypot(ax - bx, ay - by)

  return 1 - clamp((dent - 0.008) / 0.04)
}

/** Reach of a body in the twelve directions in which a hasty cutout has its straight edges. */
function measureHull({ radii }: Figure): Float32Array {
  return Float32Array.from({ length: 12 }, (_, i) => {
    const angle = ((i + 0.5 * hash(i, 4)) / 12) * TAU

    return Math.max(...radii.map((radius, at) => Math.cos((at / radii.length) * TAU - angle) * radius))
  })
}

/** The same noise as in the shaders. */
function hash(x: number, y: number) {
  const fract = (value: number) => value - Math.floor(value)
  const a = fract(x * 0.1031)
  const b = fract(y * 0.1031)
  const c = a
  const dot = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33)

  return fract((a + dot + b + dot) * (c + dot))
}

export { MAP_REACH, createBodyMap, measureHull }
export type { BodyMap }
