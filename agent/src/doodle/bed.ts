import { CELL, RELIEF_SIZE, toCell, toPlace } from './relief.js'
import type { SurfacePoint } from '../body.js'
import type { Relief } from './relief.js'

/** Place on a drawing for the root of a fiber. */
interface Plant extends SurfacePoint {
  /** Number of the piece, which grows with its nearness to the viewer. */
  piece: number
  /** The piece that it grows on. For fibers behind the outline, it is the one at the outline. */
  root: number
  dye: number
  /** Distance to the edge of the piece, and half of the width that it has there. */
  depth: number
  girth: number
}

/** Places for the roots of a coat, spread evenly over all clay. */
interface Bed {
  /** Fibers that it takes, compared with the default body. */
  share: number
  place(i: number, jitter?: number): Plant
  /**
   * Share of the way from a root to its tip that no closer piece covers. The fiber runs along
   * `a * s + b * s * s`.
   */
  reach(plant: Plant, a: readonly [number, number], b: readonly [number, number]): number
}

/** Sum of the weights of all cells of a round body, in body units. */
const ROUND = 4.56

/** Half of the width from which a piece carries fibers of full length. */
const FULL = 0.34

/** Least length of a fiber on a thin piece, compared with those on the body. */
const SHORT = 0.3

/** Places along a fiber that are checked for a closer piece. */
const CHECKS = 8

/** Steepest slope that gets more roots because it is steep. */
const STEEP = 0.25

const beds = new WeakMap<Relief, Bed>()

/** Follow a curve that visits every cell of the grid, so cells that follow each other are neighbors. */
function listCells(): Uint16Array {
  const cells = new Uint16Array(RELIEF_SIZE * RELIEF_SIZE)

  for (let i = 0; i < cells.length; i++) {
    let x = 0
    let y = 0
    let rest = i

    for (let size = 1; size < RELIEF_SIZE; size *= 2) {
      const right = 1 & (rest >> 1)
      const down = 1 & (rest ^ right)

      if (!down) {
        if (right) {
          x = size - 1 - x
          y = size - 1 - y
        }

        const swapped = x
        x = y
        y = swapped
      }

      x += size * right
      y += size * down
      rest >>= 2
    }

    cells[i] = y * RELIEF_SIZE + x
  }

  return cells
}

/** Find the last entry that is not above a value. */
function search(values: ArrayLike<number>, value: number): number {
  let low = 0
  let high = values.length - 1

  while (low < high) {
    const middle = (low + high + 1) >> 1

    if (values[middle]! <= value) {
      low = middle
    } else {
      high = middle - 1
    }
  }

  return low
}

/** Length of the fibers on a piece, compared with those on a round body. */
function growthOf(girth: number): number {
  return Math.min(1, Math.max(SHORT, girth / FULL))
}

/**
 * Prepare the places for the roots of a coat. The middle of the drawing lies at the height `middle`, and
 * `wrap` tells how far behind the outline fibers still grow.
 */
function createBed(relief: Relief, middle: number, wrap: number): Bed {
  const same = beds.get(relief)

  if (same) {
    return same
  }

  const { form, pieces, depths, girths, tints, loops, length, area } = relief
  const cells = listCells().filter((cell) => pieces[cell])
  const starts = new Float64Array(cells.length + 1)

  // Slopes have more surface than their part of the picture, and thin pieces have shorter fibers.
  for (const [i, cell] of cells.entries()) {
    const nx = form[cell * 4 + 2]!
    const ny = form[cell * 4 + 3]!
    const front = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny))
    starts[i + 1] = starts[i]! + 1 / Math.max(front, STEEP) / growthOf(girths[cell]!)
  }

  const total = starts[cells.length]!

  // Fibers behind the outline thicken its edge. A long outline needs more of them.
  const rim = Math.min(0.4, ((wrap / (1 + wrap)) * (length / area)) / 2.2)
  const starting = loops.map(({ laps }) => laps[0]!)

  function placeBehind(way: number, turn: number): Plant {
    const loop = loops[search(starting, way * length)]!
    const i = Math.min(search(loop.laps, way * length), loop.points.length - 1)
    const from = loop.points[i]!
    const to = loop.points[(i + 1) % loop.points.length]!
    const share = (way * length - loop.laps[i]!) / (loop.laps[i + 1]! - loop.laps[i]! || 1)
    const dx = to.x - from.x
    const dy = to.y - from.y
    const size = Math.hypot(dx, dy) || 1

    // The clay lies on the right-hand side.
    const nx = dy / size
    const ny = -dx / size
    const x = from.x + dx * share
    const y = from.y + dy * share
    const column = Math.round((x - nx * CELL - toPlace(0)) / CELL)
    const row = Math.round((y - ny * CELL - toPlace(0)) / CELL)
    const cell = row * RELIEF_SIZE + column
    const facing = -wrap * turn
    const rho = Math.sqrt(1 - facing * facing)

    return {
      x,
      y: y + middle,
      z: facing,
      nx: nx * rho,
      ny: ny * rho,
      nz: facing,
      rho,
      piece: 0,
      root: pieces[cell]!,
      dye: tints[cell]!,
      depth: 0,
      girth: girths[cell]!,
    }
  }

  const bed: Bed = {
    share: Math.min(2, Math.max(0.35, (total * CELL * CELL) / ROUND / (1 - rim))),
    place(i, jitter = 0) {
      const way = (0.5 + i * 0.5698402909980532 + jitter) % 1
      const kind = (0.5 + i * 0.7548776662466927 + jitter) % 1

      if (kind < rim) {
        return placeBehind(way, kind / rim)
      }

      const at = search(starts, way * total)
      const cell = cells[Math.min(at, cells.length - 1)]!
      const depth = depths[cell]!
      const girth = girths[cell]!
      const nx = form[cell * 4 + 2]!
      const ny = form[cell * 4 + 3]!

      // The cells must not show, so roots move about in them.
      const across = (way * total - starts[at]!) / (starts[at + 1]! - starts[at]! || 1) - 0.5
      const down = ((kind * 61) % 1) - 0.5

      return {
        x: toPlace(cell % RELIEF_SIZE) + across * CELL,
        y: toPlace(Math.floor(cell / RELIEF_SIZE)) + down * CELL + middle,
        z: form[cell * 4 + 1]!,
        nx,
        ny,
        nz: Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)),
        rho: 1 - Math.min(depth / girth, 1),
        piece: pieces[cell]!,
        root: pieces[cell]!,
        dye: tints[cell]!,
        depth,
        girth,
      }
    },
    reach({ x, y, root }, [ax, ay], [bx, by]) {
      for (let step = 0; step <= CHECKS && root; step++) {
        const s = step / CHECKS
        const column = Math.round(toCell(x + (ax + bx * s) * s))
        const row = Math.round(toCell(y - middle + (ay + by * s) * s))

        if (pieces[row * RELIEF_SIZE + column]! > root) {
          return Math.max(step - 1, 0) / CHECKS
        }
      }

      return 1
    },
  }
  beds.set(relief, bed)

  return bed
}

export { createBed, growthOf }
export type { Bed, Plant }
