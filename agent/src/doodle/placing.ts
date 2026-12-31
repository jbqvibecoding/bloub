// Ported from claystickers.js of claymation by Narinthon Yangngam (MIT). See THIRD_PARTY_NOTICES.md.

import { STICKERS } from './stickers.js'
import type { Sculpture } from './sculpt.js'
import type { AgentSticker } from './stickers.js'
import type { Box, Place } from './strokes.js'

/** Where a sticker goes in the space of a drawing. */
interface Placing {
  at: Place
  size: number
  /** Turn in radians, counterclockwise. */
  turn: number
}

/** Letters of a row: the first one and the one after the last. */
type Row = readonly [number, number]

/** Height of a row compared with the size of its letters. */
const LEADING = 1.16

/** Width of a hat compared with that of the head. */
const HATS: Partial<Record<AgentSticker, number>> = {
  tophat: 1.45,
  crown: 1.12,
  bunny: 1.05,
  party: 1.3,
}

/** How much a hat leans. */
const LEANING: Partial<Record<AgentSticker, number>> = {
  tophat: -0.1,
  party: 0.12,
}

/** Places on the chest for stars, hearts and flowers, as shares of its width and height. */
const SPOTS = [
  [0.5, 0.27],
  [0.27, 0.3],
  [0.73, 0.3],
  [0.5, 0.5],
  [0.2, 0.52],
  [0.8, 0.52],
  [0.36, 0.13],
  [0.64, 0.13],
  [0.3, 0.8],
  [0.7, 0.8],
  [0.5, 0.88],
] as const

const SIDES = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const

const { abs, ceil, hypot, max, min, round, sqrt } = Math

function clamp(value: number, low: number, high: number) {
  return max(low, min(high, value))
}

function sumUp(values: readonly number[]) {
  return values.reduce((sum, value) => sum + value, 0)
}

/** Width of a letter that is one unit high. */
function widthOf(letter: AgentSticker) {
  const { width = 1 }: { width?: number } = STICKERS[letter]

  return width + 0.02
}

function boundsOf({ body, face, core }: Sculpture): Box {
  return body.kind === 'cushion'
    ? body.swell.bounds
    : face.on.kind === 'cushion'
      ? face.on.swell.bounds
      : core
}

/**
 * Find out where the letters of a word go: on the chest below the face, as large as the clay has room
 * for, in two or three rows if they must. `height` keeps a word where it began.
 */
function spell(clay: Sculpture, letters: readonly AgentSticker[], height?: number): Placing[] {
  const [left, bottom, right, top] = boundsOf(clay)
  const tall = top - bottom
  const mean = sqrt((right - left) * tall)
  const chin = max(bottom + tall * 0.34, min(...clay.eyes.map(({ y, r }) => y - r * 3.1)))
  const most = clamp(mean * 0.34, 0.14, 0.5)
  const widths = letters.map(widthOf)
  const known = new Map<number, Row>()

  /** The longest stretch of clay at a height, and its middle. */
  function measureAcross(y: number): Row {
    const key = round((y / tall) * 60)
    const same = known.get(key)

    if (same) {
      return same
    }

    const step = (right - left) / 80
    let best: Row = [0, 0]
    let from: number | null = null

    for (let x = left; x <= right + step; x += step) {
      if (clay.top(x, y) > 0) {
        from ??= x
      } else if (from !== null) {
        if (x - step - from > best[0]) {
          best = [x - step - from, (from + x - step) / 2]
        }

        from = null
      }
    }

    known.set(key, best)

    return best
  }

  function split(count: number): Row[] {
    const each = ceil(letters.length / count)

    return Array.from({ length: ceil(letters.length / each) }, (_, i) => [
      i * each,
      min(letters.length, (i + 1) * each),
    ])
  }

  function lay(rows: readonly Row[], size: number, y: number, middles: readonly number[]): Placing[] {
    return rows.flatMap(([first, end], i) => {
      const own = widths.slice(first, end)
      let x = middles[i]! - (sumUp(own) * size) / 2

      return own.map((width): Placing => {
        x += width * size

        return {
          at: [x - (width * size) / 2, y + ((rows.length - 1) / 2 - i) * size * LEADING],
          size,
          turn: 0,
        }
      })
    })
  }

  const wanted = height ?? bottom + (chin - bottom) * 0.55

  for (let size = most; size > min(0.11, most * 0.5); size *= 0.9) {
    // Fewer rows are better.
    for (let count = 1; count <= min(3, letters.length); count++) {
      const rows = split(count)
      const half = (rows.length * size * LEADING) / 2
      let best: { y: number; middles: number[] } | null = null

      for (let y = bottom + half + tall * 0.08; y <= chin - half + 0.001; y += tall / 30) {
        const middles = rows.flatMap(([first, end], i) => {
          const level = y + ((rows.length - 1) / 2 - i) * size * LEADING
          const long = sumUp(widths.slice(first, end)) * size
          const [width, middle] = measureAcross(level)
          const fits =
            long <= width * 0.96 &&
            measureAcross(level + size * 0.36)[0] >= long * 0.8 &&
            measureAcross(level - size * 0.36)[0] >= long * 0.8

          return fits ? [middle] : []
        })

        if (middles.length === rows.length && (!best || abs(y - wanted) < abs(best.y - wanted))) {
          best = { y, middles }
        }
      }

      if (best) {
        return lay(rows, size, best.y, best.middles)
      }
    }
  }

  // The word goes across a stick figure like a sash, because it is too thin to write on.
  const rows = split(ceil(letters.length / 9))

  return lay(
    rows,
    clamp(mean * 0.24, 0.12, 0.22),
    height ?? min(chin, bottom + tall * 0.55),
    rows.map(() => (left + right) / 2),
  )
}

