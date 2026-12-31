// Ported from claydoodle.js of claymation by Narinthon Yangngam (MIT). See THIRD_PARTY_NOTICES.md.

import { isPlain } from './crayons.js'
import { heightOf } from './lumps.js'
import { STICKERS } from './stickers.js'
import { areaOf, boxOf } from './strokes.js'
import type { Cushion, Lump } from './lumps.js'
import type { StickerStep } from './recipe.js'
import type { StickerShape } from './stickers.js'
import type { Swell } from './swell.js'

/** Round place on the clay. */
interface Spot {
  x: number
  y: number
  r: number
}

/** One eye of a drawing. */
interface DrawnEye extends Spot {
  /** Radius of the white around it. The eye only moves inside of that. */
  white?: number
}

/** Where the face of a drawing is. */
interface FacePlan {
  /** The lump that carries it. */
  on: Lump
  /** Point between the eyes. */
  x: number
  y: number
  /** Radius of an eye. */
  r: number
  /** Eyes from left to right as they were drawn. There are none when the place was found for them. */
  eyes: readonly DrawnEye[]
  /** Distance of each eye from the middle, in radii. Drawn eyes have their own places. */
  apart: number
  /** Lumps that are gone: dots that turned into eyes, and a mouth that a sticker replaces. */
  hidden: readonly Lump[]
}

/** What was drawn onto a lump that could be a face. */
interface DrawnFace {
  on: Lump
  eyes?: DrawnEye[]
  /** Lumps that the eyes take the place of. */
  hidden?: Lump[]
  mouth?: Mouth
  /** Lumps that the face should not cover. */
  taken: Lump[]
}

/** Round lump on a face. */
interface Dot extends Spot {
  lump: Cushion
}

/** Middle and half sizes of a mouth. */
interface Mouth {
  x: number
  y: number
  w: number
  h: number
  /** The line that is one. A mouth from the sticker box has none. */
  lump?: Lump
}

const { abs, hypot, max, min, sqrt } = Math

function clamp(value: number, low: number, high: number) {
  return max(low, min(high, value))
}

/** Find a head on a neck: a lump high up that something clearly thinner joins to the rest. */
function findHead(shape: Swell): Spot | null {
  const { u, columns, rows, cell, x0, y0 } = shape
  const [, bottom, , top] = shape.bounds

  function isPeak(at: number, height: number) {
    for (let b = -3; b <= 3; b++) {
      for (let a = -3; a <= 3; a++) {
        if (u[at + a + columns * b]! > height) {
          return false
        }
      }
    }

    return true
  }

  // Spread over clay that is at least half as deep and look for anything deeper.
  function isApart(at: number, height: number) {
    const seen = new Set([at])
    const todo = [at]

    while (todo.length > 0) {
      const from = todo.pop()!

      for (const next of [from - 1, from + 1, from - columns, from + columns]) {
        if (u[next]! > height * 0.55 && !seen.has(next)) {
          if (u[next]! > height * 1.02) {
            return false
          }

          seen.add(next)
          todo.push(next)
        }
      }
    }

    return true
  }

  for (let row = rows - 4; y0 + row * cell > bottom + (top - bottom) * 0.55; row -= 2) {
    for (let column = 3; column < columns - 3; column += 2) {
      const at = column + columns * row
      const height = u[at]!

      if (
        height >= shape.peak * 0.05 &&
        height < shape.peak * 0.8 &&
        isPeak(at, height) &&
        isApart(at, height)
      ) {
        return {
          x: x0 + column * cell,
          y: y0 + row * cell + sqrt(height) * 0.12,
          r: sqrt(height),
        }
      }
    }
  }

  return null
}

/**
 * Something long seen from the side, like a fish or a whale, narrows before its tail. Its face belongs
 * at the other end. Returns how far along, or null for a shape that does not say which end is which.
 */
