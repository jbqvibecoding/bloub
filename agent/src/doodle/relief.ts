import { finish } from './work.js'
import type { Paint } from './crayons.js'
import type { Glimpse } from './lumps.js'
import type { Mark } from './recipe.js'
import type { Layer, Sculpture } from './sculpt.js'
import type { Work } from './work.js'

/** Color of a piece. */
interface Dye {
  paint: Paint
  /** Brightness compared with the color. */
  tone: number
}

/** Place relative to the middle of the relief, in body units with y pointing down. */
interface Spot {
  x: number
  y: number
}

/** Closed line around clay, or around a hole in it. The clay is always on its right-hand side. */
interface Loop {
  points: readonly Spot[]
  /** Way along the outline up to each point, and up to the end of the loop. */
  laps: Float64Array
}

/**
 * A drawing in clay as seen from the front, on a square grid of cells. Lengths are in body units with y
 * pointing down.
 */
interface Relief {
  /** Distance to the outline, height, and the normal in x and y. Distances are negative inside. */
  form: Float32Array
  /**
   * Cosine and sine of the position along the outline, the room for tufts there, and the patch: the dye
   * times `PATCHES`, plus a number that differs between pieces of one dye that touch each other. The part
   * behind the point tells how far away the next piece is.
   */
  lap: Float32Array
  /** The piece that shows, counted from 1, or 0 beside the clay. Later ones lie on earlier ones. */
  pieces: Uint8Array
  /** Distance to the next piece, in cells. It is as exact as a pixel of a large picture. */
  seams: Float32Array
  /**
   * Where one piece ends on the way to the next cell, as a share of it. The way to the right has the
   * number of the cell times 2, and the way down one more.
   */
  crossings: ReadonlyMap<number, number>
  /** Distance to the edge of that piece. */
  depths: Float32Array
  /** Half of the width that the piece has there. */
  girths: Float32Array
  /** Number of the dye. Cells beside the clay have that of the closest one with clay. */
  tints: Uint8Array
  dyes: readonly Dye[]
  loops: readonly Loop[]
  /** Length of all loops. */
  length: number
  /** Area of the clay. */
  area: number
}

/** How the paper maps to the grid: the place in its middle, and body units per unit of the paper. */
interface Mapping {
  x: number
  y: number
  scale: number
}

/** The drawing after it was looked at cell by cell. */
interface Grid {
  pieces: Uint8Array
  /** Height and normal of the front. */
  front: Float32Array
  /** Rough distance to the outline, positive inside. */
  levels: Float32Array
}

/** Parts of all loops as numbers, for speed: both ends, the way along the outline and the loop. */
interface Segments {
  ends: Float64Array
  laps: Float64Array
  loops: Int32Array
  count: number
}

/** Cells along each side of the grid. */
const RELIEF_SIZE = 256

/** Distance from the middle to each side of the grid, in body units. */
const RELIEF_REACH = 1.7

const CELL = (RELIEF_REACH * 2) / RELIEF_SIZE

const CELLS = RELIEF_SIZE * RELIEF_SIZE

/** Farthest that a piece knows about the next one, in cells. */
const SEAM_REACH = 1.5

/** Numbers that keep apart pieces of one dye. More of them would leave less room for the distances. */
const PATCHES = 3

/** Looks at a piece between two pauses. */
const PAUSE = 4000

/** Half of the stretch of the outline that decides whether a place is a bulge or a corner. */
const BEND = 0.13

const TAU = Math.PI * 2

/** Offsets of the cells that come before a cell in reading order. */
const BEFORE = [
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
] as const

const { abs, ceil, exp, floor, hypot, max, min, sqrt } = Math

/** Place of the middle of a cell. */
function toPlace(cell: number) {
  return (cell + 0.5) * CELL - RELIEF_REACH
}

/** Number of the cell at a place, with a fraction. */
function toCell(place: number) {
  return (place + RELIEF_REACH) / CELL - 0.5
}

function createGlimpse(): Glimpse {
  return {
    edge: 0,
    z: 0,
    nx: 0,
    ny: 0,
    nz: 0,
  }
}

