// The rules for drawn lines come from claydoodle.js, mend.js and recipe.js of claymation by Narinthon
// Yangngam (MIT). See THIRD_PARTY_NOTICES.md.

/** Place on the paper as x and y. One unit is about as wide as a small drawing, and y points up. */
type Place = readonly [number, number]

/** Left, bottom, right and top. */
type Box = readonly [number, number, number, number]

/** Smallest number that a place of a saved drawing can hold. */
const LOW = -4

/** Distance between the smallest and the largest number of a place. */
const SPAN = 9

/** Steps between them. */
const STEPS = 4095

/** Most points of one line. */
const MOST_POINTS = 200

function boxOf(points: readonly Place[]): Box {
  let left = Infinity
  let bottom = Infinity
  let right = -Infinity
  let top = -Infinity

  for (const [x, y] of points) {
    left = Math.min(left, x)
    bottom = Math.min(bottom, y)
    right = Math.max(right, x)
    top = Math.max(top, y)
  }

  return [left, bottom, right, top]
}

/** The longer side of the box around some points. */
function sizeOf(points: readonly Place[]) {
  const [left, bottom, right, top] = boxOf(points)

  return Math.max(right - left, top - bottom)
}

function lengthOf(points: readonly Place[]) {
  let length = 0

  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1]!
    const [bx, by] = points[i]!
    length += Math.hypot(bx - ax, by - ay)
  }

  return length
}

function areaOf(points: readonly Place[]) {
  let sum = 0

  for (const [i, [x, y]] of points.entries()) {
    const [u, v] = points[(i + 1) % points.length]!
    sum += x * v - u * y
  }

  return Math.abs(sum) / 2
}

/** Whether a closed line goes around a place. */
function holdsPoint(line: readonly Place[], [x, y]: Place) {
  let odd = false

  for (let i = 0, k = line.length - 1; i < line.length; k = i++) {
    const [ax, ay] = line[i]!
    const [bx, by] = line[k]!

    if (ay > y !== by > y && x < ax + ((y - ay) * (bx - ax)) / (by - ay)) {
      odd = !odd
    }
  }

  return odd
}

/** Distance from a place to the closest part of a line. */
function distanceTo(line: readonly Place[], [x, y]: Place) {
  let best = Infinity

  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1]!
    const [bx, by] = line[i]!
    const ex = bx - ax
    const ey = by - ay
    const share = Math.min(1, Math.max(0, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)))
    best = Math.min(best, Math.hypot(x - ax - ex * share, y - ay - ey * share))
  }

  return best
}

/** Even out the spacing of a line and take the tremble of the hand off, but keep its corners. */
function tidy(points: readonly Place[], step: number): Place[] {
  const line = [points[0]!]
  let left = step

  for (let i = 1; i < points.length; i++) {
    let [ax, ay] = points[i - 1]!
    const [bx, by] = points[i]!
    let length = Math.hypot(bx - ax, by - ay)

    while (length >= left) {
      const share = left / length
      ax += (bx - ax) * share
      ay += (by - ay) * share
      line.push([ax, ay])
      length -= left
      left = step
    }

    left -= length
  }

  line.push(points.at(-1)!)

  for (let pass = 0; pass < 5; pass++) {
    // Each point sees the one before it in its new place.
    for (let i = 1; i < line.length - 1; i++) {
      const [ax, ay] = line[i - 1]!
      const [bx, by] = line[i]!
      const [cx, cy] = line[i + 1]!
      line[i] = [bx * 0.5 + (ax + cx) * 0.25, by * 0.5 + (ay + cy) * 0.25]
    }
  }

  return line
}

/**
 * Whether a line means a thing rather than a stroke. People rarely close a shape exactly: a gap of up to
 * a third of its size is fine as long as the line goes around something.
 */
function isClosed(points: readonly Place[]) {
  const [left, bottom, right, top] = boxOf(points)
  const width = right - left
  const height = top - bottom
  const size = Math.hypot(width, height)
  const [ax, ay] = points[0]!
  const [bx, by] = points.at(-1)!
  const gap = Math.hypot(ax - bx, ay - by)
  const area = areaOf(points)

  // Four fifths of a circle are a child's circle.
  if (gap < Math.min(width, height) * 0.8 && area > width * height * 0.56) {
    return true
  }

  return gap < size * 0.34 && area > size * size * 0.06
}

/** Turn a number of a place into a step from 0 to 4095. */
function toStep(value: number) {
  return Math.round(Math.max(0, Math.min(1, (value - LOW) / SPAN)) * STEPS)
}

function fromStep(step: number) {
  return (step / STEPS) * SPAN + LOW
}

/**
 * Describe a line with fewer points, after Ramer, Douglas and Peucker. The points take the exact places
 * that a saved drawing can hold, so that it looks the same when it is opened again.
 */
function simplify(points: readonly Place[], tolerance = 0.007): Place[] {
  const keep = new Uint8Array(points.length)
  keep[0] = 1
  keep[points.length - 1] = 1
  const todo: [number, number][] = [[0, points.length - 1]]

  while (todo.length > 0) {
    const [from, to] = todo.pop()!
    const [ax, ay] = points[from]!
    const [bx, by] = points[to]!
    const dx = bx - ax
    const dy = by - ay
    const length = Math.hypot(dx, dy)
    let far = tolerance
    let at = -1

    for (let i = from + 1; i < to; i++) {
      const [x, y] = points[i]!
      const ex = x - ax
      const ey = y - ay
      const distance = length < 1e-6 ? Math.hypot(ex, ey) : Math.abs(ex * dy - ey * dx) / length

      if (distance > far) {
        far = distance
        at = i
      }
    }

    if (at > 0) {
      keep[at] = 1
      todo.push([from, at], [at, to])
    }
  }

  const line = points.filter((_, i) => keep[i])

  return line.length > MOST_POINTS
    ? simplify(points, tolerance * 1.6)
    : line.map(([x, y]) => [fromStep(toStep(x)), fromStep(toStep(y))])
}

export {
  areaOf,
  boxOf,
  distanceTo,
  fromStep,
  holdsPoint,
  isClosed,
  lengthOf,
  simplify,
  sizeOf,
  tidy,
  toStep,
}
export type { Box, Place }