function findNose({ u, columns, rows, cell, x0, bounds }: Swell) {
  const [left, bottom, right, top] = bounds

  if (right - left < 1.3 * (top - bottom)) {
    return null
  }

  const thick = Array.from({ length: columns }, (_, column) => {
    let most = 0

    for (let row = 0; row < rows; row++) {
      most = max(most, u[column + columns * row]!)
    }

    return sqrt(most)
  })
  const fattest = thick.indexOf(max(...thick))

  function hasTail(way: number) {
    let low = thick[fattest]!

    for (let i = fattest; i >= 0 && i < columns; i += way) {
      if (thick[i]! > low * 1.12 + 0.01) {
        return true
      }

      if (thick[i]! > 0) {
        low = min(low, thick[i]!)
      }
    }

    return false
  }

  const isLeft = hasTail(-1)

  if (isLeft === hasTail(1)) {
    return null
  }

  const way = isLeft ? 1 : -1
  let i = fattest

  while (thick[i + way]! > thick[fattest]! * 0.66) {
    i += way
  }

  return x0 + i * cell
}

/** Whether both sides are about the same, as on a heart or a house. The face belongs in the middle then. */
function isEven({ u, columns, rows, cell, x0, bounds }: Swell) {
  const middle = (bounds[0] + bounds[2]) / 2
  let same = 0
  let all = 0

  for (let row = 1; row < rows; row += 2) {
    for (let column = 0; column < columns; column += 2) {
      if (u[column + columns * row]! <= 0) {
        continue
      }

      const other = Math.round((2 * (middle - x0)) / cell - column)
      all++

      if (other >= 0 && other < columns && u[other + columns * row]! > 0) {
        same++
      }
    }
  }

  return same > all * 0.9
}

/** Find a place for a face: the head, or a place high up where the clay is thick enough for two eyes. */
function findFace(shape: Swell, isTaken: (spot: Spot) => boolean = () => false): Spot | null {
  const { u, columns, rows, cell, x0, y0 } = shape
  const [left, bottom, right, top] = shape.bounds
  const thick = sqrt(shape.peak)
  const middle = (left + right) / 2
  const nose = findNose(shape)
  const even = isEven(shape)
  const pull = even ? 4 : 0.22
  const head = findHead(shape)

  if (head && !isTaken(head) && !(even && abs(head.x - middle) > (right - left) * 0.12)) {
    return head
  }

  let best: Spot | null = null
  let most = -Infinity

  for (let row = 2; row < rows - 2; row += 2) {
    for (let column = 2; column < columns - 2; column += 2) {
      const height = u[column + columns * row]!

      if (height <= 0) {
        continue
      }

      // Each side needs room for an eye.
      const reach = Math.round((sqrt(height) * 0.5) / cell)
      const before = u[clamp(column - reach, 0, columns - 1) + columns * row]!
      const after = u[clamp(column + reach, 0, columns - 1) + columns * row]!
      const spot = {
        x: x0 + column * cell,
        y: y0 + row * cell,
        r: sqrt(max(0, min(height, 1.6 * before, 1.6 * after))),
      }
      const score =
        min(spot.r, thick * 0.8) / thick +
        (1.35 * (spot.y - bottom)) / (top - bottom) -
        (pull * abs(spot.x - middle)) / (right - left) -
        (nose === null ? 0 : (1.6 * abs(spot.x - nose)) / (right - left))

      if (score > most && !isTaken(spot)) {
        best = spot
        most = score
      }
    }
  }

  return best
}

/** Share of the line of a lump that lies on another one. */
function shareOn(lump: Lump, on: Lump) {
  const held = lump.trace.filter(([x, y]) => on.kind === 'cushion' && on.surface(x, y) > 0)

  return held.length / lump.trace.length
}

/** Whether a lump lies on another one, also with others in between. */
function sitsOn(lump: Lump, on: Lump) {
  for (let next = lump.on; next; next = next.on) {
    if (next === on) {
      return true
    }
  }

  return false
}

