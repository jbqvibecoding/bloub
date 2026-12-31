import { createRng } from '@meowsora/bloub-core/internal'
import { CELL, RELIEF_SIZE, toCell, toPlace, traceLoops } from './relief.js'
import { distanceTo } from './strokes.js'
import type { Relief, Spot } from './relief.js'
import type { Place } from './strokes.js'

/** Corner of a facet, relative to the middle of the drawing. */
interface Corner extends Spot {
  z: number
}

interface Facet {
  corners: readonly [Corner, Corner, Corner]
  dye: number
}

/** Triangle with the circle through its corners. */
interface Net {
  corners: readonly [number, number, number]
  x: number
  y: number
  reach: number
}

/** Part of a line that facets have to end at. Closed lines end with their first point. */
interface Border {
  points: readonly Spot[]
  /** Whether it is a part of the outline. */
  isEdge: boolean
  /** Numbers of its first and its last point. */
  from: number
  to: number
}

/** Length of the shortest side of a facet, in body units. */
const LEAST = 0.05

/** How far a line may leave the sides that stand for it. */
const SLACK = 0.028

/** Sides of a facet compared with half of the width of the piece that it is on. */
const SLENDER = 1.2

/** Most that a point moves while the facets are chosen. */
const NUDGE = 1e-3

/** How much larger facets may get on the way from a small one. */
const GROWTH = 0.4

/** How far apart the normals of two pieces are where they meet at an edge. */
const CREASE = 0.5

/** Way from a cell to the ones two steps away. */
const AROUND = [2, -2, RELIEF_SIZE * 2, -RELIEF_SIZE * 2]

const { floor, hypot, max, min, round } = Math

/** Number of the cell at a place. */
function cellAt({ x, y }: Spot): number {
  const column = min(max(round(toCell(x)), 0), RELIEF_SIZE - 1)
  const row = min(max(round(toCell(y)), 0), RELIEF_SIZE - 1)

  return row * RELIEF_SIZE + column
}

/** Find the points between two others where a line bends, as numbers. */
function findBends(points: readonly Spot[], first: number, last: number): number[] {
  const a = points[first]!
  const b = points[last]!
  const side: Place[] = [
    [a.x, a.y],
    [b.x, b.y],
  ]
  let far = SLACK
  let bend = 0

  for (let i = first + 1; i < last; i++) {
    const { x, y } = points[i]!
    const away = distanceTo(side, [x, y])

    if (away > far) {
      far = away
      bend = i
    }
  }

  return bend ? [...findBends(points, first, bend), bend, ...findBends(points, bend, last)] : []
}

/** Choose numbers of points along a line: its ends, its corners, and more between them where it is long. */
function pick(points: readonly Spot[], spacingAt: (point: Spot) => number): number[] {
  const end = points.length - 1
  const half = floor(end / 2)
  const corners = [0, ...findBends(points, 0, half), half, ...findBends(points, half, end), end]

  return [
    ...corners.slice(0, -1).flatMap((from, i) => {
      const to = corners[i + 1]!
      const a = points[from]!
      const b = points[to]!
      const middle = {
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
      }
      const parts = min(to - from, max(1, round(hypot(b.x - a.x, b.y - a.y) / spacingAt(middle))))

      return Array.from({ length: parts }, (_, n) => from + round((n / parts) * (to - from)))
    }),
    end,
  ]
}

/** Name of the side between two corners, no matter in which direction. */
function nameSide(a: number, b: number): string {
  return a < b ? `${a} ${b}` : `${b} ${a}`
}

function circle(points: readonly Spot[], a: number, b: number, c: number): Net {
  const { x: ax, y: ay } = points[a]!
  const bx = points[b]!.x - ax
  const by = points[b]!.y - ay
  const cx = points[c]!.x - ax
  const cy = points[c]!.y - ay
  const area = 2 * (bx * cy - by * cx) || 1e-12
  const x = (cy * (bx * bx + by * by) - by * (cx * cx + cy * cy)) / area
  const y = (bx * (cx * cx + cy * cy) - cx * (bx * bx + by * by)) / area

  return {
    corners: [a, b, c],
    x: ax + x,
    y: ay + y,
    reach: x * x + y * y,
  }
}

