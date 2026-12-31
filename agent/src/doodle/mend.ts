// Ported from mend.js of claymation by Narinthon Yangngam (MIT). See THIRD_PARTY_NOTICES.md.
//
// Most people draw a house in six lines and shade a cat in with thirty. Read one at a time those are
// sticks. Read together, the way anybody looking at the paper does, they are one shape. Whatever the
// open lines of a drawing close off or shade in becomes a closed line of its own, a body, and what
// sticks out of it stays a line: an arm or a tail.

import { areaOf, boxOf, distanceTo, holdsPoint, lengthOf, sizeOf } from './strokes.js'
import type { Place } from './strokes.js'

/** One line of a drawing. */
interface Line {
  points: readonly Place[]
  color: string
  /** Whether it goes around something. */
  closed: boolean
  /** Thickness compared with an ordinary line. */
  width?: number
  /** Whether it sticks out of a body that several lines make. */
  limb?: boolean
}

/** Shape that several lines make together. */
interface Body {
  points: Place[]
  size: number
  /** Cells of the drawing that the shape covers. */
  held: number
  /** Whether it closes only small gaps. */
  tight: boolean
  /** Distance to the edge as a share of the size, positive inside. */
  depth(place: Place): number
}

const { SQRT2 } = Math
const KNIGHT = Math.sqrt(5)

/** Cells along the longer side of a drawing. */
const CELLS = 96

/** Empty cells around it, on which its gaps can close. */
const MARGIN = 30

/** Half of the thickness of a crayon line in cells. */
const PEN = 2.5

/** Clay thicker than this is no line. */
const THIN = 5.5

/** What reaches at most this far out of a body still belongs to it, like an ear. */
const EAR = 10

/** How often a line runs over itself. A drawn shape hardly does, and a scribble does all the time. */
function countCrossings(points: readonly Place[]) {
  function side(a: Place, b: Place, c: Place) {
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  }

  let count = 0

  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!
    const b = points[i]!

    for (let k = i + 2; k < points.length; k++) {
      const c = points[k - 1]!
      const d = points[k]!

      if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) {
        count++
      }
    }
  }

  return count
}

/** Whether a line goes round and round one way, like the shell of a snail. It is meant to be a coil. */
function isSpiral(points: readonly Place[]) {
  let sum = 0
  let all = 0

  for (let i = 2; i < points.length; i++) {
    const [ax, ay] = points[i - 2]!
    const [bx, by] = points[i - 1]!
    const [cx, cy] = points[i]!
    const turn = Math.atan2(
      (bx - ax) * (cy - by) - (by - ay) * (cx - bx),
      (bx - ax) * (cx - bx) + (by - ay) * (cy - by),
    )
    sum += turn
    all += Math.abs(turn)
  }

  return Math.abs(sum) > 7 && Math.abs(sum) > all * 0.7
}

/** Distance from every cell to the nearest one of a set, in cells. It is good to a few hundredths. */
function measureDistance(set: ArrayLike<number>, columns: number, rows: number) {
  const distances = new Float32Array(columns * rows)

  for (let cell = 0; cell < distances.length; cell++) {
    distances[cell] = set[cell] ? 0 : 1e6
  }

  function see(cell: number, x: number, y: number, length: number) {
    if (x >= 0 && x < columns && y >= 0 && y < rows) {
      distances[cell] = Math.min(distances[cell]!, distances[x + columns * y]! + length)
    }
  }

  function look(x: number, y: number, s: number) {
    const cell = x + columns * y
    see(cell, x - s, y, 1)
    see(cell, x, y - s, 1)
    see(cell, x - s, y - s, SQRT2)
    see(cell, x + s, y - s, SQRT2)
    see(cell, x - 2 * s, y - s, KNIGHT)
    see(cell, x + 2 * s, y - s, KNIGHT)
    see(cell, x - s, y - 2 * s, KNIGHT)
    see(cell, x + s, y - 2 * s, KNIGHT)
  }

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      look(x, y, 1)
    }
  }

  for (let y = rows - 1; y >= 0; y--) {
    for (let x = columns - 1; x >= 0; x--) {
      look(x, y, -1)
    }
  }

  return distances
}

/** Mark the open cells that can be reached from one of them. */
function spread(from: number, open: ArrayLike<number>, columns: number) {
  const seen = new Uint8Array(open.length)
  const todo = [from]
  seen[from] = 1

  while (todo.length > 0) {
    const cell = todo.pop()!

    for (const next of [cell - 1, cell + 1, cell - columns, cell + columns]) {
      if (next >= 0 && next < open.length && !seen[next] && open[next]) {
        seen[next] = 1
        todo.push(next)
      }
    }
  }

  return seen
}