/** How much of its box a line goes around. */
function fullness(lump: Cushion) {
  const [left, bottom, right, top] = lump.swell.bounds

  return areaOf(lump.trace) / ((right - left) * (top - bottom))
}

function readMouth(lump: Lump): Required<Mouth> {
  const [left, bottom, right, top] = boxOf(lump.trace)

  return {
    lump,
    x: (left + right) / 2,
    y: (bottom + top) / 2,
    w: (right - left) / 2,
    h: (top - bottom) / 2,
  }
}

function isInside(inner: Spot, outer: Spot) {
  return hypot(inner.x - outer.x, inner.y - outer.y) + inner.r < outer.r * 1.1
}

/** Read the round lumps of a list that are small enough for eyes. */
function readDots(lumps: readonly Lump[], size: number) {
  return lumps.flatMap((lump): Dot[] => {
    if (lump.kind !== 'cushion') {
      return []
    }

    const [left, bottom, right, top] = lump.swell.bounds
    const width = right - left
    const height = top - bottom
    const r = max(width, height) / 2

    return r < size * 0.3 && width < height * 1.7 && height < width * 1.7
      ? [
          {
            lump,
            x: (left + right) / 2,
            y: (bottom + top) / 2,
            r,
          },
        ]
      : []
  })
}

/** Read the eyes and the mouth that were drawn onto a lump. */
function readFace(on: Lump, lumps: readonly Lump[]): DrawnFace | null {
  const [left, bottom, right, top] = on.kind === 'cushion' ? on.swell.bounds : on.bounds
  const size = max(right - left, top - bottom)
  const put = lumps.filter((lump) => sitsOn(lump, on))
  const dots = readDots(put, size)

  // What lies in a ring is a pupil, perhaps with a glint in it. Two things side by side are nostrils or
  // the holes of a button.
  function within(outer: Dot) {
    const all = dots.filter((dot) => dot !== outer && isInside(dot, outer)).sort((a, b) => b.r - a.r)

    return all.every((dot, i) => !i || isInside(dot, all[i - 1]!)) ? all : []
  }

  const outer = dots.filter((dot) => !dots.some((other) => other !== dot && isInside(dot, other)))

  function isHigh(dot: Dot) {
    return dot.y > bottom + (top - bottom) * 0.5
  }

  function isLevel(a: Dot, b: Dot) {
    return (
      abs(a.y - b.y) < max(size * 0.12, (a.r + b.r) * 0.35) &&
      max(a.r, b.r) < 2.2 * min(a.r, b.r) &&
      abs(a.x - b.x) > (a.r + b.r) * 0.7
    )
  }

  // Big round eyes, the way cartoons have them: two alike, black or white, side by side in the upper
  // part. One of them may hang over the edge of the face. Two that do are ears.
  const hanging = readDots(
    lumps.filter(
      (lump) =>
        lump !== on &&
        lump.kind === 'cushion' &&
        !put.includes(lump) &&
        isPlain(lump.crayon) &&
        shareOn(lump, on) > 0.3,
    ),
    size,
  )
  const many = [...outer, ...hanging]

  function isAlike(a: Dot, b: Dot) {
    return (
      (a.lump.crayon === b.lump.crayon || within(a).length > 0) &&
      isLevel(a, b) &&
      max(a.r, b.r) < 1.7 * min(a.r, b.r) &&
      abs(a.x - b.x) < (a.r + b.r) * 2.2
    )
  }

  const [bold] = many
    .filter((a) => outer.includes(a) || shareOn(a.lump, on) > 0.6)
    .flatMap((a) =>
      many
        .filter(
          (b) =>
            b !== a &&
            isPlain(a.lump.crayon) &&
            isPlain(b.lump.crayon) &&
            min(a.r, b.r) > size * 0.07 &&
            min(a.y, b.y) > bottom + (top - bottom) * 0.42 &&
            isAlike(a, b) &&
            !many.some((c) => c !== a && c !== b && isAlike(a, c) && isAlike(b, c)),
        )
        .map((b) => [a, b] as const),
    )
    .sort((p, q) => q[0].y + q[1].y - p[0].y - p[1].y)

  // A dot in a ring is an eye, however many there are.
  let eyes: Dot[] = outer.filter((dot) => within(dot).length)

  // What is under a bold pair is a muzzle, with a nose or a mouth in it.
  if (
    bold &&
    !eyes.some(
      (dot) => !bold.includes(dot) && dot.y > min(bold[0].y, bold[1].y) - min(bold[0].r, bold[1].r),
    )
  ) {
    eyes = [...bold]
  }

  if (!eyes.length) {
    const small = outer.filter((dot) => dot.r < size * 0.17)
    const pairs = small
      .flatMap((a, i) => small.slice(i + 1).map((b) => [a, b] as const))
      .filter(
        ([a, b]) => isLevel(a, b) && !small.some((c) => c !== a && c !== b && abs(c.y - a.y) < size * 0.1),
      )

    // Black or white dots are eyes wherever they are. Colored ones may be spots: they are eyes only as a
    // pair high up, with no other dot of their color about.
    const black = small.filter((dot) => dot.lump.crayon === 'liquorice')
    const [alone] = black.length === 1 && isHigh(black[0]!) ? black : []
    const [pair] = pairs
      .filter(
        ([a, b]) =>
          (black.includes(a) && black.includes(b)) ||
          (isHigh(a) && isHigh(b) && small.filter((dot) => dot.lump.crayon === a.lump.crayon).length < 3),
      )
      .sort((p, q) => q[0].y + q[0].r - p[0].y - p[0].r)

    // One alone, black and high up, is a head seen from the side.
    eyes = pair && !(alone && alone.y > pair[0].y) ? [...pair] : alone ? [alone] : []
  }

  if (!eyes.length) {
    return null
  }

  eyes = [...eyes].sort((a, b) => a.x - b.x)
  const low = min(...eyes.map((dot) => dot.y))
  const middle = eyes.reduce((sum, dot) => sum + dot.x, 0) / eyes.length
  const drawn = eyes.map((dot) => readEye(dot, within(dot), size))
  const hidden = eyes.flatMap((dot, i) => [
    ...(drawn[i]!.white ? [] : [dot.lump]),
    ...lumps.filter((lump) => sitsOn(lump, dot.lump)),
  ])
  const rest = put.filter((lump) => !hidden.includes(lump) && !eyes.some((dot) => dot.lump === lump))
  const reach = eyes.length > 1 ? eyes.at(-1)!.x - eyes[0]!.x : size * 0.35
  const [mouth] = rest
    .map(readMouth)
    .filter((each) => each.y + each.h * 0.5 < low && each.w > each.h * 0.7 && abs(each.x - middle) < reach)
    .sort((a, b) => b.w - a.w)

  return {
    on,
    eyes: drawn,
    hidden,
    taken: rest,
    ...(mouth && { mouth }),
  }
}