/** Connect points with triangles that are as round as possible (Delaunay). */
function connect(spots: readonly Spot[]): (readonly [number, number, number])[] {
  const count = spots.length
  const random = createRng(0x7e)

  // Many points lie on one line or on one circle. A nudge decides which of them belong together.
  const nudged = spots.map(({ x, y }) => ({ x: x + random() * NUDGE, y: y + random() * NUDGE }))
  const points = [...nudged, { x: -40, y: -30 }, { x: 40, y: -30 }, { x: 0, y: 50 }]
  let nets = [circle(points, count, count + 1, count + 2)]

  for (let i = 0; i < count; i++) {
    const { x, y } = points[i]!
    const sides = new Map<string, readonly [number, number]>()

    nets = nets.filter(({ corners: [a, b, c], x: middleX, y: middleY, reach }) => {
      if ((x - middleX) ** 2 + (y - middleY) ** 2 >= reach) {
        return true
      }

      for (const side of [
        [a, b],
        [b, c],
        [c, a],
      ] as const) {
        const name = nameSide(...side)

        // A side between two of them lies inside of the hole.
        if (!sides.delete(name)) {
          sides.set(name, side)
        }
      }

      return false
    })

    for (const [a, b] of sides.values()) {
      nets.push(circle(points, a, b, i))
    }
  }

  return nets.flatMap(({ corners }) => (corners.some((corner) => corner >= count) ? [] : [corners]))
}

/** Find where pieces meet at an edge or in another color, as lines. */
function traceBorders({ depths, form, pieces, tints }: Relief): Spot[][] {
  const listed = [...new Set(pieces)].filter((piece) => piece > 0)

  if (listed.length < 2) {
    return []
  }

  /** Whether two pieces look apart at a point. Limbs grow out of a body without an edge. */
  function isApart(point: Spot, piece: number): boolean {
    const cell = cellAt(point)

    if (form[cell * 4]! > -CELL * 2) {
      return false
    }

    const around = AROUND.map((step) => cell + step).filter((near) => pieces[near])
    const own = around.filter((near) => pieces[near] === piece)
    const others = around.filter((near) => pieces[near] !== piece)

    return others.some(
      (other) =>
        !own.length ||
        tints[other] !== tints[own[0]!] ||
        own.some(
          (near) =>
            hypot(form[near * 4 + 2]! - form[other * 4 + 2]!, form[near * 4 + 3]! - form[other * 4 + 3]!) >
            CREASE,
        ),
    )
  }

  return listed.flatMap((piece) =>
    traceLoops(Float32Array.from(depths, (depth, i) => (pieces[i] === piece ? depth : -CELL / 2))).flatMap(
      ({ points }) => {
        const seen = points.map((point) => isApart(point, piece))
        const start = seen.indexOf(false)

        if (start < 0) {
          return [[...points, points[0]!]]
        }

        const lines: Spot[][] = [[]]

        for (const i of points.keys()) {
          const n = (start + i) % points.length

          if (seen[n]) {
            lines.at(-1)!.push(points[n]!)
          } else if (lines.at(-1)!.length) {
            lines.push([])
          }
        }

        return lines.filter((line) => line.length > 8)
      },
    ),
  )
}

/**
 * Cut the front of a drawing into flat triangles. `size` is the length of their sides on a wide body.
 * `jitter` tells how irregular they are, from 0 to 1.
 */