/** Look at every piece in every cell and keep the one in front. */
function* rasterize(layers: readonly Layer[], { x: middleX, y: middleY, scale }: Mapping): Work<Grid> {
  const pieces = new Uint8Array(CELLS)
  const front = new Float32Array(CELLS * 4)
  const levels = new Float32Array(CELLS).fill(-CELL * 4)
  const glimpse = createGlimpse()
  let looks = 0

  for (const [i, { solid }] of layers.entries()) {
    const [left, bottom, right, top] = solid.bounds
    const firstColumn = max(0, ceil(toCell((left - middleX) * scale)))
    const lastColumn = min(RELIEF_SIZE - 1, floor(toCell((right - middleX) * scale)))
    const firstRow = max(0, ceil(toCell((middleY - top) * scale)))
    const lastRow = min(RELIEF_SIZE - 1, floor(toCell((middleY - bottom) * scale)))

    for (let row = firstRow; row <= lastRow; row++) {
      const y = middleY - toPlace(row) / scale
      looks += max(0, lastColumn - firstColumn)

      if (looks > PAUSE) {
        looks = 0
        yield
      }

      for (let column = firstColumn; column <= lastColumn; column++) {
        const at = row * RELIEF_SIZE + column
        solid.look(middleX + toPlace(column) / scale, y, glimpse)
        const edge = glimpse.edge * scale
        levels[at] = max(levels[at]!, edge)

        if (edge > 0 && (!pieces[at] || glimpse.z * scale > front[at * 4]!)) {
          const size = hypot(glimpse.nx, glimpse.ny, glimpse.nz) || 1
          pieces[at] = i + 1
          front[at * 4] = glimpse.z * scale
          front[at * 4 + 1] = glimpse.nx / size
          front[at * 4 + 2] = -glimpse.ny / size
          front[at * 4 + 3] = glimpse.nz / size
        }
      }
    }
  }

  return { pieces, front, levels }
}

/** How far a print moves the clay at a place, along the direction in which the clay faces. */
function pressAt({ radius, depth, path }: Mark, x: number, y: number, z: number) {
  let nearest = Infinity
  let closest = path[0]!

  for (const point of path) {
    const [px, py, pz] = point.at
    const distance = (x - px) ** 2 + (y - py) ** 2 + (z - pz) ** 2

    if (distance < nearest) {
      nearest = distance
      closest = point
    }
  }

  if (nearest > (radius * 2.6) ** 2) {
    return 0
  }

  const [nx, ny, nz] = closest.normal
  const dx = x - closest.at[0]
  const dy = y - closest.at[1]
  const dz = z - closest.at[2]
  const over = dx * nx + dy * ny + dz * nz
  const reach = hypot(dx - nx * over, dy - ny * over, dz - nz * over) / radius
  const t = min(max((abs(over) / radius - 1) / 1.2, 0), 1)

  // A dent, and the clay that it moved in a low lip around it.
  return (
    depth *
    (1 - t * t * (3 - 2 * t)) *
    (-exp(-(reach ** 3) * 1.6) + 0.3 * exp(-(((reach - 1.35) / 0.34) ** 2)))
  )
}