/**
 * Turn a dot into an eye. The white of a cartoon eye stays, and its pupil becomes the eye that moves. A
 * dark ring would hide the eye, so that takes its place.
 */
function readEye({ lump, x, y, r }: Dot, inner: readonly Dot[], size: number): DrawnEye {
  const pupil = inner.find((dot) => dot.r < r * 0.8) ?? inner[0]

  if (lump.crayon !== 'liquorice' && r > size * 0.07 && (pupil || lump.crayon === 'bone')) {
    return {
      x: pupil?.x ?? x,
      y: pupil?.y ?? y,
      r: clamp(pupil?.r ?? r * 0.55, r * 0.45, r * 0.72),
      white: r,
    }
  }

  return { x, y, r }
}

/**
 * Find the head of somebody whose body was drawn first: a round thing of its own, up at one end. Two or
 * three alike are ears or petals.
 */
function findHeadLump(body: Cushion, lumps: readonly Lump[]) {
  const [a, b, c, d] = body.swell.bounds
  const heads = lumps.filter((lump): lump is Cushion => {
    if (lump === body || lump.kind !== 'cushion' || lump.on) {
      return false
    }

    const [left, bottom, right, top] = lump.swell.bounds
    const width = right - left
    const height = top - bottom
    const room = (c - a) * (d - b)

    return (
      (bottom + top) / 2 > b + (d - b) * 0.62 &&
      width < height * 1.8 &&
      height < width * 1.8 &&
      width * height > room * 0.12 &&
      width * height < room * 1.2 &&
      areaOf(lump.trace) > width * height * 0.5
    )
  })

  return heads.length === 1 ? heads[0] : undefined
}

