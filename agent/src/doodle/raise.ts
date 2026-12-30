// The rules for lines that belong together come from draw.js of claymation by Narinthon Yangngam (MIT).
// See THIRD_PARTY_NOTICES.md.

import { contrastOf } from './crayons.js'
import { colorIn, mend } from './mend.js'
import { areaOf, boxOf, distanceTo, isClosed, sizeOf } from './strokes.js'
import type { Crayon } from './crayons.js'
import type { Line } from './mend.js'
import type { Doodle, StrokeStep } from './recipe.js'
import type { Place } from './strokes.js'

/** Line on the paper. */
interface Ink {
  points: readonly Place[]
  crayon: Crayon
  /** Thickness compared with an ordinary line. */
  width: number
}

/** Thickness of an ordinary line on the paper. */
const PEN = 0.075

/** Thickness on the paper of a line with a width. */
function inkWidth(width = 1) {
  return PEN * (width > 1 ? 1 + (width - 1) * 1.7 : width)
}

/** Whether a closed line goes around another one, as far as their boxes tell. */
function holds(outer: Line, inner: Line) {
  if (!outer.closed) {
    return false
  }

  const [x0, y0, x1, y1] = boxOf(outer.points)
  const [u0, v0, u1, v1] = boxOf(inner.points)

  return u0 > x0 && u1 < x1 && v0 > y0 && v1 < y1
}

/** Whether two straight lines cross. */
function crosses(p: Place, q: Place, a: Place, b: Place) {
  function side([ux, uy]: Place, [vx, vy]: Place, [wx, wy]: Place) {
    return (vx - ux) * (wy - uy) - (vy - uy) * (wx - ux)
  }

  return side(p, q, a) * side(p, q, b) < 0 && side(a, b, p) * side(a, b, q) < 0
}

/** Whether two lines meet, or nearly so. */
function isNear(a: Line, b: Line) {
  // Two whole shapes in different colors are two things unless they touch. Fat lines touch from further off.
  const reach = [a, b].reduce(
    (sum, line) => sum + (line.closed ? 0 : Math.max(0, inkWidth(line.width) - PEN) / 2),
    a.closed && b.closed && a.color !== b.color ? 0.06 : 0.15,
  )

  return (
    a.points.some((place) => distanceTo(b.points, place) < reach) ||
    b.points.some((place) => distanceTo(a.points, place) < reach) ||
    holds(a, b) ||
    holds(b, a) ||
    a.points.some(
      (place, i) =>
        i > 0 &&
        b.points.some((other, k) => k > 0 && crosses(a.points[i - 1]!, place, b.points[k - 1]!, other)),
    )
  )
}

/** Sort lines into things that hang together. The lines of each keep the order in which they were drawn. */
function group(lines: readonly Line[]): Line[][] {
  const left = [...lines]
  const groups: Line[][] = []

  while (left.length > 0) {
    const one = [left.shift()!]

    for (let i = 0; i < one.length; i++) {
      for (let k = left.length - 1; k >= 0; k--) {
        if (isNear(one[i]!, left[k]!)) {
          one.push(...left.splice(k, 1))
        }
      }
    }

    groups.push(one)
  }

  // No single line holds the eyes in a face of four lines, but what the lines make together does.
  for (const one of groups.slice()) {
    if (one.length < 2 || !groups.includes(one)) {
      continue
    }

    for (const whole of mend(colorIn(one), asContrast).filter(
      (line) => line.closed && !one.includes(line),
    )) {
      for (const other of groups.filter(
        (each) => each !== one && each.every((line) => holds(whole, line)),
      )) {
        one.push(...groups.splice(groups.indexOf(other), 1)[0]!)
      }
    }
  }

  // The dot of an i belongs to the stroke right under it, however high it was put.
  for (const one of groups.slice()) {
    const [x0, y0, x1, y1] = boxOf(one.flatMap((line) => line.points))
    const middle = (x0 + x1) / 2

    if (one.length > 1 || Math.max(x1 - x0, y1 - y0) > 0.28) {
      continue
    }

    const under = groups.find((other) => {
      if (other === one || other[0]!.color !== one[0]!.color) {
        return false
      }

      const [left, bottom, right, top] = boxOf(other.flatMap((line) => line.points))

      return (
        middle > left - 0.08 &&
        middle < right + 0.08 &&
        right - left < top - bottom &&
        top < y0 &&
        y0 - top < (top - bottom) * 0.8
      )
    })

    if (under) {
      under.push(...one)
      groups.splice(groups.indexOf(one), 1)
    }
  }

  for (const one of groups) {
    one.sort((a, b) => lines.indexOf(a) - lines.indexOf(b))
  }

  return groups
}

function asContrast(color: string) {
  return contrastOf(color as Crayon)
}

/** Whether hair comes down around a face. A head only stands on its body. */
function wraps(hair: Line, face: Line) {
  const [a, b, c, d] = boxOf(hair.points)
  const [x0, y0, x1, y1] = boxOf(face.points)

  return (
    d > y1 &&
    Math.min(d, y1) - Math.max(b, y0) > (d - b) * 0.3 &&
    Math.min(c, x1) - Math.max(a, x0) > (x1 - x0) * 0.6
  )
}

