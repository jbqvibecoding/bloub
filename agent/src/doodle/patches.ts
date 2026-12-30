import { CELL, RELIEF_SIZE, SEAM_REACH, toCell, traceLoops } from './relief.js'
import type { Loop, Relief, Spot } from './relief.js'

/** One line around the clay, or around a hole in it. */
interface Ring {
  points: readonly Spot[]
  /** Room for tufts at each point, from 0 to 1. */
  room: readonly number[]
  /** Length of the line, in body units. */
  length: number
}

/** Everything that lies on the dye before it. It reaches beyond the outline, where tufts may be. */
interface Patch {
  dye: number
  loops: readonly (readonly Spot[])[]
}

/** The lines that a flat picture of a drawing needs, relative to the center of the body. */
interface Patches {
  rings: readonly Ring[]
  /** Number of the dye that covers the most. The others lie on it. */
  ground: number
  patches: readonly Patch[]
}

/** Distance between the points of a line, in body units. */
const STRIDE = 0.06

/** The same for borders between dyes, which have finer details. */
const FINE = 0.028

/** How far a dye reaches beyond the outline, in body units. */
const BEYOND = 0.32

const known = new WeakMap<Relief, Patches>()

/** Points at equal distances along a loop. */
function resample({ points, laps }: Loop, stride = STRIDE): Spot[] {
  const start = laps[0]!
  const total = laps[points.length]! - start
  const count = Math.max(6, Math.round(total / stride))
  let i = 0

  return Array.from({ length: count }, (_, n) => {
    const way = start + (n / count) * total

    while (laps[i + 1]! < way) {
      i++
    }

    const from = points[i]!
    const to = points[(i + 1) % points.length]!
    const share = (way - laps[i]!) / (laps[i + 1]! - laps[i]! || 1)

    return {
      x: from.x + (to.x - from.x) * share,
      y: from.y + (to.y - from.y) * share,
    }
  })
}

function trace({ form, lap, loops, tints, pieces, dyes }: Relief): Patches {
  const areas = dyes.map(() => 0)

  for (const [at, tint] of tints.entries()) {
    areas[tint]! += pieces[at] ? 1 : 0
  }

  // Large dyes come first, and each of the others covers a part of what was there before.
  const [ground = 0, ...others] = dyes
    .map((_, dye) => dye)
    .filter((dye) => areas[dye]! > 0)
    .sort((a, b) => areas[b]! - areas[a]!)

  return {
    rings: loops.map((loop) => {
      const points = resample(loop)

      return {
        points,
        room: points.map(({ x, y }) => {
          const at = Math.round(toCell(y)) * RELIEF_SIZE + Math.round(toCell(x))

          return lap[at * 4 + 2]!
        }),
        length: loop.laps[loop.points.length]! - loop.laps[0]!,
      }
    }),
    ground,
    patches: others.map((dye, i) => {
      const covered = new Set(others.slice(i))
      const levels = Float32Array.from(tints, (tint, at) => {
        const seam = (lap[at * 4 + 3]! - tint) * 2 * SEAM_REACH * CELL
        const level = covered.has(tint) ? seam : -seam

        return Math.min(level, BEYOND - form[at * 4]!)
      })

      return {
        dye,
        loops: traceLoops(levels).map((loop) => resample(loop, FINE)),
      }
    }),
  }
}

/** Find the lines of a drawing. The same relief always gives the same ones. */
function tracePatches(relief: Relief): Patches {
  const found = known.get(relief) ?? trace(relief)
  known.set(relief, found)

  return found
}

export { resample, tracePatches }
export type { Patch, Patches, Ring }