/** Hair that was drawn first is the body, but the face goes on what is under it. */
function findUnderHair(body: Cushion, lumps: readonly Lump[]) {
  if (fullness(body) > 0.5) {
    return undefined
  }

  return lumps
    .filter(
      (lump): lump is Cushion =>
        lump !== body &&
        lump.kind === 'cushion' &&
        !lump.on &&
        fullness(lump) > 0.6 &&
        areaOf(lump.trace) > areaOf(body.trace) &&
        shareOn(body, lump) > 0.15,
    )
    .sort((a, b) => areaOf(b.trace) - areaOf(a.trace))[0]
}

/** What has been drawn on the clay decides about the face. */
function readDrawnFace(first: Lump, lumps: readonly Lump[]): DrawnFace {
  // Somebody made of sticks looks out of the largest shape that is not one.
  const [body] =
    first.kind === 'cushion'
      ? [first]
      : lumps
          .filter((lump): lump is Cushion => lump.kind === 'cushion' && !lump.on)
          .sort((a, b) => areaOf(b.trace) - areaOf(a.trace))

  if (!body) {
    return {
      on: first,
      taken: [],
    }
  }

  const bald = findUnderHair(body, lumps)
  const other = bald ?? findHeadLump(body, lumps)
  const seat = bald ?? body
  const hosts = [
    ...(other ? [other] : []),
    body,
    ...lumps.filter((lump) => lump !== body && lump !== other && lump.kind === 'cushion' && !lump.on),
  ]

  for (const host of hosts) {
    const face = readFace(host, lumps)

    if (!face) {
      continue
    }

    // Eyes across the edge of a face and the hair behind it belong to whichever has more of them.
    const hold = (on: Lump) =>
      face
        .hidden!.filter((lump) => lump.kind === 'cushion')
        .reduce((sum, lump) => sum + shareOn(lump, on), 0)
    const rival = lumps
      .filter(
        (lump) => lump !== host && lump.kind === 'cushion' && !lump.on && hold(lump) > hold(host) * 1.05,
      )
      .map((lump) => readFace(lump, lumps))
      .find((each) => each && each.eyes!.length >= face.eyes!.length)

    return rival ?? face
  }

  // A mouth and no eyes: they go above it. It is wide, low down, and nothing else is like it, for those
  // would be stripes.
  const [left, bottom, right, top] = seat.swell.bounds
  const width = right - left
  const height = top - bottom
  const on = lumps.filter((lump) => lump.on === seat)
  const wide = on.filter((lump) => {
    const [a, b, c, d] = boxOf(lump.trace)

    return c - a > width * 0.2 && c - a > (d - b) * 1.3
  })

  if (wide.length === 1) {
    const [lip] = wide
    const [a, b, c, d] = boxOf(lip!.trace)

    if (
      c - a < width * 0.75 &&
      d < bottom + height * 0.6 &&
      b > bottom + height * 0.15 &&
      abs(a + c - left - right) < width * 0.6
    ) {
      return {
        on: seat,
        mouth: readMouth(lip!),
        taken: on.filter((lump) => lump !== lip),
      }
    }
  }

  return {
    on: other ?? body,
    taken: on,
  }
}