/** Press the prints of fingers into the front. */
function* pressMarks(
  { pieces, front }: Grid,
  marks: readonly Mark[],
  { x, y, scale }: Mapping,
): Work<void> {
  if (!marks.length) {
    return
  }

  const shifts = new Float32Array(CELLS)

  for (const mark of marks) {
    const reach = mark.radius * 2.6
    yield

    for (let at = 0; at < CELLS; at++) {
      if (pieces[at]) {
        const px = x + toPlace(at % RELIEF_SIZE) / scale
        const py = y - toPlace(floor(at / RELIEF_SIZE)) / scale

        if (mark.path.some((point) => abs(point.at[0] - px) < reach && abs(point.at[1] - py) < reach)) {
          shifts[at]! += pressAt(mark, px, py, front[at * 4]! / scale) * scale
        }
      }
    }
  }

  function slope(at: number, step: number) {
    const after = pieces[at + step] === pieces[at] ? at + step : at
    const before = pieces[at - step] === pieces[at] ? at - step : at

    return after === before ? 0 : (shifts[after]! - shifts[before]!) / (((after - before) / step) * CELL)
  }

  for (let at = 0; at < CELLS; at++) {
    if (!pieces[at]) {
      continue
    }

    const dx = slope(at, 1)
    const dy = slope(at, RELIEF_SIZE)

    if (dx || dy || shifts[at]) {
      const [z, nx, ny, nz] = front.subarray(at * 4, at * 4 + 4) as unknown as [
        number,
        number,
        number,
        number,
      ]
      const along = dx * nx + dy * ny
      const vx = nx - dx + nx * along
      const vy = ny - dy + ny * along
      const vz = nz + nz * along
      const size = hypot(vx, vy, vz) || 1
      front[at * 4] = z + shifts[at]! * nz
      front[at * 4 + 1] = vx / size
      front[at * 4 + 2] = vy / size
      front[at * 4 + 3] = vz / size
    }
  }
}

/** Link the places where the outline crosses the lines between cells. Each one leads to the next. */
function linkCrossings(levels: Float32Array) {
  const next = new Map<number, number>()

  for (let row = 0; row < RELIEF_SIZE - 1; row++) {
    for (let column = 0; column < RELIEF_SIZE - 1; column++) {
      const at = row * RELIEF_SIZE + column
      const corners = [at, at + 1, at + 1 + RELIEF_SIZE, at + RELIEF_SIZE]
      const inside = corners.map((corner) => levels[corner]! > 0)

      if (inside.every((value) => value === inside[0])) {
        continue
      }

      // The sides clockwise from the top one. A horizontal one has an even number.
      const sides = [at * 2, (at + 1) * 2 + 1, (at + RELIEF_SIZE) * 2, at * 2 + 1]
      const isOpen = corners.reduce((sum, corner) => sum + levels[corner]!, 0) > 0
      const crossed = [0, 1, 2, 3].filter((side) => inside[side] !== inside[(side + 1) % 4])

      for (const [i, side] of crossed.entries()) {
        // Clay stays on the right-hand side of a line that starts where it ends in clockwise order.
        if (inside[side]) {
          const step = crossed.length > 2 && !isOpen ? crossed.length - 1 : 1
          next.set(sides[side]!, sides[crossed[(i + step) % crossed.length]!]!)
        }
      }
    }
  }

  return next
}

/** Follow the outline of all clay. */
function traceLoops(levels: Float32Array): Loop[] {
  const next = linkCrossings(levels)

  function locate(crossing: number): Spot {
    const at = crossing >> 1
    const isUpright = crossing & 1
    const from = levels[at]!
    const share = from / (from - levels[at + (isUpright ? RELIEF_SIZE : 1)]!)
    const column = at % RELIEF_SIZE
    const row = floor(at / RELIEF_SIZE)

    return {
      x: toPlace(isUpright ? column : column + share),
      y: toPlace(isUpright ? row + share : row),
    }
  }

  const loops: Loop[] = []
  let lap = 0

  while (next.size) {
    const [start] = next.keys()
    const points: Spot[] = []
    let at = start!

    while (next.has(at)) {
      const to = next.get(at)!
      next.delete(at)
      points.push(locate(at))
      at = to
    }

    // Patterns along the outline do not meet where it closes, so that place is at the bottom.
    let lowest = 0

    for (const [i, point] of points.entries()) {
      if (point.y > points[lowest]!.y) {
        lowest = i
      }
    }

    const turned = [...points.slice(lowest), ...points.slice(0, lowest)]
    const laps = new Float64Array(turned.length + 1)

    for (const [i, from] of turned.entries()) {
      const to = turned[(i + 1) % turned.length]!
      laps[i] = lap
      lap += hypot(to.x - from.x, to.y - from.y)
    }

    laps[turned.length] = lap
    loops.push({
      points: turned,
      laps,
    })
  }

  return loops
}

