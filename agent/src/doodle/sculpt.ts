// Ported from claydoodle.js of claymation by Narinthon Yangngam (MIT). See THIRD_PARTY_NOTICES.md.

import { planFace } from './face.js'
import {
  createBodySolid,
  createCoil,
  createCushion,
  createLimb,
  heightAlong,
  heightOf,
  join,
} from './lumps.js'
import { STICKERS } from './stickers.js'
import { boxOf, isClosed, tidy } from './strokes.js'
import { createSampler, drape, swell } from './swell.js'
import { finish } from './work.js'
import type { Paint } from './crayons.js'
import type { DrawnEye, FacePlan, Spot } from './face.js'
import type { Limb, Lump, Solid } from './lumps.js'
import type { Doodle, Mark, StickerStep } from './recipe.js'
import type { StickerPart } from './stickers.js'
import type { Box, Place } from './strokes.js'
import type { Height } from './swell.js'
import type { Work } from './work.js'

/** Solid in one color. */
interface Layer {
  solid: Solid
  paint: Paint
  /** Brightness compared with the color. */
  tone: number
  /** Number of the sticker that it belongs to, among those of the drawing. */
  sticker?: number
}

/** A drawing after it became clay, in the space of the drawing with y pointing up. */
interface Sculpture {
  body: Lump
  /** Every line in the order in which it was drawn. */
  lumps: readonly Lump[]
  limbs: readonly Limb[]
  marks: readonly Mark[]
  stickers: readonly StickerStep[]
  face: FacePlan
  /** Both eyes at rest, or the only one of a head that is seen from the side. */
  eyes: readonly DrawnEye[]
  /** Everything that can be seen. */
  layers: readonly Layer[]
  /** Box around all of it. */
  bounds: Box
  /** Box around the clay without stickers. */
  core: Box
  /** Height of the front of the clay without stickers, or 0 beside it. */
  top: Height
}

/** One copy of a sticker. */
interface Copy {
  x: number
  y: number
  z: number
  size: number
  /** -1 for a mirror image. */
  side: number
}

/** Room that the parts of stickers leave around themselves. */
const AIR = 0.045

const { abs, cos, hypot, max, min, sin, sqrt } = Math

function clamp(value: number, low: number, high: number) {
  return max(low, min(high, value))
}

/** Pick one of some choices with the number of a drawing. */
function pick(count: number, seed: number, salt: number) {
  return abs(Math.floor(sin(seed * 12.9898 + salt * 78.233) * 43758.5453)) % count
}

/** Look at a shape that is only known by its distance. The place counts in the space of the sticker. */
function createPartSolid({ field, room }: Extract<StickerPart, { field: unknown }>): Solid {
  const [left, bottom, back, right, top, front] = room
  const step = 0.004

  return {
    bounds: [left, bottom, right, top],
    look(x, y, glimpse) {
      let nearest = Infinity
      let z = front

      while (z > back) {
        const distance = field(x, y, z)
        nearest = min(nearest, distance)

        if (distance < 0.0015) {
          break
        }

        z -= max(distance * 0.85, 0.003)
      }

      glimpse.edge = -nearest

      if (z <= back) {
        return
      }

      // Look deeper to learn how far inside the silhouette the place is.
      for (let deeper = z - 0.012; deeper > back;) {
        const distance = field(x, y, deeper)

        if (distance > nearest) {
          break
        }

        nearest = distance
        deeper -= max(-distance * 0.6, 0.012)
      }

      glimpse.edge = max(-nearest, 1e-4)
      glimpse.z = z
      glimpse.nx = field(x + step, y, z) - field(x - step, y, z)
      glimpse.ny = field(x, y + step, z) - field(x, y - step, z)
      glimpse.nz = field(x, y, z + step) - field(x, y, z - step)
    },
  }
}