/** Follow the edge of a set of cells once around. */
function traceEdge(set: Uint8Array, columns: number) {
  const start = set.indexOf(1)
  const ways = [1, 1 + columns, columns, columns - 1, -1, -1 - columns, -columns, 1 - columns]
  const cells: number[] = []
  let cell = start
  let way = 0

  do {
    cells.push(cell)
    let tries = 0
    way = (way + 6) % 8

    while (tries < 8 && !set[cell + ways[way]!]) {
      way = (way + 1) % 8
      tries++
    }

    if (tries === 8) {
      break
    }

    cell += ways[way]!
  } while (cell !== start && cells.length < 9000)

  return cells
}

/** How much of a shape the crayon has gone over, from 0 to 1. */
function measureCover(shape: readonly Place[], lines: readonly Line[]) {
  const [left, bottom, right, top] = boxOf(shape)
  let all = 0
  let done = 0

  for (let j = 0; j < 18; j++) {
    for (let i = 0; i < 18; i++) {
      const place: Place = [
        left + ((right - left) * (i + 0.5)) / 18,
        bottom + ((top - bottom) * (j + 0.5)) / 18,
      ]

      if (!holdsPoint(shape, place)) {
        continue
      }

      all++

      if (
        lines.some((line) => distanceTo(line.points, place) < Math.max(0.05, 0.055 * (line.width ?? 1)))
      ) {
        done++
      }
    }
  }

  return all ? done / all : 0
}

/** Put a rubber band around some points. */
function wrap(points: readonly Place[]) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])

  function half(list: readonly Place[]) {
    const line: Place[] = []

    for (const place of list) {
      while (line.length > 1) {
        const [ax, ay] = line.at(-2)!
        const [bx, by] = line.at(-1)!

        if ((bx - ax) * (place[1] - ay) - (by - ay) * (place[0] - ax) > 0) {
          break
        }

        line.pop()
      }

      line.push(place)
    }

    return line
  }

  return [...half(sorted).slice(0, -1), ...half(sorted.reverse())]
}

/** A small thing scribbled in solid, such as an eye or a nose, is a dot and no tangle of string. */
function blob(line: Line): Line {
  if (line.closed && countCrossings(line.points) < 4) {
    return line
  }

  const [left, bottom, right, top] = boxOf(line.points)
  const width = right - left
  const height = top - bottom

  if (
    Math.max(width, height) > 0.5 ||
    width > height * 1.7 ||
    height > width * 1.7 ||
    lengthOf(line.points) < 4 * Math.max(width, height)
  ) {
    return line
  }

  const points = wrap(line.points)

  return points.length > 5 && measureCover(points, [line]) > 0.8 ? { ...line, points, closed: true } : line
}

/**
 * Read outlines that were colored in. People draw an outline first and fill it afterwards. That is a
 * shape in the color it was filled with, and what was drawn inside it stays on top.
 */
function colorIn(lines: readonly Line[]): Line[] {
  const shapes = lines
    .filter((line) => line.closed && countCrossings(line.points) < 4)
    .sort((a, b) => areaOf(a.points) - areaOf(b.points))
  const loose = lines.filter((line) => !shapes.includes(line))
  const used = new Set<Line>()
  const worn = new Map<Line, string>()

  for (const shape of shapes) {
    for (const color of new Set(loose.map((line) => line.color))) {
      const fill = loose.filter((line) => {
        if (line.color !== color || used.has(line)) {
          return false
        }

        const held = line.points.filter(
          (place) => holdsPoint(shape.points, place) || distanceTo(shape.points, place) < 0.06,
        )

        return held.length > line.points.length * 0.85
      })
      const length = fill.reduce(
        (sum, line) => sum + lengthOf(line.points) * Math.max(1, line.width ?? 1),
        0,
      )

      if (length < 4 * sizeOf(shape.points) || measureCover(shape.points, fill) < 0.6) {
        continue
      }

      for (const line of fill) {
        used.add(line)
      }

      worn.set(shape, color)
    }
  }

  return lines
    .filter((line) => !used.has(line))
    .map((line) => {
      const color = worn.get(line)

      if (color !== undefined) {
        return { ...line, color }
      }

      const isHeld = lines.some(
        (other) =>
          other !== line &&
          other.closed &&
          sizeOf(other.points) > sizeOf(line.points) &&
          holdsPoint(other.points, line.points[0]!),
      )

      return isHeld ? blob(line) : line
    })
}

/**
 * Find the shape that some lines make together. Each reach closes wider gaps than the one before, as a
 * share of the size.
 */