function toSegments(loops: readonly Loop[]): Segments {
  const count = loops.reduce((sum, { points }) => sum + points.length, 0)
  const ends = new Float64Array(count * 4)
  const laps = new Float64Array(count * 2)
  const owners = new Int32Array(count)
  let i = 0

  for (const [owner, loop] of loops.entries()) {
    for (const [n, from] of loop.points.entries()) {
      const to = loop.points[(n + 1) % loop.points.length]!
      ends.set([from.x, from.y, to.x, to.y], i * 4)
      laps.set([loop.laps[n]!, loop.laps[n + 1]!], i * 2)
      owners[i] = owner
      i++
    }
  }

  return {
    ends,
    laps,
    loops: owners,
    count,
  }
}

/**
 * Pass the closest of some things on from cell to cell. `nearest` holds the number of one for the cells
 * beside it and -1 elsewhere, and `measure` tells how far a cell is from a thing.
 */
function* spread(
  nearest: Int32Array,
  measure: (column: number, row: number, thing: number) => number,
  isOpen: (from: number, to: number) => boolean,
): Work<Float32Array> {
  const distances = new Float32Array(CELLS).fill(Infinity)

  for (let at = 0; at < CELLS; at++) {
    if (nearest[at]! >= 0) {
      distances[at] = measure(at % RELIEF_SIZE, floor(at / RELIEF_SIZE), nearest[at]!)
    }
  }

  for (const direction of [1, -1, 1, -1]) {
    yield

    for (let step = 0; step < CELLS; step++) {
      const at = direction > 0 ? step : CELLS - 1 - step
      const column = at % RELIEF_SIZE
      const row = floor(at / RELIEF_SIZE)

      for (const [dx, dy] of BEFORE) {
        const x = column + dx * direction
        const y = row + dy * direction

        if (x < 0 || y < 0 || x >= RELIEF_SIZE || y >= RELIEF_SIZE) {
          continue
        }

        const beside = y * RELIEF_SIZE + x
        const thing = nearest[beside]!

        if (thing >= 0 && thing !== nearest[at] && isOpen(beside, at)) {
          const distance = measure(column, row, thing)

          if (distance < distances[at]!) {
            distances[at] = distance
            nearest[at] = thing
          }
        }
      }
    }
  }

  return distances
}

/** Share of a segment at which it is closest to a place. */
function projectOn(ends: Float64Array, segment: number, x: number, y: number) {
  const ax = ends[segment * 4]!
  const ay = ends[segment * 4 + 1]!
  const ex = ends[segment * 4 + 2]! - ax
  const ey = ends[segment * 4 + 3]! - ay

  return max(0, min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)))
}

/** Find the closest segment for every cell. */
function* measureOutline({
  ends,
  count,
}: Segments): Work<{ nearest: Int32Array; distances: Float32Array }> {
  const nearest = new Int32Array(CELLS).fill(-1)

  for (let i = 0; i < count; i++) {
    const column = floor(toCell((ends[i * 4]! + ends[i * 4 + 2]!) / 2))
    const row = floor(toCell((ends[i * 4 + 1]! + ends[i * 4 + 3]!) / 2))

    for (const at of [0, 1, RELIEF_SIZE, RELIEF_SIZE + 1]) {
      nearest[row * RELIEF_SIZE + column + at] = i
    }
  }

  function measure(column: number, row: number, i: number) {
    const x = toPlace(column)
    const y = toPlace(row)
    const share = projectOn(ends, i, x, y)
    const ax = ends[i * 4]!
    const ay = ends[i * 4 + 1]!

    return hypot(x - ax - (ends[i * 4 + 2]! - ax) * share, y - ay - (ends[i * 4 + 3]! - ay) * share)
  }

  const distances = yield* spread(nearest, measure, () => true)

  return { nearest, distances }
}

/** Distance from every cell to the edge of its piece. */
function* measurePieces(pieces: Uint8Array): Work<Float32Array> {
  const nearest = new Int32Array(CELLS).fill(-1)

  for (let at = 0; at < CELLS; at++) {
    if (pieces[at]) {
      for (const step of [1, -1, RELIEF_SIZE, -RELIEF_SIZE]) {
        if (pieces[at + step] !== pieces[at]) {
          nearest[at] = at + step
        }
      }
    }
  }

  return yield* spread(
    nearest,
    (column, row, thing) =>
      (hypot(column - (thing % RELIEF_SIZE), row - floor(thing / RELIEF_SIZE)) - 0.5) * CELL,
    (from, to) => pieces[from] === pieces[to],
  )
}