/** Look at an outline that swells up. */
function createSwollenSolid({ line, depth, z = 0 }: Extract<StickerPart, { line: unknown }>): Solid {
  const shape = swell(line, 64)
  const sample = createSampler(shape)

  return {
    bounds: shape.bounds,
    look(x, y, glimpse) {
      const [u, ux, uy] = sample(x, y)
      glimpse.edge = u / max(hypot(ux, uy), 1e-3)

      if (u > 0) {
        glimpse.z = z + depth * sqrt(u)
        glimpse.nx = -ux
        glimpse.ny = -uy
        glimpse.nz = (2 * sqrt(u)) / depth
      }
    },
  }
}

/** The clay under a sticker, evened out, so that the sticker lies on a bump and does not break over it. */
function createGround(step: StickerStep, { x, y, size }: Copy, top: Height, eyes: readonly Spot[]) {
  const { frame, isStiff, lift = 0 } = STICKERS[step.sticker]
  const reach = size * 0.75
  const cell = reach / 8
  const mx = x - sin(step.turn) * size * frame[0]
  const my = y + cos(step.turn) * size * frame[0]
  let peak = 0

  for (let row = -8; row <= 8; row += 2) {
    for (let column = -8; column <= 8; column += 2) {
      peak = max(peak, top(mx + column * cell, my + row * cell))
    }
  }

  const ground = drape(top, peak || 0.05, {
    x0: mx - reach - cell,
    y0: my - reach - cell,
    columns: 19,
    rows: 19,
    cell,
  })

  if (!isStiff) {
    return ground
  }

  // Glasses keep their shape. They lean the way the clay under them does.
  let count = 0
  let sum = 0
  let across = 0
  let along = 0
  let spread = 0

  for (let row = -3; row <= 3; row++) {
    for (let column = -5; column <= 5; column++) {
      const u = column * size * 0.09
      const v = row * size * 0.06
      const height = ground(mx + u, my + v)
      count++
      sum += height
      across += height * u
      along += height * v
      spread += u * u
    }
  }

  const level = sum / count
  const bend = min(1.6 / size, 6) * 0.12
  const tx = clamp(across / spread, -0.6, 0.6)
  const ty = clamp(along / (count * (size * 0.12) ** 2), -0.5, 0.5)
  const plane: Height = (u, v) => level + tx * (u - mx) + ty * (v - my) - bend * (u - mx) ** 2
  let gap = 0

  // They sit in front of the eyes.
  for (const eye of eyes) {
    if (hypot(eye.x - mx, (eye.y - my) * 1.6) < size * 0.5) {
      gap = max(gap, top(eye.x, eye.y) + eye.r * 0.62 - lift * size - plane(eye.x, eye.y))
    }
  }

  return gap ? (u: number, v: number) => plane(u, v) + gap : plane
}

/** Look at a part of a sticker in the space of the sticker. */
function createSolid(part: StickerPart): Solid {
  return 'field' in part ? createPartSolid(part) : createSwollenSolid(part)
}

/** Put a part of a sticker in its place on the drawing. */
function placeSolid(solid: Solid, copy: Copy, turn: number, ground: Height | number): Solid {
  const { size, side } = copy
  const c = cos(turn)
  const s = sin(turn)
  const [left, bottom, right, top] = solid.bounds
  const corners = [left, right].flatMap((u) =>
    [bottom, top].map((v): Place => {
      const x = u * side * size
      const y = v * size

      return [copy.x + x * c - y * s, copy.y + x * s + y * c]
    }),
  )
  const step = size * 0.04

  return {
    bounds: boxOf(corners),
    look(x, y, glimpse) {
      const dx = x - copy.x
      const dy = y - copy.y
      solid.look(((dx * c + dy * s) / size) * side, (dy * c - dx * s) / size, glimpse)
      glimpse.edge *= size

      if (glimpse.edge <= 0) {
        return
      }

      const nx = glimpse.nx * side
      const { ny, nz } = glimpse
      glimpse.nx = nx * c - ny * s
      glimpse.ny = nx * s + ny * c

      if (typeof ground === 'number') {
        glimpse.z = ground + glimpse.z * size
      } else {
        glimpse.z = ground(x, y) + glimpse.z * size
        glimpse.nx -= (nz * (ground(x + step, y) - ground(x - step, y))) / (2 * step)
        glimpse.ny -= (nz * (ground(x, y + step) - ground(x, y - step))) / (2 * step)
      }
    },
  }
}