/** Find round things that belong to a sticker on the paper. They are given as x, y and radius. */
function placeSpots({ at, size, turn }: StickerStep, spots: StickerShape['eyes'] = []): Spot[] {
  const cos = Math.cos(turn)
  const sin = Math.sin(turn)

  return spots.map(([x, y, r]) => ({
    x: at[0] + (x * cos - y * sin) * size,
    y: at[1] + (x * sin + y * cos) * size,
    r: r * size,
  }))
}

/** Read the eyes from the sticker box. */
function readStickerEyes(stickers: readonly StickerStep[]) {
  return stickers.flatMap((step) => placeSpots(step, STICKERS[step.sticker].eyes)).sort((a, b) => a.x - b.x)
}

/** How far an eye can look before it leaves the rim of the glasses in front of it. */
function measureRim(stickers: readonly StickerStep[], { x, y }: Spot) {
  return min(
    Infinity,
    ...stickers
      .flatMap((step) => placeSpots(step, STICKERS[step.sticker].rims))
      .map((rim) => rim.r - hypot(rim.x - x, rim.y - y))
      .filter((room) => room > 0),
  )
}

/** Read the mouth from the sticker box that was put on last. */
function readStickerMouth(stickers: readonly StickerStep[]): Mouth | undefined {
  return stickers
    .filter(({ sticker }) => STICKERS[sticker].isMouth)
    .map(({ sticker, at, size }) => ({
      x: at[0],
      y: at[1] + size * STICKERS[sticker].frame[0],
      w: size * 0.5,
      h: size * 0.27,
    }))
    .at(-1)
}

/** Find a place for the eyes on a coil: its higher end, or its peak if it has one. */
function findCoilFace(
  path: readonly (readonly [number, number, number])[],
  radius: number,
  height: number,
) {
  const from = path[0]!
  const to = path.at(-1)!
  const top = path.reduce((best, point) => (point[1] > best[1] ? point : best))
  const hasPeak = top[1] - max(from[1], to[1]) > height * 0.35
  const [x, y] = hasPeak ? top : from[1] >= to[1] ? from : to

  return {
    x,
    y: y + radius * 0.5,
    r: clamp(radius * 0.85, 0.035, 0.17),
    apart: 1.04,
  }
}

/** Find a place for the eyes on a cushion and keep both of them on the clay. */
function findCushionFace(on: Cushion, taken: readonly Lump[], wanted: number) {
  function isCovered(spot: Spot) {
    const e = clamp(spot.r * 0.3, 0.035, 0.17)

    return taken.some(
      ({ bounds: [left, bottom, right, top] }) =>
        right > spot.x - e * 2.2 &&
        left < spot.x + e * 2.2 &&
        top > spot.y - e * 2.5 &&
        bottom < spot.y + e * 1.1,
    )
  }

  const spot = (taken.length ? findFace(on.swell, isCovered) : null) ??
    findFace(on.swell) ?? {
      x: (on.bounds[0] + on.bounds[2]) / 2,
      y: (on.bounds[1] + on.bounds[3]) / 2,
      r: 0.1,
    }
  let { x } = spot
  const { y } = spot
  let r = clamp(spot.r * 0.3, 0.035, 0.17)

  // Room to one side of the eyes at their height.
  const measure = (side: number) =>
    min(
      ...[y - r * 0.4, y, y + r * 0.6].map((row) => {
        let reach = 0

        while (reach < r * 9 && on.surface(x + side * reach, row) > 0) {
          reach += r * 0.12
        }

        return reach
      }),
    )
  const need = r * 2.45
  const before = measure(-1)
  const after = measure(1)

  // Move over when they hang off one side, and shrink if they still would.
  if (before + after < need * 2) {
    x += (after - before) / 2
    r = max(0.03, (r * (before + after)) / (need * 2))
  } else if (before < need) {
    x += need - before
  } else if (after < need) {
    x -= need - after
  }

  let apart = clamp(min(measure(-1), measure(1)) / r - 1.35, 1.04, wanted)

  while (apart > 1.04 && [-1, 1].some((side) => on.surface(x + side * r * (apart + 0.85), y) <= r * 0.5)) {
    apart = max(1.04, apart - 0.14)
  }

  return {
    x,
    y,
    r,
    apart,
  }
}