/** Half of the width of a piece around every cell: the radius of the largest disc that covers it. */
function measureGirths(pieces: Uint8Array, depths: Float32Array): Float32Array {
  const girths = new Float32Array(CELLS)
  const middles: number[] = []

  for (let at = 0; at < CELLS; at++) {
    if (!pieces[at]) {
      continue
    }

    const own = depths[at]!
    girths[at] = own

    // Cells on a slope have a neighbor that is a whole step deeper.
    const isMiddle = [1, -1, RELIEF_SIZE, -RELIEF_SIZE].every(
      (step) => pieces[at + step] !== pieces[at] || depths[at + step]! - own < CELL * 0.72,
    )

    if (isMiddle) {
      middles.push(at)
    }
  }

  for (const middle of middles) {
    const radius = depths[middle]!

    // A little more, or some cells at the edge would lie between all discs.
    const wide = radius / CELL + 1.5
    const reach = floor(wide)
    const column = middle % RELIEF_SIZE
    const row = floor(middle / RELIEF_SIZE)

    for (let y = -reach; y <= reach; y++) {
      const half = floor(sqrt(wide * wide - y * y))
      const start = (row + y) * RELIEF_SIZE + column

      for (let at = start - half; at <= start + half; at++) {
        if (girths[at]! < radius && pieces[at] === pieces[middle]) {
          girths[at] = radius
        }
      }
    }
  }

  return girths
}

/** Room for tufts along the outline: 1 on a bulge, and 0 in a narrow corner and where a loop closes. */
function measureRoom(loops: readonly Loop[], girthAt: (point: Spot) => number): Float32Array {
  return Float32Array.from(
    loops.flatMap(({ points, laps }) => {
      const count = points.length
      const start = laps[0]!
      const total = laps[count]! - start
      const bend = min(BEND, total / 5)

      function follow(way: number): Spot {
        const target = start + (((way % total) + total) % total)
        let low = 0
        let high = count - 1

        while (low < high) {
          const middle = (low + high + 1) >> 1

          if (laps[middle]! <= target) {
            low = middle
          } else {
            high = middle - 1
          }
        }

        const from = points[low]!
        const to = points[(low + 1) % count]!
        const share = (target - laps[low]!) / (laps[low + 1]! - laps[low]! || 1)

        return {
          x: from.x + (to.x - from.x) * share,
          y: from.y + (to.y - from.y) * share,
        }
      }

      return points.map((point, i) => {
        const way = laps[i]! - start
        const before = follow(way - bend)
        const after = follow(way + bend)
        const dx = after.x - before.x
        const dy = after.y - before.y

        // How far the place lies behind the line between its neighbors.
        const dent =
          (dx * (point.y - before.y) - dy * (point.x - before.x)) / (hypot(dx, dy) || 1) / (bend / BEND)
        const seam = min(way, total - way)

        return (
          (1 - min(max((dent - 0.008) / 0.04, 0), 1)) *
          min(max((girthAt(point) - 0.02) / 0.22, 0.12), 1) *
          min(seam / 0.08, 1)
        )
      })
    }),
  )
}

/** Tell the pieces that differ in color apart. */
function listDyes(layers: readonly Layer[]) {
  const dyes: Dye[] = []
  const numbers = layers.map(({ paint, tone }) => {
    const known = dyes.findIndex((dye) => dye.paint === paint && dye.tone === tone)

    return known < 0 ? dyes.push({ paint, tone }) - 1 : known
  })

  return { dyes, numbers }
}

