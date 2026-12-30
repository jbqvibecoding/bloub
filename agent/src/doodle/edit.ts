// The rules for hands on clay come from draw.js and stickers.js of claymation by Narinthon Yangngam (MIT).
// See THIRD_PARTY_NOTICES.md.

import { contrastOf } from './crayons.js'
import { heightAlong, heightOf } from './lumps.js'
import { blob } from './mend.js'
import { placeSticker, spell } from './placing.js'
import { findNearest } from './sculpt.js'
import { STICKERS } from './stickers.js'
import { boxOf, isClosed, lengthOf, simplify } from './strokes.js'
import type { Point } from './clay.js'
import type { Crayon, Paint } from './crayons.js'
import type { Ink } from './raise.js'
import type { Doodle, Mark, MarkStep, Step, StickerStep, StrokeStep } from './recipe.js'
import type { Sculpture } from './sculpt.js'
import type { AgentSticker } from './stickers.js'
import type { Box, Place } from './strokes.js'

/** A finger on the clay: what it pressed so far. */
interface Print {
  radius: number
  path: readonly { at: Point; normal: Point }[]
}

/** Letters that were set one after another. They make room for each other. */
interface Word {
  /** Positions of the letters among the steps of the drawing. */
  steps: readonly number[]
  /** Height at which the word began. */
  y: number
}

/** Some fields of a sticker. */
type StickerChange = Partial<Omit<StickerStep, 'crayon'>> & { crayon?: Crayon | undefined }

/** How far a line may end from the clay and still be joined to it, in units of the paper. */
const REACHES = [0.06, 0.12, 0.19, 0.28, 0.38]

/** Directions in which it looks for the clay. */
const WAYS = 12

/** Distance between the points of a limb that is being pulled out. */
const PULL_STEP = 0.045

/** Most points of a print. */
const MOST_TOUCHES = 60

/** Colors of the letters of a word, one after another. */
const RAINBOW: readonly Crayon[] = ['tomato', 'mustard', 'sky', 'leaf', 'pink', 'plum']

/** Colors for pieces that would not show on clay of their own color. */
const INSTEAD: Readonly<Record<Crayon, Crayon | undefined>> = {
  main: undefined,
  tomato: 'pink',
  mustard: 'tomato',
  leaf: 'mustard',
  sky: 'mustard',
  plum: 'mustard',
  pink: 'mustard',
  bone: 'pink',
  liquorice: 'bone',
}

/** Smallest and largest sticker, in units of the paper. */
const SIZES = [0.06, 1.6] as const

const { abs, cos, hypot, max, min, sin } = Math

function clamp(value: number, low: number, high: number) {
  return max(low, min(high, value))
}

/** Move a drawing so that its own space starts where it stands. `at` is the place where that was. */
function center({ seed, steps }: Doodle): { doodle: Doodle; at: Place } {
  const [first, ...rest] = steps as [StrokeStep, ...Step[]]
  const [left, bottom, right] = boxOf(first.points)
  const at: Place = [(left + right) / 2, bottom]

  return {
    at,
    doodle: {
      seed,
      steps: [
        {
          ...first,
          points: first.points.map(([x, y]): Place => [x - at[0], y - at[1]]),
        },
        ...rest,
      ],
    },
  }
}

/** Larger one of the width and the height of the clay. */
function measure({ core: [left, bottom, right, top] }: Sculpture) {
  return max(right - left, top - bottom)
}

/** Whether a place is on the clay. A thin roll counts from a little farther away. */
function isSolid({ lumps, limbs }: Sculpture, [x, y]: Place) {
  return (
    lumps.some((lump) =>
      lump.kind === 'cushion'
        ? lump.surface(x, y) > 0
        : lump.path.some((point) => hypot(point[0] - x, point[1] - y) < lump.radius * 1.6),
    ) || limbs.some(({ path, radius }) => path.some((point) => hypot(point[0] - x, point[1] - y) < radius))
  )
}