/** The lump that is in front at a place, or the one that it lies on. */
function findSeat(lumps: readonly Lump[], { x, y }: Spot) {
  let seat: Lump | null = null
  let front = 0

  for (const lump of lumps) {
    const height = heightOf(lump, x, y)

    if (height > 0 && height >= front) {
      front = height
      seat = lump
    }
  }

  while (seat?.on) {
    seat = seat.on
  }

  return seat
}

/** Decide where the eyes of a drawing are. `apart` is how far apart this one likes them, in radii. */
function planFace(
  body: Lump,
  lumps: readonly Lump[],
  stickers: readonly StickerStep[],
  apart: number,
): FacePlan {
  const drawn = readDrawnFace(body, lumps)
  const stuck = readStickerEyes(stickers)
  const said = readStickerMouth(stickers)
  const hidden = [...(drawn.hidden ?? []), ...(said && drawn.mouth?.lump ? [drawn.mouth.lump] : [])]
  const on = (stuck[0] && findSeat(lumps, stuck[0])) ?? drawn.on
  const found =
    on.kind === 'cushion'
      ? findCushionFace(on, stuck.length || drawn.eyes ? [] : drawn.taken, apart)
      : findCoilFace(on.path, on.radius, on.bounds[3] - on.bounds[1])
  const eyes = stuck.length ? stuck : fitEyes(drawn.eyes ?? [], found.r)

  if (eyes.length) {
    return {
      on,
      x: eyes.reduce((sum, eye) => sum + eye.x, 0) / eyes.length,
      y: min(...eyes.map((eye) => eye.y)),
      r: max(...eyes.map((eye) => eye.r)),
      eyes,
      apart: found.apart,
      hidden,
    }
  }

  const place = { ...found }
  const ceiling = on.kind === 'cushion' ? on.swell.bounds[3] : Infinity
  const { r } = place

  if (drawn.mouth && !said) {
    // The eyes go above the mouth, and beside the top of a nose if there is one.
    const { mouth } = drawn
    const noses = drawn.taken
      .map((lump) => boxOf(lump.trace))
      .filter(([left, bottom, right]) => left < mouth.x + r && right > mouth.x - r && bottom > mouth.y)
      .map((nose) => nose[3] + r * 0.7)
    place.x = mouth.x
    place.y = min(max(mouth.y + mouth.h + r * 1.5, ...noses), ceiling - r * 1.2)
    place.apart = min(place.apart, 1.2)
  }

  if (
    said &&
    place.y - r * 1.2 < said.y + said.h &&
    place.y + r * 1.2 > said.y - said.h &&
    abs(said.x - place.x) < said.w + r * 2
  ) {
    place.y = min(said.y + said.h + r * 1.15, ceiling - r * 1.1)
  }

  return {
    ...place,
    on,
    eyes: [],
    hidden,
  }
}

/** Let tiny dots grow a little, but never into each other. `usual` is the radius of eyes on such clay. */
function fitEyes(eyes: readonly DrawnEye[], usual: number): readonly DrawnEye[] {
  if (!eyes.length || eyes.some((eye) => eye.white)) {
    return eyes
  }

  const gap = min(Infinity, ...eyes.slice(1).map((eye, i) => hypot(eye.x - eyes[i]!.x, eye.y - eyes[i]!.y)))
  const most = max(...eyes.map((eye) => eye.r))
  const full = clamp(max(most, min(usual * (eyes.length > 1 ? 0.8 : 1.2), gap * 0.36)), 0.03, gap * 0.52)

  return eyes.map(({ x, y, r }) => ({
    x,
    y,
    r: full * max(0.55, r / most),
  }))
}

export { findFace, measureRim, planFace }
export type { DrawnEye, FacePlan, Spot }