function isHollow({ points }: Line) {
  const [left, bottom, right, top] = boxOf(points)

  return areaOf(points) < (right - left) * (top - bottom) * 0.5
}

/** Whether two closed lines are about as large and as high as each other, side by side, as ears are. */
function isPair(a: Line, b: Line) {
  const [left, bottom, right, top] = boxOf(a.points)
  const [x0, y0, x1, y1] = boxOf(b.points)
  const [size, other] = [sizeOf(a.points), sizeOf(b.points)]
  const width = Math.min(right - left, x1 - x0)

  return (
    Math.max(size, other) < Math.min(size, other) * 1.5 &&
    Math.abs(bottom + top - y0 - y1) < size + other &&
    Math.abs(left + right - x0 - x1) / 2 > width * 0.9
  )
}

/**
 * Pick the line that becomes the body and gets the face: the one under a head of hair, else the middle
 * of a flower, else the highest of the big closed shapes, else the longest line.
 */
function findBody(lines: readonly Line[]) {
  const closed = lines.filter((line) => line.closed)
  const biggest = Math.max(0, ...closed.map((line) => sizeOf(line.points)))
  const heads = closed.filter(
    (line) =>
      sizeOf(line.points) > biggest * 0.45 && !closed.some((other) => other !== line && holds(other, line)),
  )
  const hairy = heads.find((line) =>
    heads.some(
      (hair) =>
        hair !== line &&
        wraps(hair, line) &&
        !lines.some((other) => holds(hair, other)) &&
        (isHollow(hair) || lines.some((other) => holds(line, other))),
    ),
  )
  const middle = heads.find(
    (line) => closed.filter((other) => other !== line && isNear(other, line)).length > 3,
  )

  if (hairy ?? middle) {
    return (hairy ?? middle)!
  }

  if (!heads.length) {
    return lines.reduce((best, line) => (sizeOf(line.points) > sizeOf(best.points) ? line : best))
  }

  const bulk = heads.reduce((best, line) => (sizeOf(line.points) > sizeOf(best.points) ? line : best))
  const [, low, , high] = boxOf(bulk.points)

  // The tail of a fish is as high as the fish, but it is no head.
  const tops = heads.filter((line) => {
    const [, bottom, , top] = boxOf(line.points)

    return line !== bulk && (bottom + top) / 2 > low + (high - low) * 0.78
  })

  // Large ears are no heads either. The original takes the first one for the face.
  return tops
    .filter((line) => !tops.some((other) => other !== line && isPair(line, other)))
    .reduce((best, line) => (boxOf(line.points)[3] > boxOf(best.points)[3] ? line : best), bulk)
}

/** Change colors that would not show. */
function recolor(lines: readonly Line[]): Line[] {
  const colored = lines.map((line) => ({ ...line }))
  const closed = colored.filter((line) => line.closed)

  // A black ring on colored clay with something black in it is an outline: a muzzle and its mouth, an eye
  // and its pupil.
  for (const line of closed) {
    if (
      line.color === 'liquorice' &&
      colored.some((other) => other !== line && other.color === line.color && holds(line, other)) &&
      closed.some((other) => other !== line && other.color !== line.color && holds(other, line))
    ) {
      line.color = 'bone'
    }
  }

  // A mark in the color of the clay under it is pressed on in black, or in bone on black.
  for (const line of colored) {
    const on = line.limb
      ? undefined
      : colored.find((other) => other !== line && other.color === line.color && holds(other, line))

    if (on) {
      line.color = asContrast(on.color)
    }
  }

  return colored
}

/**
 * Turn lines on the paper into a drawing that can be sculpted. Lines that meet become one body, and the
 * largest thing on the paper gets the face.
 */
function raise(lines: readonly Ink[], seed = 1): Doodle {
  const drawn = lines.map(({ points, crayon, width }): Line => ({
    points,
    color: crayon,
    closed: isClosed(points),
    width,
  }))
  const groups = group(drawn)
  const main = groups.reduce((best, one) => {
    const [size, most] = [one, best].map((each) => sizeOf(each.flatMap((line) => line.points)))

    return size! > most! ? one : best
  })
  const parts = mend(colorIn(main), asContrast)
  const at = parts.indexOf(findBody(parts))
  const colored = recolor(parts)
  const body = colored[at]!
  const [left, bottom, right] = boxOf(body.points)
  const x0 = (left + right) / 2
  const rest = [
    ...colored.filter((line) => line !== body),
    ...groups.filter((one) => one !== main).flatMap((one) => recolor(mend(colorIn(one), asContrast))),
  ]

  return {
    seed,
    steps: [body, ...rest].map((line): StrokeStep => ({
      kind: 'stroke',
      points: line === body ? line.points : line.points.map(([x, y]): Place => [x - x0, y - bottom]),
      crayon: line.color as Crayon,
      width: line.closed ? 1 : (line.width ?? 1),
    })),
  }
}

export { inkWidth, raise }
export type { Ink }