/** Crayon of most of the clay under a line. */
function findCrayon({ body, lumps, limbs, face }: Sculpture, line: readonly Place[]): Crayon {
  const counts = new Map<Crayon, number>()

  for (const [x, y] of line) {
    let crayon = body.crayon
    let front = max(0, ...limbs.map(({ path, radius }) => heightAlong(path, radius, x, y)))

    for (const lump of lumps) {
      const height = face.hidden.includes(lump) ? 0 : heightOf(lump, x, y)

      if (height > 0 && height >= front) {
        front = height
        crayon = lump.crayon
      }
    }

    counts.set(crayon, (counts.get(crayon) ?? 0) + 1)
  }

  return [...counts].reduce((best, one) => (one[1] > best[1] ? one : best))[0]
}

/** Lead a line that ends near the clay up to it. */
function join(clay: Sculpture, line: readonly Place[]): readonly Place[] {
  for (const end of [0, line.length - 1]) {
    const [x, y] = line[end]!

    for (const reach of REACHES) {
      for (let way = 0; way < WAYS; way++) {
        const angle = (way / WAYS) * Math.PI * 2
        const place: Place = [x + reach * cos(angle), y + reach * sin(angle)]

        if (isSolid(clay, place)) {
          return end ? [...line, place] : [place, ...line]
        }
      }
    }
  }

  return line
}

function addStep({ seed, steps }: Doodle, step: Step): Doodle {
  return {
    seed,
    steps: [...steps, step],
  }
}

/** Stick a line onto a drawing. Its points count in the space of the drawing. */
function addLine(doodle: Doodle, clay: Sculpture, { points, crayon, width }: Ink): Doodle {
  const count = points.filter((place) => isSolid(clay, place)).length
  const isOnClay = count === points.length
  let line = points

  if (isOnClay) {
    line = blob({ points, color: crayon, closed: false }).points
  } else if (!count && !isClosed(points)) {
    line = join(clay, points)
  }

  const shape = simplify(line)

  return addStep(doodle, {
    kind: 'stroke',
    points: shape,
    crayon: isOnClay && findCrayon(clay, points) === crayon ? contrastOf(crayon) : crayon,
    width: isClosed(shape) ? 1 : width,
  })
}

/** Touch the front of the clay, or nothing beside it. */
function touch({ top }: Sculpture, [x, y]: Place): Print['path'][number] | null {
  const z = top(x, y)

  if (z <= 0) {
    return null
  }

  const step = 0.012

  // Beyond an edge there is no slope to feel.
  function slope(before: number, after: number) {
    return before > 0 && after > 0
      ? (after - before) / (2 * step)
      : after > 0
        ? (after - z) / step
        : (z - before) / step
  }

  const dx = clamp(slope(top(x - step, y), top(x + step, y)), -4, 4)
  const dy = clamp(slope(top(x, y - step), top(x, y + step)), -4, 4)
  const length = hypot(dx, dy, 1)

  return {
    at: [x, y, z],
    normal: [-dx / length, -dy / length, 1 / length],
  }
}

/** Put a finger on the clay. The result is `null` beside it. */
function startPrint(clay: Sculpture, place: Place): Print | null {
  const first = touch(clay, place)

  return (
    first && {
      radius: min(0.17, 0.07 + measure(clay) * 0.07),
      path: [first],
    }
  )
}

/** Move the finger over the clay. The result is `null` once it leaves the edge. */
function dragPrint(clay: Sculpture, print: Print, place: Place): Print | null {
  const next = touch(clay, place)

  if (!next) {
    return null
  }

  const { radius, path } = print
  const last = path.at(-1)!.at

  return hypot(...next.at.map((value, i) => value - last[i]!)) > radius * 0.4 && path.length < MOST_TOUCHES
    ? {
        radius,
        path: [...path, next],
      }
    : print
}

/** Keep the print of a finger. It replaces an old one in the same place, so that they do not add up to a hole. */
function addPrint({ seed, steps }: Doodle, clay: Sculpture, { radius, path }: Print): Doodle {
  const most = min(radius * 0.55, measure(clay) * 0.09)
  const mark: Mark = {
    radius,
    depth: min(most * 0.4, radius * 0.14),
    path,
  }
  const [first] = path
  const isOld = ({ mark: old }: MarkStep) =>
    hypot(...old.path[0]!.at.map((value, i) => value - first!.at[i]!)) < radius * 1.7

  return addStep(
    {
      seed,
      steps: steps.filter((step) => step.kind !== 'mark' || !isOld(step)),
    },
    {
      kind: 'mark',
      mark,
    },
  )
}