/** Find a free place on the chest for a star, a heart or a flower. */
function findSpot({ top, eyes, stickers }: Sculpture, [left, bottom, right, high]: Box): Placing {
  const size = clamp(sqrt((right - left) * (high - bottom)) * 0.3, 0.1, 0.6)
  const taken = [
    ...stickers.map((sticker) => [...sticker.at, sticker.size / 2] as const),
    ...eyes.map(({ x, y, r }) => [x, y, r * 1.3] as const),
  ]
  let best: Place = [(left + right) / 2, (bottom + high) / 2]
  let most = -Infinity

  for (const [u, v] of SPOTS) {
    const x = left + (right - left) * u
    const y = bottom + (high - bottom) * v

    if (top(x, y) <= 0) {
      continue
    }

    const over = SIDES.filter(([dx, dy]) => top(x + dx * size * 0.42, y + dy * size * 0.42) <= 0)
    const room =
      min(...taken.map(([px, py, radius]) => hypot(px - x, py - y) - radius - size / 2), 0) -
      0.12 * over.length

    if (room > most + 0.004) {
      best = [x, y]
      most = room
    }
  }

  return {
    at: best,
    size,
    turn: (((stickers.length * 0.618) % 1) - 0.5) * 0.5,
  }
}

/** Find out where a sticker belongs on a drawing, and how large it is there. */
function placeSticker(clay: Sculpture, sticker: AgentSticker): Placing {
  const { body, face, eyes, core, top } = clay
  const { how } = STICKERS[sticker]
  const head = face.on === body ? null : face.on
  const seat = head ?? body
  const [left, bottom, right, high] = seat.kind === 'cushion' ? seat.swell.bounds : core
  const width = right - left
  const height = high - bottom
  const mean = sqrt(width * height)
  const r = max(...eyes.map((eye) => eye.white ?? eye.r))
  const [first, last] = [min(...eyes.map(({ x }) => x)), max(...eyes.map(({ x }) => x))]
  const ex = (first + last) / 2
  const ey = min(...eyes.map(({ y }) => y))
  const chest = body.kind === 'cushion' ? body.swell.bounds : ([left, bottom, right, high] as const)

  function below(way: number, size: number): Placing {
    return {
      at: [ex, max(ey - r * way, bottom + height * 0.06)],
      size,
      turn: 0,
    }
  }

  /** Go straight up from between the eyes until the clay ends. */
  function findBrow(): Placing {
    let y = ey + r * 0.8

    while (y < high + 0.2 && top(ex, y) > 0) {
      y += 0.01
    }

    const level = max(ey + r * 1.05, y - max(0.05, height * 0.07))
    const sides = [-1, 1].map((side) => {
      let x = ex

      while (abs(x - ex) < width && top(x, level) > 0) {
        x += side * 0.01
      }

      return abs(x - ex)
    })

    return {
      at: [ex, level],
      size: clamp(2 * min(...sides) * (HATS[sticker] ?? 1), r * 3.4, max(mean * 0.95, r * 3.5)),
      turn: LEANING[sticker] ?? 0,
    }
  }

  if ('width' in STICKERS[sticker]) {
    return spell(clay, [sticker])[0]!
  }

  if (how === 'wear') {
    return findBrow()
  }

  const neck = head ? bottom : max(ey - r * 3.7, bottom + height * 0.2)

  switch (sticker) {
    case 'eye':
    case 'eyes':
      return {
        at: [ex, ey],
        size: sticker === 'eye' ? r * 2.6 : max(r * 4.3, mean * 0.3),
        turn: 0,
      }

    case 'glasses':
      return below(0, max((last - first) / 0.53, r * 4.9))

    case 'nose':
      return below(1.15, r * 1.35)

    case 'moustache':
      return below(1.75, r * 3.9)

    case 'smile':
      return below(2.35, r * 3)

    case 'ears':
      return {
        at: [ex, ey + r * 0.1],
        size: clamp(r * 2.3, mean * 0.17, mean * 0.36),
        turn: 0,
      }

    case 'shoes':
      return {
        at: [body.kind === 'cushion' ? (chest[0] + chest[2]) / 2 : ex, core[1]],
        size: clamp((body.kind === 'cushion' ? chest[2] - chest[0] : mean) * 0.3, 0.17, 0.42),
        turn: 0,
      }

    case 'bow':
      return {
        at: [ex, neck],
        size: clamp(r * 4.2, mean * 0.3, mean * 0.6),
        turn: 0,
      }

    case 'tie':
      return {
        at: [ex, neck + r * 0.3],
        size: clamp((neck - chest[1]) * 0.95, mean * 0.28, mean * 0.75),
        turn: 0,
      }

    default:
      return findSpot(clay, chest)
  }
}

export { placeSticker, spell }
export type { Placing }