/** Turn the steps of a drawing into clay. */
function sculpt(doodle: Doodle): Sculpture {
  return finish(sculptSlowly(doodle))
}

/** Turn the steps of a drawing into clay, with a pause after each of them. */
function* sculptSlowly({ seed, steps }: Doodle): Work<Sculpture> {
  const lumps: Lump[] = []
  const limbs: Limb[] = []
  const marks: Mark[] = []
  const stickers: StickerStep[] = []
  let origin: Place = [0, 0]

  for (const step of steps) {
    switch (step.kind) {
      case 'stroke': {
        const [left, bottom, right, top] = boxOf(step.points)

        if (!lumps.length) {
          origin = [(left + right) / 2, bottom]
        }

        const local = lumps.length
          ? step.points
          : step.points.map(([x, y]): Place => [x - origin[0], y - origin[1]])
        const closed = isClosed(step.points)
        const points = tidy(local, max(hypot(right - left, top - bottom) / 70, 0.012))
        const line = lumps.length ? join(points, closed, lumps) : points
        lumps.push(
          closed
            ? createCushion(line, step.crayon, lumps)
            : createCoil(line, step.crayon, step.width, lumps),
        )
        break
      }

      case 'limb':
        if (step.points.length > 1) {
          limbs.push(createLimb(step.points, lumps[0]!, limbs))
        }

        break

      case 'mark':
        marks.push(step.mark)
        break

      case 'sticker':
        stickers.push(step)
    }

    yield
  }

  const body = lumps[0]!
  const apart = [1.04, 1.04, 1.32, 1.6][pick(4, seed, 1)]!
  const face = planFace(body, lumps, stickers, apart)
  const visible = lumps.filter((lump) => !face.hidden.includes(lump))
  const eyes: readonly DrawnEye[] = face.eyes.length
    ? face.eyes
    : [-1, 1].map((side) => ({
        x: face.x + side * face.r * face.apart,
        y: face.y,
        r: face.r,
      }))

  function top(x: number, y: number) {
    let best = 0

    for (const lump of visible) {
      best = max(best, heightOf(lump, x, y))
    }

    for (const limb of limbs) {
      best = max(best, heightAlong(limb.path, limb.radius, x, y))
    }

    return best
  }

  const layers: Layer[] = visible.map((lump) => ({
    solid: lump === body ? createBodySolid(body, limbs) : lump.solid,
    paint: lump.crayon,
    tone: 1,
  }))
  const boxes = [
    ...visible.map((lump) =>
      lump.kind === 'cushion' ? lump.swell.bounds : outline(lump.path, lump.radius),
    ),
    ...limbs.map((limb) => outline(limb.path, limb.radius)),
  ]
  const core = surround(boxes)
  const sculpture = {
    body,
    lumps,
    limbs,
    marks,
    stickers,
    face,
    eyes,
    layers,
    bounds: core,
    core,
    top,
  }

  for (const [number, step] of stickers.entries()) {
    const { how, lift = 0, paint, parts } = STICKERS[step.sticker]
    yield

    if (!parts) {
      continue
    }

    const solids = parts().map((part) => ({
      part,
      solid: createSolid(part),
    }))

    for (const copy of placeCopies(step, sculpture)) {
      const ground =
        how === 'lay'
          ? createGround(step, copy, top, eyes)
          : how === 'wear'
            ? findPerch(solids[0]!.part, step, copy, top)
            : copy.z
      const raised =
        typeof ground === 'number' ? ground : (x: number, y: number) => ground(x, y) + lift * copy.size

      for (const { part, solid } of solids) {
        const placed = placeSolid(solid, copy, step.turn, raised)
        layers.push({
          solid: placed,
          paint: part.paint ?? step.crayon ?? paint,
          tone: part.tone ?? 1,
          sticker: number,
        })
        boxes.push(shrink(placed.bounds, 'field' in part ? AIR * copy.size : 0))
      }
    }
  }

  return {
    ...sculpture,
    bounds: surround(boxes),
  }
}