/** Begin a limb where a finger took hold of the clay. */
function startLimb({ path }: Print): readonly Place[] {
  const [ax, ay] = path[0]!.at
  const [bx, by] = path.at(-1)!.at

  return path.length > 1 && hypot(ax - bx, ay - by) > 0.12
    ? [
        [(ax + bx) / 2, (ay + by) / 2],
        [bx, by],
      ]
    : [
        [ax * 0.8, ay],
        [ax, ay],
      ]
}

/** Pull a limb farther. Clay does not stretch forever. */
function dragLimb(clay: Sculpture, path: readonly Place[], [x, y]: Place): readonly Place[] {
  const [lastX, lastY] = path.at(-1)!

  return hypot(x - lastX, y - lastY) > PULL_STEP && lengthOf(path) < 1.8 * max(measure(clay), 0.6)
    ? [...path, [x, y]]
    : path
}

/** Let a second leg end where the first one does, so that nobody is left standing on one. */
function level(path: readonly Place[], { body, lumps, limbs, core }: Sculpture): readonly Place[] {
  const foot = core[1]
  const floor = body.bounds[1]
  const low = path.at(-1)![1]
  const top = path[0]![1]
  const hasLegs =
    limbs.some((limb) => limb.path.at(-1)![1] < floor) ||
    lumps.some((lump) => lump !== body && lump.kind === 'coil' && lump.bounds[1] < floor)

  if (!hasLegs || low > floor || top - low < 0.05 || abs(low - foot) > 0.6 * (top - foot)) {
    return path
  }

  const share = (top - foot - 0.07) / (top - low)

  return path.map(([x, y]): Place => [x, top - (top - y) * share])
}

/** Keep a limb that was pulled out. */
function addLimb(doodle: Doodle, clay: Sculpture, path: readonly Place[]): Doodle {
  const points = level(simplify(path, 0.012), clay)

  return points.length > 1
    ? addStep(doodle, {
        kind: 'limb',
        points,
      })
    : doodle
}

function isLetter(sticker: AgentSticker) {
  return sticker.length === 1
}

/** The letter that was set last, or nothing when there is none. */
function findLastLetter({ steps }: Doodle): StickerStep | undefined {
  return steps
    .filter((step) => step.kind === 'sticker')
    .filter((step) => isLetter(step.sticker))
    .at(-1)
}

/** Letters take the colors of the rainbow, but not that of the letter before or of the clay. */
function pickLetterColor(doodle: Doodle, coat: Crayon, letter: AgentSticker): Crayon | undefined {
  const last = findLastLetter(doodle)
  const before: Paint | undefined = last && (last.crayon ?? STICKERS[last.sticker].paint)
  const own = STICKERS[letter].paint as Crayon
  let i = RAINBOW.indexOf(own)

  while ([before, coat].includes(RAINBOW[i % RAINBOW.length]!)) {
    i++
  }

  const crayon = RAINBOW[i % RAINBOW.length]!

  return crayon === own ? undefined : crayon
}

/** Pick another color for a piece that would not show on the body. */
function pickColor(doodle: Doodle, { body }: Sculpture, sticker: AgentSticker): Crayon | undefined {
  if (isLetter(sticker)) {
    return pickLetterColor(doodle, body.crayon, sticker)
  }

  const { paint, how } = STICKERS[sticker]

  return paint === body.crayon && how !== 'eyes' ? INSTEAD[body.crayon] : undefined
}

/** Pieces that look right anywhere on the clay. */
function isLoose(sticker: AgentSticker) {
  return isLetter(sticker) || ['star', 'heart', 'flower'].includes(sticker)
}

/**
 * Find the place for a piece whose middle was let go somewhere. Close to where it belongs, it goes there.
 * `usual` is that place, or nothing for a piece that a hand has moved.
 */