function cutRelief(relief: Relief, size: number, jitter: number): Facet[] {
  const { form, girths, loops, pieces, tints, depths } = relief
  const random = createRng(0xfa)
  const corners: Corner[] = []
  const names = new Map<Spot, number>()

  function spacingAt(spot: Spot): number {
    // The outline lies between cells, so look at the closest ones with clay.
    const cell = cellAt(spot)
    const near = [0, 1, -1, RELIEF_SIZE, -RELIEF_SIZE].map((step) => girths[cell + step] ?? 0)

    return min(size, max(LEAST, max(...near) * SLENDER))
  }

  /** Add a point of a line, once. */
  function name(spot: Spot, isEdge: boolean): number {
    if (!names.has(spot)) {
      names.set(spot, corners.length)
      corners.push({
        ...spot,
        z: isEdge ? 0 : form[cellAt(spot) * 4 + 1]!,
      })
    }

    return names.get(spot)!
  }

  let borders: Border[] = [
    ...loops.map(({ points }) => ({ points: [...points, points[0]!], isEdge: true })),
    ...traceBorders(relief).map((points) => ({ points, isEdge: false })),
  ].flatMap(({ points, isEdge }) => {
    const picked = pick(points, spacingAt)

    return picked.slice(1).map((to, i) => ({ points, isEdge, from: picked[i]!, to }))
  })

  /** Numbers of the corners at both ends of a part of a line. */
  function findEnds({ points, isEdge, from, to }: Border): readonly [number, number] {
    return [name(points[from]!, isEdge), name(points[to]!, isEdge)]
  }

  /** Connect all corners. No facet may cross the outline or a border, so halve each part that one crosses. */
  function settle(): ReturnType<typeof connect> {
    let triangles = connect(corners)

    for (let turn = 0; turn < 6; turn++) {
      const sides = new Set(
        triangles.flatMap(([a, b, c]) => [nameSide(a, b), nameSide(b, c), nameSide(c, a)]),
      )
      const parts = borders.flatMap((border) => {
        const middle = (border.from + border.to) >> 1

        return middle === border.from || sides.has(nameSide(...findEnds(border)))
          ? [border]
          : [
              { ...border, to: middle },
              { ...border, from: middle },
            ]
      })

      if (parts.length === borders.length) {
        break
      }

      borders = parts
      borders.forEach(findEnds)
      triangles = connect(corners)
    }

    return triangles
  }

  borders.forEach(findEnds)
  settle()

  // Facets grow with the way to the closest small one, or they would be needles.
  const spacing = new Float64Array(corners.length).fill(size)

  for (const border of borders) {
    const [a, b] = findEnds(border)
    const length = hypot(corners[a]!.x - corners[b]!.x, corners[a]!.y - corners[b]!.y)
    spacing[a] = min(spacing[a]!, length)
    spacing[b] = min(spacing[b]!, length)
  }

  // The ridge of each piece comes first, so limbs get an edge along their middle.
  const cells = Array.from(pieces.keys())
    .filter((cell) => pieces[cell] && depths[cell]! > LEAST / 2 && (cell + floor(cell / RELIEF_SIZE)) % 2)
    .map((cell) => ({
      cell,
      rank: floor((1 - depths[cell]! / girths[cell]!) * 5) + random() * (0.4 + jitter),
    }))
    .sort((a, b) => a.rank - b.rank)

  for (const { cell } of cells) {
    const x = toPlace(cell % RELIEF_SIZE)
    const y = toPlace(floor(cell / RELIEF_SIZE))
    const most = min(size, max(LEAST, girths[cell]! * SLENDER))
    const isFree = corners.every((corner, i) => {
      const away = hypot(corner.x - x, corner.y - y)

      return away > min(most, (spacing[i] ?? size) + away * GROWTH) * 0.8
    })

    if (isFree) {
      corners.push({
        x,
        y,
        z: form[cell * 4 + 1]!,
      })
    }
  }

  return settle().flatMap((triangle) => {
    const [a, b, c] = triangle.map((corner) => corners[corner]!) as [Corner, Corner, Corner]
    const middle = {
      x: (a.x + b.x + c.x) / 3,
      y: (a.y + b.y + c.y) / 3,
    }
    const cell = cellAt(middle)

    // Triangles between two limbs are not a part of the drawing.
    return pieces[cell]
      ? [
          {
            corners: [a, b, c] as const,
            dye: tints[cell]!,
          },
        ]
      : []
  })
}

export { cutRelief }
export type { Facet }