/** Box around a roll of clay. */
function outline(path: readonly (readonly [number, number, ...number[]])[], radius: number): Box {
  const [left, bottom, right, top] = boxOf(path.map(([x, y]): Place => [x, y]))

  return [left - radius, bottom - radius, right + radius, top + radius]
}

function shrink([left, bottom, right, top]: Box, by: number): Box {
  return [left + by, bottom + by, right - by, top - by]
}

/** Box around some boxes. */
function surround(boxes: readonly Box[]): Box {
  return [
    min(...boxes.map((box) => box[0])),
    min(...boxes.map((box) => box[1])),
    max(...boxes.map((box) => box[2])),
    max(...boxes.map((box) => box[3])),
  ]
}

/** Height at which a hat goes over the forehead and not into it. */
function findPerch(part: StickerPart, { turn }: StickerStep, { x, y, z, size }: Copy, top: Height) {
  if (!('field' in part)) {
    return z
  }

  const { field, room } = part
  const step = 0.02
  let perch = z

  for (let u = -0.22; u < 0.23; u += step) {
    for (let v = room[1]; v < 0.12; v += step) {
      const height = top(
        x + (u * cos(turn) - v * sin(turn)) * size,
        y + (u * sin(turn) + v * cos(turn)) * size,
      )

      // The lowest point of the surface that is in front of the middle decides.
      for (let w = 0.06; height > 0 && w < room[5]; w += step) {
        if (abs(field(u, v, w)) < step * 0.7) {
          perch = max(perch, height + (0.02 - w) * size)
          break
        }
      }
    }
  }

  return perch
}

/** Height of the middle of what a sticker stands on. */
function middleOf(lump: Lump | undefined) {
  return lump?.kind === 'cushion' && !lump.on ? lump.middle : 0
}

/** The lump that is in front at a place. */
function findUnder(
  { lumps, limbs, body, face }: Pick<Sculpture, 'lumps' | 'limbs' | 'body' | 'face'>,
  x: number,
  y: number,
) {
  let best: Lump | undefined
  let front = 0

  for (const lump of lumps) {
    const height = face.hidden.includes(lump) ? 0 : heightOf(lump, x, y)

    if (height > 0 && height >= front) {
      front = height
      best = lump
    }
  }

  return best ?? (limbs.some((limb) => heightAlong(limb.path, limb.radius, x, y) > 0) ? body : undefined)
}

/** The clay that is closest to a place, a little way in from its edge. */
function findNearest(
  { lumps, limbs, top }: Pick<Sculpture, 'lumps' | 'limbs' | 'top'>,
  [x, y]: Place,
): Place {
  if (top(x, y) > 0) {
    return [x, y]
  }

  let best: Place = [x, y]
  let gap = Infinity

  for (const line of [...lumps.map((lump) => lump.trace), ...limbs.map((limb) => limb.path)]) {
    for (const place of line) {
      const distance = hypot(place[0] - x, place[1] - y)

      if (distance < gap) {
        gap = distance
        best = place
      }
    }
  }

  const length = gap || 1

  for (const inset of [0.03, 0.015, 0]) {
    const place: Place = [
      best[0] + ((best[0] - x) / length) * inset,
      best[1] + ((best[1] - y) / length) * inset,
    ]

    if (top(...place) > 0) {
      return place
    }
  }

  return best
}

type Clay = Pick<Sculpture, 'body' | 'face' | 'limbs' | 'lumps' | 'top'>

