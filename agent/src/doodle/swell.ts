// Ported from claydoodle.js of claymation by Narinthon Yangngam (MIT). See THIRD_PARTY_NOTICES.md.
//
// A sheet held at an outline and blown up from inside has a height whose square u solves
// laplacian(u) = -4 with u = 0 along the outline. A circle gives exactly a ball, and any other shape
// gives the cushion it would make, with no ridge down the middle.

import { boxOf } from './strokes.js'
import type { Box, Place } from './strokes.js'

/** Square grid of samples over a part of the paper. */
interface Sheet {
  /** Distance between two samples. */
  cell: number
  /** Place of the first sample. */
  x0: number
  y0: number
  columns: number
  rows: number
}

/** A filled outline after it was blown up. */
interface Swell extends Sheet {
  /** Square of the half thickness, positive inside. */
  u: Float32Array
  /** How steeply `u` falls at the outline. */
  slope: number
  /** Box around the clay, which reaches a little farther than the line. */
  bounds: Box
  /** Largest `u`. */
  peak: number
}

/** `u` and its slope in x and y. The next call reuses the numbers. */
type Sample = (x: number, y: number) => readonly [number, number, number]

/** Height of something at a place, or 0 where there is nothing. */
type Height = (x: number, y: number) => number

/** Samples along the longer side of a shape. */
const RESOLUTION = 120

/** Empty samples around it, so that `u` levels out before the sheet ends. */
const PADDING = 11

/** The clay reaches this many samples over the line, so that a corner ends in a rolled tip. */
const GROWTH = 4

/** Mark the samples that a closed line goes around. */
function markInside(line: readonly Place[], { cell, x0, y0, columns, rows }: Sheet) {
  const marks = new Uint8Array(columns * rows)

  for (let row = 0; row < rows; row++) {
    const y = y0 + row * cell + cell * 1e-3
    const crossings: [number, number][] = []

    for (const [i, a] of line.entries()) {
      const b = line[(i + 1) % line.length]!

      if (a[1] > y !== b[1] > y) {
        crossings.push([a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]), b[1] > a[1] ? 1 : -1])
      }
    }

    crossings.sort((a, b) => a[0] - b[0])
    let next = 0
    let turns = 0

    for (let column = 0; column < columns; column++) {
      const x = x0 + column * cell

      while (next < crossings.length && crossings[next]![0] < x) {
        turns += crossings[next]![1]
        next++
      }

      marks[column + columns * row] = turns === 0 ? 0 : 1
    }
  }

  return marks
}

/** Distance from each sample near a closed line to the line. */
function measureOutline(line: readonly Place[], { cell, x0, y0, columns, rows }: Sheet) {
  const distances = new Float32Array(columns * rows).fill(1e9)

  for (const [i, [ax, ay]] of line.entries()) {
    const [bx, by] = line[(i + 1) % line.length]!
    const ex = bx - ax
    const ey = by - ay
    const length = ex * ex + ey * ey || 1e-9
    const reach = 4 * cell + Math.sqrt(length)
    const cx = (ax + bx) / 2
    const cy = (ay + by) / 2
    const lastRow = Math.min(rows - 1, Math.ceil((cy + reach - y0) / cell))
    const lastColumn = Math.min(columns - 1, Math.ceil((cx + reach - x0) / cell))

    for (let row = Math.max(0, Math.floor((cy - reach - y0) / cell)); row <= lastRow; row++) {
      for (let column = Math.max(0, Math.floor((cx - reach - x0) / cell)); column <= lastColumn; column++) {
        const x = x0 + column * cell - ax
        const y = y0 + row * cell - ay
        const share = Math.max(0, Math.min(1, (x * ex + y * ey) / length))
        const at = column + columns * row
        distances[at] = Math.min(distances[at]!, Math.hypot(x - ex * share, y - ey * share))
      }
    }
  }

  return distances
}

/** Blow a closed line up like a cushion. */
function swell(line: readonly Place[], resolution = RESOLUTION): Swell {
  const [left, bottom, right, top] = boxOf(line)
  const cell = Math.max(right - left, top - bottom) / resolution
  const sheet: Sheet = {
    cell,
    x0: left - PADDING * cell,
    y0: bottom - PADDING * cell,
    columns: Math.ceil((right - left) / cell) + PADDING * 2 + 1,
    rows: Math.ceil((top - bottom) / cell) + PADDING * 2 + 1,
  }
  const { columns, rows } = sheet
  const inside = markInside(line, sheet)
  const distances = measureOutline(line, sheet)
  const u = new Float32Array(columns * rows)

  for (let i = 0; i < u.length; i++) {
    const distance = (inside[i] ? -distances[i]! : distances[i]!) - cell * GROWTH
    inside[i] = distance < 0 ? 1 : 0
    distances[i] = Math.abs(distance)
  }

  // Outside, `u` falls as steeply as just inside.
  function slopeOff(slope: number) {
    for (let i = 0; i < u.length; i++) {
      if (!inside[i]) {
        u[i] = -slope * Math.min(distances[i]!, cell * 5)
      }
    }
  }

  // Successive over-relaxation in a checkerboard pattern.
  const weight = 2 / (1 + Math.PI / (0.6 * Math.max(columns, rows)))
  const pressure = 4 * cell * cell

  function relax(rounds: number) {
    for (let round = 0; round < rounds; round++) {
      for (let odd = 0; odd < 2; odd++) {
        for (let row = 1; row < rows - 1; row++) {
          const first = 1 + ((row + odd) & 1)

          for (let column = first, i = first + columns * row; column < columns - 1; column += 2, i += 2) {
            if (inside[i]) {
              const around = u[i - 1]! + u[i + 1]! + u[i - columns]! + u[i + columns]!
              u[i]! += weight * ((around + pressure) / 4 - u[i]!)
            }
          }
        }
      }
    }
  }

  let slope = cell * resolution * 0.35
  slopeOff(slope)
  relax(90)
  let sum = 0
  let count = 0

  for (let i = 0; i < u.length; i++) {
    if (inside[i] && distances[i]! < cell * 1.5 && distances[i]! > cell * 0.4) {
      sum += u[i]! / distances[i]!
      count++
    }
  }

  if (count) {
    slope = sum / count
    slopeOff(slope)
    relax(40)
  }

  return {
    ...sheet,
    u,
    slope,
    bounds: [left - cell * GROWTH, bottom - cell * GROWTH, right + cell * GROWTH, top + cell * GROWTH],
    peak: u.reduce((most, value) => Math.max(most, value), 0),
  }
}