function findBody(lines: readonly Line[], reaches: readonly number[], least: number): Body | null {
  const [left, bottom, right, top] = boxOf(lines.flatMap((line) => line.points))
  const size = Math.max(right - left, top - bottom)

  if (!(size > 0.25)) {
    return null
  }

  const cell = size / CELLS
  const columns = Math.ceil((right - left) / cell) + MARGIN * 2 + 1
  const rows = Math.ceil((top - bottom) / cell) + MARGIN * 2 + 1
  const ink = new Uint8Array(columns * rows)

  function locate([x, y]: Place) {
    return Math.round((x - left) / cell) + MARGIN + columns * (Math.round((y - bottom) / cell) + MARGIN)
  }

  for (const { points } of lines) {
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1]!
      const [bx, by] = points[i]!
      const steps = Math.ceil(Math.hypot(bx - ax, by - ay) / cell) + 1

      for (let k = 0; k <= steps; k++) {
        ink[locate([ax + ((bx - ax) * k) / steps, ay + ((by - ay) * k) / steps])] = 1
      }
    }
  }

  const far = measureDistance(ink, columns, rows)
  let found: Body | null = null

  for (const reach of reaches) {
    const gap = reach * CELLS
    const outside = spread(
      0,
      far.map((distance) => (distance > gap ? 1 : 0)),
      columns,
    )
    const deep = measureDistance(outside, columns, rows)
    const clay = deep.map((distance) => (distance > gap - PEN ? 1 : 0))

    // What is left where the clay is thicker than any line.
    const core = measureDistance(
      clay.map((value) => 1 - value),
      columns,
      rows,
    ).map((distance) => (distance > THIN ? 1 : 0))
    const largest = findLargest(core, columns)

    if (!largest) {
      continue
    }

    const near = measureDistance(largest, columns, rows)
    const body = new Uint8Array(near.length)
    let count = 0

    for (let i = 0; i < near.length; i++) {
      if (near[i]! <= EAR && clay[i]) {
        body[i] = 1
        count++
      }
    }

    if (count < least * CELLS * CELLS) {
      continue
    }

    let drawn = 0
    let held = 0

    for (let i = 0; i < ink.length; i++) {
      if (ink[i]) {
        drawn++
        held += body[i]!
      }
    }

    // Closing wider gaps has to bring in more of the drawing.
    if (found && held < found.held * 1.1) {
      continue
    }

    const inner = measureDistance(
      body.map((value) => 1 - value),
      columns,
      rows,
    )
    const outer = measureDistance(body, columns, rows)
    found = {
      points: smoothEdge(
        traceEdge(body, columns).map((i) => [
          left + ((i % columns) - MARGIN) * cell,
          bottom + (Math.floor(i / columns) - MARGIN) * cell,
        ]),
      ),
      size,
      held,
      tight: reach < 0.06,
      depth(place) {
        const i = locate(place)

        return (body[i] ? inner[i]! : -outer[i]!) / CELLS
      },
    }

    if (held > drawn * 0.8) {
      break
    }
  }

  return found
}

/** Keep the largest group of cells that touch each other. */
function findLargest(core: Float32Array, columns: number) {
  const done = new Uint8Array(core.length)
  let best: Uint8Array | null = null
  let most = 0

  for (let cell = 0; cell < core.length; cell++) {
    if (!core[cell] || done[cell]) {
      continue
    }

    const part = spread(cell, core, columns)
    let count = 0

    for (let i = 0; i < part.length; i++) {
      if (part[i]) {
        done[i] = 1
        count++
      }
    }

    if (count > most) {
      most = count
      best = part
    }
  }

  return best
}

/** Turn the steps of a grid into a smooth closed line. */
function smoothEdge(edge: Place[]) {
  let line = edge

  for (let pass = 0; pass < 4; pass++) {
    line = line.map(([x, y], i): Place => {
      const [ax, ay] = line.at(i - 1)!
      const [bx, by] = line[(i + 1) % line.length]!

      return [x / 2 + (ax + bx) / 4, y / 2 + (ay + by) / 4]
    })
  }

  line = line.filter((_, i) => i % 2 === 0)
  line.push(line[0]!)

  return line
}

/** Find the parts of a line whose places all pass a test, as the first index and the one after the last. */
function findRuns(points: readonly Place[], test: (place: Place) => boolean) {
  const runs: [number, number][] = []
  let from = -1

  for (const [i, place] of points.entries()) {
    if (!test(place)) {
      from = -1
    } else if (from < 0) {
      from = i
      runs.push([i, i + 1])
    } else {
      runs.at(-1)![1] = i + 1
    }
  }

  return runs
}

