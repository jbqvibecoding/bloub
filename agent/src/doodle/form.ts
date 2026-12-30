import { eyePoses } from '@meowsora/bloub-core/internal'
import { DEPTH, GROUND } from '../body.js'
import { BASE, GIRTH, SAMPLES } from '../shapes.js'
import { measureRim } from './face.js'
import { heightAlong, heightOf } from './lumps.js'
import { resample } from './patches.js'
import { decodeDoodle } from './recipe.js'
import { CELL, RELIEF_SIZE, createReliefSlowly, toCell, toPlace } from './relief.js'
import { sculptSlowly } from './sculpt.js'
import { finish } from './work.js'
import type { EyeChange, Face, Form } from '../shapes.js'
import type { DrawnEye } from './face.js'
import type { Loop, Mapping, Relief } from './relief.js'
import type { Sculpture } from './sculpt.js'
import type { Work } from './work.js'

/** Largest size of a drawing, in body units. It is about that of the other bodies. */
const WIDTH = 2.3
const HEIGHT = 1.82

/** Middle of the shadow, and the least that hair adds to the sole of a foot, in body units. */
const SHADOW = GROUND + 0.015
const SOLE = 0.03

/** Radius of a circle that covers as much as an eye at rest, in body units. */
const EYE = 0.151

/** Half of the width and the height of an eye at rest. */
const HALF_EYE = [0.115, 0.18] as const

/** Half of the way from one eye to the other at rest. */
const APART = 0.292

/** How far the eyes of the usual face move to the side and up, as they follow something. */
const TRAVEL = [0.41, 0.34] as const

/** Half of the room that a symbol above the head takes. */
const SYMBOL = 0.42

/** Height of ears that would hide the antenna behind them. */
const TALL = 0.16

const TAU = Math.PI * 2

/** Directions of both eyes at rest. */
const REST = eyePoses({ yaw: 0, pitch: -6, roll: 0 }, 1, 17)

const { atan2, hypot, max, min } = Math

function clamp(value: number, low: number, high: number) {
  return max(low, min(high, value))
}

/** The farthest outline in every direction from the middle. */
function measureRadii(loops: readonly Loop[]): number[] {
  const radii = Array.from({ length: SAMPLES }, () => 0.05)

  for (const { points } of loops) {
    for (const [i, from] of points.entries()) {
      const to = points[(i + 1) % points.length]!
      const start = (atan2(from.y, from.x) / TAU) * SAMPLES
      let span = (atan2(to.y, to.x) / TAU) * SAMPLES - start
      span -= Math.round(span / SAMPLES) * SAMPLES
      const near = hypot(from.x, from.y)
      const far = hypot(to.x, to.y)
      const [first, last] = [Math.ceil(min(start, start + span)), Math.floor(max(start, start + span))]

      for (let ray = first; ray <= last; ray++) {
        const at = ((ray % SAMPLES) + SAMPLES) % SAMPLES
        radii[at] = max(radii[at]!, near + ((far - near) * (ray - start)) / (span || 1))
      }
    }
  }

  return radii
}

/** Find the largest circle that fits into one piece. */
function findDisc({ depths, pieces }: Relief) {
  let best = 0
  let radius = 0

  for (let at = 0; at < depths.length; at++) {
    if (pieces[at] && depths[at]! > radius) {
      best = at
      radius = depths[at]!
    }
  }

  return {
    x: toPlace(best % RELIEF_SIZE),
    y: toPlace(Math.floor(best / RELIEF_SIZE)),
    radius,
  }
}

/** Height of the clay in one column, or `null` where there is none. Hats belong to the head. */
function findTop({ pieces }: Relief, x: number, from: number): number | null {
  const column = Math.round(toCell(x))
  let row = Math.round(toCell(from))

  // Between two stalks, the head begins farther down.
  while (row < RELIEF_SIZE && !pieces[row * RELIEF_SIZE + column]) {
    row++
  }

  if (row === RELIEF_SIZE) {
    return null
  }

  for (let above = row; above > row - 4 && above > 0; above--) {
    if (pieces[above * RELIEF_SIZE + column]) {
      row = above
    }
  }

  for (let gap = 0; gap < 4 && row > gap;) {
    if (pieces[(row - gap - 1) * RELIEF_SIZE + column]) {
      row -= gap + 1
      gap = 0
    } else {
      gap++
    }
  }

  return toPlace(row) - CELL / 2
}

/** Highest point of the clay around a column. */
function findRidge({ pieces }: Relief, x: number): number {
  const first = max(0, Math.round(toCell(x - SYMBOL)))
  const last = min(RELIEF_SIZE - 1, Math.round(toCell(x + SYMBOL)))

  for (let row = 0; row < RELIEF_SIZE; row++) {
    for (let column = first; column <= last; column++) {
      if (pieces[row * RELIEF_SIZE + column]) {
        return toPlace(row) - CELL / 2
      }
    }
  }

  return Infinity
}

/** Middle and half of the width of what stands on the floor. */
function findFoot(loops: readonly Loop[]) {
  const points = loops.flatMap((loop) => loop.points)
  const floor = max(...points.map(({ y }) => y))
  const low = points.filter(({ y }) => y > floor - 0.35).map(({ x }) => x)
  const left = min(...low)
  const right = max(...low)

  return {
    middle: (left + right) / 2,
    half: ((right - left) / 2) * 1.2 + 0.1,
  }
}