/** Read `u` between the samples with a quadratic spline, smooth enough that the clay shows no facets. */
function createSampler({ u, slope, cell, x0, y0, columns, rows }: Swell): Sample {
  const result: [number, number, number] = [0, 0, 0]

  return (x, y) => {
    const fx = (x - x0) / cell
    const fy = (y - y0) / cell
    const cx = Math.max(1, Math.min(columns - 2.001, fx))
    const cy = Math.max(1, Math.min(rows - 2.001, fy))
    const column = Math.round(cx)
    const row = Math.round(cy)
    const a = cx - column
    const b = cy - row
    const a0 = 0.5 * (0.5 - a) ** 2
    const a1 = 0.75 - a * a
    const a2 = 0.5 * (0.5 + a) ** 2
    const b0 = 0.5 * (0.5 - b) ** 2
    const b1 = 0.75 - b * b
    const b2 = 0.5 * (0.5 + b) ** 2
    const middle = column + columns * row
    const lower = middle - columns
    const upper = middle + columns
    const v0 = a0 * u[lower - 1]! + a1 * u[lower]! + a2 * u[lower + 1]!
    const v1 = a0 * u[middle - 1]! + a1 * u[middle]! + a2 * u[middle + 1]!
    const v2 = a0 * u[upper - 1]! + a1 * u[upper]! + a2 * u[upper + 1]!
    const d0 = (a - 0.5) * u[lower - 1]! - 2 * a * u[lower]! + (a + 0.5) * u[lower + 1]!
    const d1 = (a - 0.5) * u[middle - 1]! - 2 * a * u[middle]! + (a + 0.5) * u[middle + 1]!
    const d2 = (a - 0.5) * u[upper - 1]! - 2 * a * u[upper]! + (a + 0.5) * u[upper + 1]!
    const away = Math.hypot(fx - cx, fy - cy) * cell
    result[0] = b0 * v0 + b1 * v1 + b2 * v2 - slope * away
    result[1] = (b0 * d0 + b1 * d1 + b2 * d2) / cell
    result[2] = ((b - 0.5) * v0 - 2 * b * v1 + (b + 0.5) * v2) / cell

    return result
  }
}

/** Height of the front of a cushion. `depth` flattens it from front to back. */
function createFront(sample: Sample, depth: number): Height {
  return (x, y) => {
    const [u] = sample(x, y)

    return u > 0 ? depth * Math.sqrt(u) : 0
  }
}

/**
 * Even out the ground that a patch lies on. Where the ground ends, at a notch or over an edge, the patch
 * carries on level instead of falling off a cliff.
 */
function drape(ground: Height, peak: number, { cell, x0, y0, columns, rows }: Sheet): Height {
  let heights = new Float32Array(columns * rows)
  const floor = peak * 0.35

  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      heights[column + columns * row] = ground(x0 + column * cell, y0 + row * cell)
    }
  }

  function at(column: number, row: number) {
    const x = Math.max(0, Math.min(columns - 1, column))
    const y = Math.max(0, Math.min(rows - 1, row))

    return heights[x + columns * y]!
  }

  for (let pass = 0; pass < 10; pass++) {
    const next = heights.slice()

    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const i = column + columns * row
        const mean =
          (at(column - 1, row) + at(column + 1, row) + at(column, row - 1) + at(column, row + 1)) / 4
        next[i] = Math.max(pass < 6 ? heights[i]! : 0, mean, floor)
      }
    }

    heights = next
  }

  return (x, y) => {
    const fx = Math.max(0, Math.min(columns - 1.001, (x - x0) / cell))
    const fy = Math.max(0, Math.min(rows - 1.001, (y - y0) / cell))
    const column = Math.floor(fx)
    const row = Math.floor(fy)
    const a = fx - column
    const b = fy - row
    const i = column + columns * row

    return (
      (heights[i]! * (1 - a) + heights[i + 1]! * a) * (1 - b) +
      (heights[i + columns]! * (1 - a) + heights[i + columns + 1]! * a) * b
    )
  }
}

export { createFront, createSampler, drape, swell }
export type { Height, Sample, Sheet, Swell }
