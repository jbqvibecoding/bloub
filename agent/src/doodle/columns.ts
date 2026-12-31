import { RELIEF_SIZE, toPlace } from './relief.js'
import type { Relief } from './relief.js'

/** Where a grid of blocks starts, and how large the blocks are. */
interface Raster {
  /** Middle of the column with the number 0, relative to the middle of the drawing. */
  x: number
  /** Middle of the lowest row. */
  y: number
  width: number
  height: number
  depth: number
  /** Most layers in front of the middle one. */
  wall: number
}

/** Place of the eyes and half of the size of the wall that they need. */
interface Wall {
  x: number
  y: number
  width: number
  height: number
}

interface Column {
  /** Layers in front of the middle one. */
  layers: number
  dye: number
  /** Whether it is a part of the wall that the eyes are on. */
  isFace: boolean
}

/** Share of a block that has to be clay. */
const SHARE = 0.42

/** How much more the small pieces on a body count than the body itself. */
const UPPER = 1.7

/** Number of a column in a row. Columns to the left of the first one have numbers below 0. */
function nameColumn(column: number, row: number): number {
  return row * 1000 + column
}

/** Fill a drawing with columns of blocks. */
function stackRelief({ form, pieces, tints }: Relief, raster: Raster, eyes: Wall): Map<number, Column> {
  const { x: left, y: low, width, height, depth, wall } = raster
  const counts = new Map<
    number,
    { x: number; y: number; area: number; top: number; dyes: Map<number, number> }
  >()
  const cell = toPlace(1) - toPlace(0)

  for (let at = 0; at < pieces.length; at++) {
    const piece = pieces[at]!

    if (piece) {
      const column = Math.round((toPlace(at % RELIEF_SIZE) - left) / width)
      const row = Math.round((low - toPlace(Math.floor(at / RELIEF_SIZE))) / height)
      const name = nameColumn(column, row)
      const count = counts.get(name) ?? {
        x: left + column * width,
        y: low - row * height,
        area: 0,
        top: 0,
        dyes: new Map<number, number>(),
      }
      const dye = tints[at]!
      count.area += (cell * cell) / (width * height)
      count.top = Math.max(count.top, form[at * 4 + 1]!)
      count.dyes.set(dye, (count.dyes.get(dye) ?? 0) + (piece > 1 ? UPPER : 1))
      counts.set(name, count)
    }
  }

  const columns = new Map<number, Column>()
  let front = 0

  for (const [name, { x, y, area, top, dyes }] of counts) {
    if (area >= SHARE) {
      const [[dye]] = [...dyes].sort((a, b) => b[1] - a[1]) as [[number, number]]
      const layers = Math.min(wall, Math.floor((top * 0.89) / depth + 0.15))
      const isFace =
        Math.abs(x - eyes.x) < eyes.width + width * 0.3 && Math.abs(y - eyes.y) < eyes.height + height * 0.3
      columns.set(name, { layers, dye, isFace })
      front = isFace ? Math.max(front, layers) : front
    }
  }

  // The eyes need one even wall.
  for (const column of columns.values()) {
    if (column.isFace) {
      column.layers = front
    }
  }

  return columns
}

export { nameColumn, stackRelief }
export type { Column, Raster, Wall }