/** Put the open lines of one drawing together where they make a shape. */
function mend(
  lines: readonly Line[],
  contrast: (color: string) => string = (color) => color,
): readonly Line[] {
  const scribbles = new Map<Line, boolean>()

  function isWild(line: Line) {
    const known = scribbles.get(line)
    const wild = known ?? countCrossings(line.points) > 3
    scribbles.set(line, wild)

    return wild
  }

  const big = Math.max(...lines.map((line) => sizeOf(line.points)))
  const several = lines.filter((line) => sizeOf(line.points) > big * 0.5).length > 1
  const loose = lines.filter((line) => !line.closed || (several && isWild(line)))
  const heads = lines.filter((line) => !loose.includes(line) && sizeOf(line.points) > big * 0.25)
  const [first] = loose

  if (!first) {
    return lines
  }

  if (loose.length === 1) {
    // One line alone is a shape only when it was scribbled or runs a long way.
    const isLong = lengthOf(first.points) > 5 * big && !isSpiral(first.points)

    if (first.closed || !(isWild(first) || isLong)) {
      return lines
    }
  }

  function attempt(some: readonly Line[]) {
    const ink =
      some.reduce((sum, line) => sum + lengthOf(line.points), 0) /
      Math.max(...some.map((line) => sizeOf(line.points)), 1e-6)
    const free = heads.length === 0
    const reaches = free ? (ink > 4.5 ? [0.05, 0.08, 0.12, 0.17, 0.23] : [0.05, 0.08]) : [0.04]
    const body = findBody(some, reaches, free ? 0.16 : 0.2)

    if (!body) {
      return null
    }

    const over = heads.filter((head) => {
      const [left, bottom, right, top] = boxOf(head.points)

      return body.depth([(left + right) / 2, (bottom + top) / 2]) > 0.02
    })
    const room = areaOf(body.points)

    // Rays around a sun are no body, but big eyes in the outline of a face are only eyes.
    const isRing = over.some(
      (head) =>
        !(
          areaOf(head.points) < room * 0.25 &&
          head.points.filter((place) => body.depth(place) > -0.02).length > head.points.length * 0.6
        ),
    )

    return isRing ? null : body
  }

  let result = lines.slice()
  let found = false

  function put(some: readonly Line[], body: Body) {
    found = true
    const ink = new Map<string, number>()

    for (const line of some) {
      ink.set(line.color, (ink.get(line.color) ?? 0) + lengthOf(line.points))
    }

    const color = [...ink].sort((a, b) => b[1] - a[1])[0]![0]
    const [left, bottom, right, top] = boxOf(some.flatMap((line) => line.points))
    const inner: Line[] = []
    const limbs: Line[] = []

    function depth([x, y]: Place) {
      return body.depth([Math.min(right, Math.max(left, x)), Math.min(top, Math.max(bottom, y))])
    }

    for (const line of some) {
      const share = line.points.filter((place) => depth(place) > 0.045).length / line.points.length

      if (share > 0.55 && !isWild(line)) {
        inner.push(line.color === color ? { ...line, color: contrast(color) } : line)
        continue
      }

      if (isWild(line)) {
        continue
      }

      if (body.tight) {
        // A jaw that turns in and goes on as the mouth.
        for (const [from, to] of findRuns(line.points, (place) => depth(place) > 0.06)) {
          const points = line.points.slice(from, to)

          if (lengthOf(points) > body.size * 0.15) {
            inner.push({
              ...line,
              points,
              closed: false,
              color: contrast(color),
            })
          }
        }
      }

      for (const [from, to] of findRuns(line.points, (place) => depth(place) < 0)) {
        const points = line.points.slice(Math.max(0, from - 1), to + 1)

        if (lengthOf(points) > body.size * 0.13) {
          limbs.push({
            ...line,
            points,
            closed: false,
            limb: true,
          })
        }
      }
    }

    result = [
      {
        points: body.points,
        color,
        closed: true,
      },
      ...result.filter((line) => !some.includes(line)),
      ...limbs.slice(0, 8),
      ...(body.tight && inner.length < 4 ? inner : []),
    ]
  }

  const colors = new Set(loose.map((line) => line.color))

  for (const color of colors) {
    const some = loose.filter((line) => line.color === color)
    const body = attempt(some)

    if (body) {
      put(some, body)
    }
  }

  if (!found && colors.size > 1) {
    const body = attempt(loose)

    if (body) {
      put(loose, body)
    }
  }

  return result
}

export { blob, colorIn, mend }
export type { Line }