/** Find out exactly where one piece ends and the next one begins. */
function measureSeams(
  layers: readonly Layer[],
  { pieces }: Grid,
  { x: middleX, y: middleY, scale }: Mapping,
): Pick<Relief, 'seams' | 'crossings'> {
  const seams = new Float32Array(CELLS).fill(SEAM_REACH)
  const crossings = new Map<number, number>()
  const own = createGlimpse()
  const other = createGlimpse()

  function isFront(piece: number, beside: number, column: number, row: number) {
    const x = middleX + toPlace(column) / scale
    const y = middleY - toPlace(row) / scale
    layers[piece - 1]!.solid.look(x, y, own)

    if (own.edge <= 0) {
      return false
    }

    layers[beside - 1]!.solid.look(x, y, other)

    return other.edge <= 0 || own.z >= other.z
  }

  /** Share of the way to the next cell at which the piece changes. */
  function cross(at: number, isDown: number) {
    const beside = pieces[at + (isDown ? RELIEF_SIZE : 1)]!
    const column = at % RELIEF_SIZE
    const row = floor(at / RELIEF_SIZE)
    let low = 0
    let high = 1

    for (let pass = 0; pass < 5; pass++) {
      const middle = (low + high) / 2

      if (isFront(pieces[at]!, beside, column + (isDown ? 0 : middle), row + (isDown ? middle : 0))) {
        low = middle
      } else {
        high = middle
      }
    }

    return (low + high) / 2
  }

  for (let at = 0; at < CELLS - RELIEF_SIZE; at++) {
    for (const isDown of [0, 1]) {
      const beside = pieces[at + (isDown ? RELIEF_SIZE : 1)]!

      if (pieces[at] && beside && beside !== pieces[at]) {
        crossings.set(at * 2 + isDown, cross(at, isDown))
      }
    }
  }

  const near = new Map<number, { across: number; down: number }>()

  function meet(at: number, isDown: number, distance: number) {
    const known = near.get(at) ?? { across: Infinity, down: Infinity }
    near.set(at, known)

    if (isDown) {
      known.down = min(known.down, max(distance, 0.02))
    } else {
      known.across = min(known.across, max(distance, 0.02))
    }
  }

  for (const [way, share] of crossings) {
    const at = way >> 1
    const isDown = way & 1
    meet(at, isDown, share)
    meet(at + (isDown ? RELIEF_SIZE : 1), isDown, 1 - share)
  }

  for (const [at, { across, down }] of near) {
    seams[at] = 1 / hypot(1 / across, 1 / down)
  }

  for (const at of near.keys()) {
    for (const step of [1, -1, RELIEF_SIZE, -RELIEF_SIZE]) {
      seams[at + step] = min(seams[at + step]!, seams[at]! + 1)
    }
  }

  return { seams, crossings }
}

/** Number the pieces so that a number tells the dye, and two pieces that touch have different ones. */
function numberPatches({ pieces }: Grid, crossings: Relief['crossings'], numbers: readonly number[]) {
  const touching = numbers.map(() => new Set<number>())

  for (const way of crossings.keys()) {
    const one = pieces[way >> 1]! - 1
    const two = pieces[(way >> 1) + (way & 1 ? RELIEF_SIZE : 1)]! - 1
    touching[max(one, two)]!.add(min(one, two))
  }

  const patches: number[] = []

  for (const [piece, dye] of numbers.entries()) {
    const taken = new Set([...touching[piece]!].map((other) => patches[other]!))
    const free = Array.from({ length: PATCHES }, (_, i) => dye * PATCHES + i).filter((n) => !taken.has(n))
    patches.push(free[0] ?? dye * PATCHES)
  }

  return patches
}

/** Look at a drawing in clay from the front. */
function createRelief(clay: Pick<Sculpture, 'layers' | 'marks'>, mapping: Mapping): Relief {
  return finish(createReliefSlowly(clay, mapping))
}