function settle(clay: Sculpture, sticker: AgentSticker, [x, y]: Place, size: number, usual?: Place): Place {
  const { how, frame } = STICKERS[sticker]
  const at: Place = [x, y - frame[0] * size]

  if (
    usual &&
    (sticker === 'shoes' ||
      (!isLoose(sticker) && hypot(at[0] - usual[0], at[1] - usual[1]) < max(size * 0.3, 0.07)))
  ) {
    return usual
  }

  if (how === 'wear' && [0, 0.15, 0.3].some((share) => clay.top(at[0], at[1] - share * size) > 0)) {
    return at
  }

  return findNearest(clay, at)
}

/**
 * Press a ready-made piece onto a drawing. Without a place, it goes where such a thing belongs. Its color
 * changes when it would not show, unless one is given.
 */
function addSticker(
  doodle: Doodle,
  clay: Sculpture,
  sticker: AgentSticker,
  place?: Place,
  crayon: Crayon | undefined = pickColor(doodle, clay, sticker),
): Doodle {
  const usual = placeSticker(clay, sticker)
  const last = isLetter(sticker) ? findLastLetter(doodle) : undefined
  const size = last?.size ?? usual.size

  return addStep(doodle, {
    kind: 'sticker',
    sticker,
    at: place ? settle(clay, sticker, place, size, usual.at) : usual.at,
    size,
    turn: usual.turn,
    ...(crayon && { crayon }),
  })
}

/**
 * Make a body for a sticker that has no clay to go on. A star or a heart is a body itself, and anything
 * else gets a lump that can wear it.
 */
function createBlank(sticker: AgentSticker, [x, y]: Place): { points: Place[]; isWhole: boolean } {
  const [part] = isLoose(sticker) ? (STICKERS[sticker].parts?.() ?? []) : []
  const own = part && 'line' in part ? part.line : null
  const radius = own ? 0.95 : isLetter(sticker) ? 0.62 : 0.42
  const ring = own
    ? [...own, own[0]!]
    : Array.from({ length: 28 }, (_, i): Place => {
        const angle = (i / 27) * Math.PI * 2

        return [0.9 * cos(angle), sin(angle)]
      })

  return {
    points: ring.map(([u, v]): Place => [x + u * radius, y + v * radius]),
    isWhole: own !== null,
  }
}

/** Change a sticker of a drawing. A crayon of `undefined` gives it back its own colors. */
function changeStep({ seed, steps }: Doodle, at: number, change: StickerChange): Doodle {
  return {
    seed,
    steps: steps.map((step, i) => {
      if (i !== at || step.kind !== 'sticker') {
        return step
      }

      const { crayon, ...rest } = { ...step, ...change }

      return crayon ? { ...rest, crayon } : rest
    }),
  }
}

/** Remove a step of a drawing. */
function removeStep({ seed, steps }: Doodle, at: number): Doodle {
  return {
    seed,
    steps: steps.filter((_, i) => i !== at),
  }
}

/** Make a sticker larger or smaller, but never too small to take hold of. */
function scaleSticker(doodle: Doodle, at: number, factor: number): Doodle {
  const step = doodle.steps[at]

  return step?.kind === 'sticker'
    ? changeStep(doodle, at, { size: clamp(step.size * factor, ...SIZES) })
    : doodle
}

/** Turn a sticker by an angle in radians, counterclockwise. */
function turnSticker(doodle: Doodle, at: number, angle: number): Doodle {
  const step = doodle.steps[at]

  return step?.kind === 'sticker'
    ? changeStep(doodle, at, { turn: Math.atan2(sin(step.turn + angle), cos(step.turn + angle)) })
    : doodle
}

/** Whether a piece that is let go somewhere falls off. `place` is where its middle would be. */
function isOff(clay: Sculpture, { sticker, size }: StickerStep, [x, y]: Place): boolean {
  const { how, frame } = STICKERS[sticker]
  const low = how === 'wear' ? y - frame[0] * size : y
  const [u, v] = findNearest(clay, [x, low])

  return hypot(u - x, v - low) > (how === 'pair' ? 0.4 : max(0.22, size * 0.6))
}