/** Room around an eye on its head: to the left, to the right, up and down, in units of the paper. */
function measureHead({ face: { on }, limbs, body }: Sculpture, { x, y }: { x: number; y: number }) {
  const step = 0.01

  function isClay(u: number, v: number) {
    return (
      heightOf(on, u, v) > 0 ||
      (on === body && limbs.some((limb) => heightAlong(limb.path, limb.radius, u, v) > 0))
    )
  }

  return (
    [
      [-1, 0],
      [1, 0],
      [0, 1],
      [0, -1],
    ] as const
  ).map(([dx, dy]) => {
    let way = 0

    while (way < 2 && isClay(x + dx * (way + step), y + dy * (way + step))) {
      way += step
    }

    return way
  }) as [number, number, number, number]
}

/** Choose the size of an eye in body units. A pupil fills more of its white than it was drawn. */
function sizeEye({ r, white }: DrawnEye, scale: number) {
  const radius = white ? clamp(r, white * 0.46, white * 0.68) : r

  return clamp((radius * scale) / EYE, 0.24, 1.35)
}

/** Put the eyes where they were drawn, and find out how far they can look. */
function placeFace(clay: Sculpture, relief: Relief, { x, y, scale }: Mapping, center: number): Face {
  const { eyes, face } = clay
  const first = eyes[0]!
  const last = eyes.at(-1)!
  const isSingle = eyes.length < 2
  const middleX = ((first.x + last.x) / 2 - x) * scale
  const middleY = (y - (first.y + last.y) / 2) * scale + center
  const size = max(sizeEye(first, scale), sizeEye(last, scale))
  const turn = atan2(first.y - last.y, last.x - first.x)

  // The eyes stay on their head, inside of their white, and behind their glasses.
  let across = Infinity
  let along = Infinity

  for (const eye of [first, last] as const) {
    const ring = min(eye.white ?? Infinity, measureRim(clay.stickers, eye))
    const [left, right, up, down] =
      ring < Infinity
        ? [ring, ring, ring, ring]
        : (measureHead(clay, eye).map((way) => way - 0.05 / scale) as [number, number, number, number])
    across = min(across, eye === first ? left : Infinity, eye === last ? right : Infinity)
    along = min(along, up, down)
  }

  const width = clamp((across * scale - HALF_EYE[0] * size) / TRAVEL[0], 0.08, 1)
  const height = clamp((along * scale - HALF_EYE[1] * size) / TRAVEL[1], 0.06, 0.95)
  const [column, row] = [Math.round(toCell(middleX)), Math.round(toCell(middleY - center))]
  const z = relief.form[(row * RELIEF_SIZE + column) * 4 + 1] ?? 0

  function change(eye: DrawnEye, rest: (typeof REST)[number]): EyeChange {
    return {
      x: (eye.x - x) * scale - (isSingle ? 0 : rest.x * width),
      y: (y - eye.y) * scale + center - middleY,
      size: sizeEye(eye, scale) / size,

      // Hands never draw both eyes at exactly the same height.
      turn: isSingle || Math.abs(turn) < 0.12 ? 0 : turn,
    }
  }

  return {
    y: middleY - REST[0].y * height,
    width,
    height,
    eyes: size,
    drawn: {
      x: middleX,
      rise: face.on.kind === 'cushion' ? (z * z) / DEPTH : 0,
      left: change(first, REST[0]),
      right: change(last, REST[1]),
      isSingle,
    },
  }
}

/**
 * Turn a saved drawing into the form of a body. Materials without a coat get a larger one by `swell`, in
 * body units. The result is `null` for a text that holds no drawing.
 */
function createDoodleForm(text: string, swell = 0): Form | null {
  const doodle = decodeDoodle(text)

  return doodle && finish(shapeClay(finish(sculptSlowly(doodle)), swell))
}

/** Turn a drawing in clay into the form of a body, with many pauses. */
function* shapeClay(clay: Sculpture, swell = 0): Work<Form> {
  const [left, bottom, right, top] = clay.bounds
  const mapping: Mapping = {
    x: (left + right) / 2,
    y: (bottom + top) / 2,
    scale: min((WIDTH + swell * 2) / (right - left), (HEIGHT + swell * 2) / (top - bottom)),
  }
  const relief = yield* createReliefSlowly(clay, mapping)
  yield
  const { middle, half } = findFoot(relief.loops)

  // The shadow of thin legs is narrow and low. They have to reach the middle of it, or they would float.
  const reach = clamp((0.95 - half) / 0.4, 0, 1) * (SHADOW - BASE - max(swell, SOLE))
  const y = BASE + swell - ((top - bottom) / 2) * mapping.scale + reach
  const face = placeFace(clay, relief, mapping, y)
  const crown = face.drawn!.x
  const head = findTop(relief, crown, face.y - y) ?? -HEIGHT / 2
  const ridge = max(0, head - findRidge(relief, crown))
  const eye = clay.eyes[0]!
  const spread = ((clay.eyes.at(-1)!.x - eye.x) / 2) * mapping.scale
  const cell =
    Math.round(toCell((mapping.y - eye.y) * mapping.scale)) * RELIEF_SIZE +
    Math.round(toCell((eye.x - mapping.x) * mapping.scale))

  return {
    radii: measureRadii(relief.loops),
    y,
    top: head + y,
    contour: relief.loops.flatMap((loop) => resample(loop)),
    girth: relief.length / GIRTH,
    face,
    base: half,
    trim: 1,
    refined: true,
    clay: {
      relief,
      mapping,
      crown,
      ridge,
      isCrowded: ridge > TALL,
      foot: middle,
      gauge: [
        clamp((spread + HALF_EYE[0] * face.eyes) / (APART + HALF_EYE[0]), 0.24, 1.3),
        clamp(face.eyes, 0.36, 1.2),
      ],
      head: max(
        0,
        relief.dyes.findIndex(({ paint, tone }) => paint === clay.face.on.crayon && tone === 1),
      ),
      under: relief.tints[cell] ?? 0,
      disc: findDisc(relief),
    },
  }
}

export { createDoodleForm, shapeClay }