/** Find where every copy of a sticker goes. */
function placeCopies(step: StickerStep, clay: Clay): Copy[] {
  const { sticker, size } = step
  const [x, y] = step.at

  if (sticker === 'ears') {
    return placeEars(step, clay)
  }

  if (sticker === 'shoes') {
    return placeShoes(step, clay)
  }

  let host = findUnder(clay, x, y)

  // A hat above a head stands on that head.
  if (STICKERS[sticker].how === 'wear') {
    for (let v = y; !host && v > y - size; v -= 0.02) {
      host = findUnder(clay, x, v)
    }
  }

  host ??= findUnder(clay, ...findNearest(clay, step.at)) ?? clay.body

  while (host.on) {
    host = host.on
  }

  return [
    {
      x,
      y,
      z: middleOf(host),
      size,
      side: 1,
    },
  ]
}

/** One ear goes on each side of the head. */
function placeEars({ at: [x, y], size }: StickerStep, clay: Clay): Copy[] {
  const seat = findUnder(clay, x, y) ?? clay.face.on
  const host = seat.on ? clay.body : seat
  const [left, , right] = host.kind === 'cushion' ? host.swell.bounds : host.bounds

  return [-1, 1].map((side) => {
    let edge = x

    while (edge > left && edge < right && heightOf(host, edge, y) > 0) {
      edge += side * 0.01
    }

    return {
      x: edge + side * size * 0.16,
      y,
      z: middleOf(host),
      size,
      side,
    }
  })
}

/** One shoe goes under each foot. A broad bottom without feet gets two. */
function placeShoes({ size }: StickerStep, { body, limbs, lumps }: Clay): Copy[] {
  const boxes = [
    ...lumps.map((lump) => (lump.kind === 'cushion' ? lump.swell.bounds : outline(lump.path, lump.radius))),
    ...limbs.map((limb) => outline(limb.path, limb.radius * 0.85)),
  ]
  const floor = min(...boxes.map((box) => box[1]))
  const ceiling = max(...boxes.map((box) => box[3]))
  const near = floor + (ceiling - floor) * 0.1
  const [left, low, right, high] = body.kind === 'cushion' ? body.swell.bounds : body.bounds
  const middle = body.kind === 'cushion' ? (left + right) / 2 : 0
  const sticks = [
    ...lumps.flatMap((lump) => (lump.kind === 'coil' && !lump.on ? [lump] : [])),
    ...limbs.map((limb) => ({
      path: limb.path.map(([x, y]) => [x, y, 0] as const),
      radius: limb.radius,
    })),
  ]
  const ends = sticks.flatMap(({ path, radius }) =>
    [path[0]!, path.at(-1)!]
      .filter(([, y]) => y - radius < near)
      .map(([x, y, z]): Copy => {
        const side = x < middle ? -1 : 1

        return {
          x: x + side * size * 0.05,
          y: y - size * 0.02,
          z,
          size,
          side,
        }
      }),
  )

  if (ends.length) {
    return ends
  }

  function bottom(x: number) {
    for (let y = low; y < high; y += 0.01) {
      if (heightOf(body, x, y) > 0) {
        return y
      }
    }

    return Infinity
  }

  // Whatever touches the table is a foot.
  const feet: [number, number][] = []
  let isFoot = false

  for (let x = left; x <= right + 0.01; x += 0.01) {
    if (bottom(x) >= low + (high - low) * 0.09) {
      isFoot = false
    } else if (isFoot) {
      feet.at(-1)![1] = x
    } else {
      feet.push([x, x])
      isFoot = true
    }
  }

  const [only] = feet
  const center = only ? (only[0] + only[1]) / 2 : (left + right) / 2
  const places =
    feet.length > 1
      ? feet.slice(0, 6).map(([from, to]) => (from + to) / 2)
      : [-1, 1].map((side) => center + side * max(size * 0.55, (right - left) * 0.2))
  const fitted =
    feet.length > 1 ? min(size, 1.2 * min(...places.slice(1).map((place, i) => place - places[i]!))) : size

  return places.map((x) => ({
    x,
    y: min(bottom(x), low + (high - low) * 0.25) - fitted * 0.12,
    z: 0,
    size: fitted,
    side: x < (left + right) / 2 ? -1 : 1,
  }))
}

export { createSolid, findNearest, sculpt, sculptSlowly }
export type { Layer, Sculpture }