/** Look at a drawing in clay from the front, with many pauses. */
function* createReliefSlowly(
  { layers, marks }: Pick<Sculpture, 'layers' | 'marks'>,
  mapping: Mapping,
): Work<Relief> {
  const grid = yield* rasterize(layers, mapping)
  const { pieces, front, levels } = grid
  yield* pressMarks(grid, marks, mapping)
  yield
  const loops = traceLoops(levels)
  const segments = toSegments(loops)
  const { ends, laps } = segments
  const last = loops.at(-1)
  const length = last?.laps[last.points.length] ?? 0
  yield
  const { nearest, distances } = yield* measureOutline(segments)
  const depths = yield* measurePieces(pieces)
  yield
  const girths = measureGirths(pieces, depths)
  yield
  const { dyes, numbers } = listDyes(layers)
  const { seams, crossings } = measureSeams(layers, grid, mapping)
  const patches = numberPatches(grid, crossings, numbers)
  yield

  /** The closest cell with clay beside a point of the outline. */
  function findClay({ x, y }: Spot) {
    const column = floor(toCell(x))
    const row = floor(toCell(y))
    let best = row * RELIEF_SIZE + column
    let least = Infinity

    for (const at of [0, 1, RELIEF_SIZE, RELIEF_SIZE + 1]) {
      const cell = row * RELIEF_SIZE + column + at
      const distance = hypot(toPlace(column + (at % RELIEF_SIZE)) - x, toPlace(row + (at >> 8)) - y)

      if (pieces[cell] && distance < least) {
        least = distance
        best = cell
      }
    }

    return best
  }

  const owners = Int32Array.from(loops.flatMap(({ points }) => points.map(findClay)))
  let n = 0
  const rooms = measureRoom(loops, () => girths[owners[n++]!]!)
  const form = new Float32Array(CELLS * 4)
  const lap = new Float32Array(CELLS * 4)
  const tints = new Uint8Array(CELLS)
  let area = 0
  yield

  for (let at = 0; at < CELLS; at++) {
    const segment = nearest[at]!
    const x = toPlace(at % RELIEF_SIZE)
    const y = toPlace(floor(at / RELIEF_SIZE))
    const share = projectOn(ends, segment, x, y)
    const start = laps[segment * 2]!
    const turn = ((start + (laps[segment * 2 + 1]! - start) * share) / length) * TAU
    const distance = distances[at]!
    const piece = pieces[at] || pieces[owners[segment]!]!
    tints[at] = numbers[piece - 1]!

    if (pieces[at]) {
      form.set([-distance, front[at * 4]!, front[at * 4 + 1]!, front[at * 4 + 2]!], at * 4)
      area += CELL * CELL
    } else {
      // Beside the clay, everything faces away from the closest point of the outline.
      const ax = ends[segment * 4]!
      const ay = ends[segment * 4 + 1]!
      const ex = ends[segment * 4 + 2]! - ax
      const ey = ends[segment * 4 + 3]! - ay
      const size = hypot(ex, ey) || 1
      const blend = min(distance / CELL, 1)
      const nx = ((x - ax - ex * share) / (distance || 1)) * blend + (ey / size) * (1 - blend)
      const ny = ((y - ay - ey * share) / (distance || 1)) * blend - (ex / size) * (1 - blend)
      const long = hypot(nx, ny) || 1
      form.set([distance, 0, nx / long, ny / long], at * 4)
    }

    const seam = min(seams[at]! / SEAM_REACH, 0.98)
    lap.set([Math.cos(turn), Math.sin(turn), rooms[segment]!, patches[piece - 1]! + seam / 2], at * 4)
  }

  // Halfway between two parts of the outline, tufts of both would mix.
  for (let at = 0; at < CELLS - RELIEF_SIZE; at++) {
    for (const beside of [at + 1, at + RELIEF_SIZE]) {
      const away = hypot(lap[beside * 4]! - lap[at * 4]!, lap[beside * 4 + 1]! - lap[at * 4 + 1]!)

      if (away * (length / TAU) > 0.12) {
        lap[at * 4 + 2] = 0
        lap[beside * 4 + 2] = 0
      }
    }
  }

  return {
    form,
    lap,
    pieces,
    seams,
    crossings,
    depths,
    girths,
    tints,
    dyes,
    loops,
    length,
    area,
  }
}

export {
  CELL,
  PATCHES,
  RELIEF_REACH,
  RELIEF_SIZE,
  SEAM_REACH,
  createRelief,
  createReliefSlowly,
  toCell,
  toPlace,
  traceLoops,
}
export type { Dye, Loop, Mapping, Relief, Spot }