/** Set a letter behind those of a word, which make room for it. */
function addLetter(
  doodle: Doodle,
  clay: Sculpture,
  letter: AgentSticker,
  word: Word | null,
  crayon: Crayon | undefined = pickColor(doodle, clay, letter),
): { doodle: Doodle; word: Word } {
  const before = word?.steps ?? []
  const letters = before.map((at) => (doodle.steps[at] as StickerStep).sticker)
  const spots = spell(clay, [...letters, letter], word?.y)
  const spot = spots.at(-1)!
  const moved = before.reduce((all, at, i) => changeStep(all, at, spots[i]!), doodle)

  return {
    doodle: addStep(moved, {
      kind: 'sticker',
      sticker: letter,
      ...spot,
      ...(crayon && { crayon }),
    }),
    word: {
      steps: [...before, doodle.steps.length],
      y: word?.y ?? spot.at[1],
    },
  }
}

/** Take away the last letter of a word, or the last one on the drawing. */
function removeLetter(
  doodle: Doodle,
  clay: Sculpture,
  word: Word | null,
): { doodle: Doodle; word: Word | null } | null {
  const letter = findLastLetter(doodle)

  if (!letter) {
    return null
  }

  const last = word?.steps.at(-1) ?? doodle.steps.indexOf(letter)

  const left = removeStep(doodle, last)
  const rest = word?.steps.slice(0, -1) ?? []

  if (!word || !rest.length) {
    return {
      doodle: left,
      word: null,
    }
  }

  const spots = spell(
    clay,
    rest.map((at) => (doodle.steps[at] as StickerStep).sticker),
    word.y,
  )

  return {
    doodle: rest.reduce((all, at, i) => changeStep(all, at, spots[i]!), left),
    word: {
      ...word,
      steps: rest,
    },
  }
}

/** Positions of the stickers among the steps of a drawing. The clay counts only the stickers. */
function listStickers({ steps }: Doodle) {
  return steps.flatMap((step, i) => (step.kind === 'sticker' ? [i] : []))
}

/** Find the sticker in front at a place: its position among the steps of the drawing, or -1. */
function findSticker(doodle: Doodle, { layers, stickers, eyes }: Sculpture, [x, y]: Place): number {
  const glimpse = { edge: 0, z: 0, nx: 0, ny: 0, nz: 0 }
  let best = -1
  let front = -Infinity

  for (const { solid, sticker } of layers) {
    const [left, bottom, right, top] = solid.bounds

    if (sticker !== undefined && x > left && x < right && y > bottom && y < top) {
      solid.look(x, y, glimpse)

      if (glimpse.edge > 0 && glimpse.z > front) {
        front = glimpse.z
        best = sticker
      }
    }
  }

  // Eyes have no clay of their own.
  if (best < 0 && eyes.some((eye) => hypot(eye.x - x, eye.y - y) < eye.r * 1.2)) {
    best = stickers.map(({ sticker }) => STICKERS[sticker].how).lastIndexOf('eyes')
  }

  return listStickers(doodle)[best] ?? -1
}

/** Box around a sticker on the clay, by its position among the steps of the drawing. */
function outlineSticker(doodle: Doodle, { layers, eyes }: Sculpture, at: number): Box | null {
  const number = listStickers(doodle).indexOf(at)
  const step = doodle.steps[at]

  if (step?.kind !== 'sticker') {
    return null
  }

  const boxes =
    STICKERS[step.sticker].how === 'eyes'
      ? eyes.map(({ x, y, r }): Box => [x - r, y - r, x + r, y + r])
      : layers.filter(({ sticker }) => sticker === number).map(({ solid }) => solid.bounds)

  return boxes.length > 0
    ? boxOf(
        boxes.flatMap(([a, b, c, d]): Place[] => [
          [a, b],
          [c, d],
        ]),
      )
    : null
}

/** Middle of a sticker, which is not always the place that holds it. */
function findMiddle({ sticker, at: [x, y], size, turn }: StickerStep): Place {
  const rise = STICKERS[sticker].frame[0] * size

  return [x - sin(turn) * rise, y + cos(turn) * rise]
}

export {
  addLetter,
  addLimb,
  addLine,
  addPrint,
  addSticker,
  center,
  changeStep,
  createBlank,
  dragLimb,
  dragPrint,
  findMiddle,
  findSticker,
  isLetter,
  isOff,
  outlineSticker,
  removeLetter,
  removeStep,
  scaleSticker,
  settle,
  startLimb,
  startPrint,
  turnSticker,
}
export type { Print, Word }
