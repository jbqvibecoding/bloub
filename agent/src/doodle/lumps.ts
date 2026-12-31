// Ported from claydoodle.js of claymation by Narinthon Yangngam (MIT). See THIRD_PARTY_NOTICES.md.

import { blend, coil } from './clay.js'
import { boxOf, lengthOf } from './strokes.js'
import { createFront, createSampler, drape, swell } from './swell.js'
import type { Field, Point } from './clay.js'
import type { Crayon } from './crayons.js'
import type { Box, Place } from './strokes.js'
import type { Height, Sample, Swell } from './swell.js'

/** What a solid looks like from the front at one place. */
interface Glimpse {
  /** Rough distance to the silhouette, positive inside. Everything else counts only there. */
  edge: number
  /** Height of the front. */
  z: number
  /** Direction in which the front faces, of any length. */
  nx: number
  ny: number
  nz: number
}

/** Lump of clay as seen from the front. */
interface Solid {
  /** Left, bottom, right and top. */
  bounds: Box
  /** Look at one place and write down what is there. */
  look(x: number, y: number, glimpse: Glimpse): void
}

interface CommonLump {
  crayon: Crayon
  /** The line that it follows. */
  trace: readonly Place[]
  bounds: Box
  /** The lump that it lies on. */
  on: Lump | null
  solid: Solid
}

/** Closed line that was blown up. */
interface Cushion extends CommonLump {
  kind: 'cushion'
  swell: Swell
  sample: Sample
  /** Height of its front, or 0 beside it. */
  surface: Height
  peak: number
  /** Flatness from front to back. */
  depth: number
  /** Height of its middle. */
  middle: number
}

/** Open line that was rolled. */
interface Coil extends CommonLump {
  kind: 'coil'
  path: readonly Point[]
  radius: number
}

type Lump = Cushion | Coil

/** Clay that was pulled out of the body. */
interface Limb {
  path: readonly Place[]
  radius: number
  field: Field
  bounds: Box
}

/** Where a new line meets a lump: the place along the line, and the point of the lump that it misses. */
interface Joint {
  index: number
  gap: number
  to: Place | null
}

/** Radius of an ordinary line that is a body of its own. */
const LINE = 0.055

/** How often the heights of an arm are evened out before anyone looks at it. */
const MELT = 14

/** Points around a silhouette on which a cushion is a little larger than its field. */
const MARGIN = 3

/** The last lump that holds enough of a line, so that a knob goes on the door and the door on the house. */
function findHost(lumps: readonly Lump[], points: readonly Place[], share: number) {
  for (let i = lumps.length - 1; i >= 0; i--) {
    const lump = lumps[i]!

    if (
      lump.kind === 'cushion' &&
      points.filter(([x, y]) => lump.surface(x, y) > 0).length >= points.length * share
    ) {
      return lump
    }
  }

  return null
}

/** Look at a cushion whose middle lies on `base`. */
function createCushionSolid(
  sample: Sample,
  depth: number,
  bounds: Box,
  base: Height | number,
  step: number,
): Solid {
  return {
    bounds,
    look(x, y, glimpse) {
      const [u, ux, uy] = sample(x, y)
      glimpse.edge = u / Math.max(Math.hypot(ux, uy), 1e-3)

      if (u <= 0) {
        return
      }

      const half = Math.sqrt(u)
      const rise = (2 * half) / depth
      glimpse.nx = -ux
      glimpse.ny = -uy
      glimpse.nz = rise

      if (typeof base === 'number') {
        glimpse.z = base + depth * half
      } else {
        glimpse.z = base(x, y) + depth * half
        glimpse.nx -= (rise * (base(x + step, y) - base(x - step, y))) / (2 * step)
        glimpse.ny -= (rise * (base(x, y + step) - base(x, y - step))) / (2 * step)
      }
    },
  }
}

/** Blow a closed line up. It lies on what it was drawn on, and the first one is the body. */
function createCushion(points: readonly Place[], crayon: Crayon, lumps: readonly Lump[]): Cushion {
  const shape = swell(points)
  const sample = createSampler(shape)
  const [left, bottom, right, top] = shape.bounds
  const margin = shape.cell * MARGIN
  const room: Box = [left - margin, bottom - margin, right + margin, top + margin]

  // The body is pressed onto the table a little.
  const bounds: Box = lumps.length
    ? room
    : [left - margin, bottom + (top - bottom) * 0.022, right + margin, top + margin]
  const on = findHost(lumps, points, 0.85)
  const depth = on ? 0.42 : 0.82
  const half = depth * Math.sqrt(shape.peak)
  const front = createFront(sample, depth)
  const common = {
    kind: 'cushion',
    crayon,
    trace: points,
    bounds,
    swell: shape,
    sample,
    depth,
  } as const

  if (on) {
    const ground = drape(on.surface, on.peak, shape)

    // Pressed in a little, but a small dot not right out of sight.
    const sunk: Height = (x, y) => {
      const height = ground(x, y)

      return height - Math.min(height * 0.03, half * 0.35)
    }

    return {
      ...common,
      on,
      surface: (x, y) => (sample(x, y)[0] > 0 ? sunk(x, y) + front(x, y) : 0),
      peak: half + on.peak,
      middle: 0,
      solid: createCushionSolid(sample, depth, room, sunk, shape.cell),
    }
  }

  // Drawn half over something, it is stuck on in front, or it would sink into it.
  const under = findHost(lumps, points, 0.3)
  const middle = under ? under.peak * 0.75 : 0

  return {
    ...common,
    on,
    surface: middle ? (x, y) => (sample(x, y)[0] > 0 ? middle + front(x, y) : 0) : front,
    peak: middle + half,
    middle,
    solid: createCushionSolid(sample, depth, room, middle, shape.cell),
  }
}

/** Look at a roll of clay along some points. It is `r0` thick at the start and `r1` at the end. */
function createCoilSolid(path: readonly Point[], r0: number, r1: number, bounds: Box): Solid {
  const count = path.length - 1

  return {
    bounds,
    look(x, y, glimpse) {
      let edge = -Infinity
      let front = -Infinity

      for (let i = 0; i < count; i++) {
        const [ax, ay, az] = path[i]!
        const [bx, by, bz] = path[i + 1]!
        const long = Math.hypot(bx - ax, by - ay) || 1e-9
        const ux = (bx - ax) / long
        const uy = (by - ay) / long
        const along = (x - ax) * ux + (y - ay) * uy
        const beside = (y - ay) * ux - (x - ax) * uy
        const share = Math.max(0, Math.min(1, along / long))
        const radius = r0 + ((r1 - r0) * (i + share)) / count
        edge = Math.max(edge, radius - Math.hypot(along - share * long, beside))
        const reach = Math.sqrt(Math.max(radius * radius - beside * beside, 0))

        // A ball that moves along the line covers its path. Where the line climbs, the one that comes
        // farthest to the front at this place is a little ahead.
        const slope = (bz - az) / long
        const center = Math.max(0, Math.min(long, along + (reach * slope) / Math.hypot(1, slope)))
        const off = along - center

        if (Math.abs(off) < reach) {
          const rise = Math.sqrt(reach * reach - off * off)
          const z = az + center * slope + rise

          if (z > front) {
            front = z
            glimpse.nx = off * ux - beside * uy
            glimpse.ny = off * uy + beside * ux
            glimpse.nz = rise
          }
        }
      }

      glimpse.edge = edge
      glimpse.z = front
    },
  }
}

/** Even out the heights along a line. */
function relax(path: readonly Point[], passes: number): Point[] {
  let even = [...path]

  for (let pass = 0; pass < passes; pass++) {
    const last = even
    even = last.map(([x, y, z], i): Point => [
      x,
      y,
      (z * 2 + (last[i - 1]?.[2] ?? z) + (last[i + 1]?.[2] ?? z)) / 4,
    ])
  }

  return even
}

/** Roll an open line. The first line is the body of a stick figure. */
function createCoil(points: readonly Place[], crayon: Crayon, width: number, lumps: readonly Lump[]): Coil {
  const [body] = lumps
  const thick = (body ? LINE : LINE * 1.35) * width
  const on = findHost(lumps, points, 1)
  const ground = on ?? body
  const held = points.map(([x, y]) => (ground?.kind === 'cushion' ? ground.surface(x, y) : 0))
  const path = relax(
    points.map(([x, y], i): Point => [x, y, on ? held[i]! + thick * 0.15 : held[i]! * 0.75]),
    on ? 0 : 3,
  )

  const radius = on ? thick * 0.62 : thick
  const [left, bottom, right, top] = boxOf(points)
  const margin = radius * 1.4
  const bounds: Box = [left - margin, bottom - (body ? margin : radius * 0.9), right + margin, top + margin]

  return {
    kind: 'coil',
    crayon,
    trace: points,
    bounds,
    on,
    path,
    radius,

    // An arm would show a step where it leaves the body.
    solid: createCoilSolid(relax(path, on ? 0 : MELT), radius, body && !on ? radius * 0.82 : radius, [
      left - margin,
      bottom - margin,
      right + margin,
      top + margin,
    ]),
  }
}

/** Find where a new line meets the clay that is there already. */
function findJoint(points: readonly Place[], lumps: readonly Lump[]): Joint | null {
  let best: Joint | null = null

  for (const lump of lumps) {
    for (const [index, [x, y]] of points.entries()) {
      const deep = lump.kind === 'cushion' ? lump.surface(x, y) : 0
      let gap = deep > 0 ? -deep : Infinity
      let to: Place | null = null

      if (!deep) {
        for (const place of lump.trace) {
          const distance = Math.hypot(place[0] - x, place[1] - y)

          if (distance < gap) {
            gap = distance
            to = place
          }
        }
      }

      if (!best || gap < best.gap) {
        best = {
          index,
          gap,
          to,
        }
      }
    }
  }

  return best
}

/**
 * Bring a line to its neighbor. Hands leave gaps, so an open line that ends just short of the clay is
 * drawn on until it touches, and a head just short of its body is moved up to it.
 */
function join(points: readonly Place[], isClosed: boolean, lumps: readonly Lump[]): readonly Place[] {
  const joint = findJoint(points, lumps)

  if (!joint?.to) {
    return points
  }

  const { index, gap, to } = joint
  const isNear = gap > LINE * 0.4 && gap < 0.24
  const isStart = isNear && index < 2
  const isEnd = isNear && !isStart && index > points.length - 3

  if (!isClosed) {
    return isStart ? [to, ...points] : isEnd ? [...points, to] : points
  }

  if (gap >= 0.16) {
    return points
  }

  const [x, y] = points[isStart ? 0 : isEnd ? points.length - 1 : index]!
  const reach = (gap + LINE) / Math.max(gap, 1e-6)
  const dx = (to[0] - x) * reach
  const dy = (to[1] - y) * reach

  return points.map(([u, v]): Place => [u + dx, v + dy])
}

/** Radius of a limb. A longer one gets thinner, and a second leg is as thick as the first one. */
function sizeLimb(path: readonly Place[], { bounds }: Lump, limbs: readonly Limb[]): number {
  const [left, bottom, right, top] = bounds
  const size = Math.max(right - left, top - bottom)

  function isLeg(line: readonly Place[]) {
    return line.at(-1)![1] < bottom
  }

  const twin = isLeg(path) ? limbs.find((limb) => isLeg(limb.path)) : undefined

  return twin ? twin.radius : (size * 0.12) / Math.sqrt(1 + lengthOf(path) / size)
}

/** Pull a limb out of the body along a path. A second leg gets as thick as the first one. */
function createLimb(path: readonly Place[], body: Lump, limbs: readonly Limb[]): Limb {
  const radius = sizeLimb(path, body, limbs)
  const tip = radius * 0.72
  const [x0, y0, x1, y1] = boxOf(path)
  const margin = radius * 1.5
  const [ex, ey] = path.at(-1)!

  return {
    path,
    radius,
    field: blend(
      radius * 0.6,
      coil(
        path.map(([x, y]): Point => [x, y, 0]),
        radius,
        tip,
      ),
      (x, y, z) => Math.hypot(x - ex, y - ey, z) - tip * 1.18,
    ),
    bounds: [x0 - margin, y0 - margin, x1 + margin, y1 + margin],
  }
}

/** The body as a distance, so that limbs can melt into it. */
function createField(body: Lump): Field {
  if (body.kind === 'coil') {
    return coil(body.path, body.radius)
  }

  const { sample, depth } = body

  return (x, y, z) => {
    const height = z / depth
    const [u, ux, uy] = sample(x, y)

    return (
      (depth * (height * height - u)) / (2 * Math.sqrt(height * height + (ux * ux + uy * uy) / 4 + 1e-7))
    )
  }
}

/** Look at the body together with the limbs that were pulled out of it. */
function createBodySolid(body: Lump, limbs: readonly Limb[]): Solid {
  if (!limbs.length) {
    return body.solid
  }

  const [left, bottom, right, top] = body.bounds
  const reach = 0.09 * Math.max(right - left, top - bottom)
  const field = createField(body)
  const pulled = limbs.map((limb) => limb.field)
  const whole = blend(reach, field, ...pulled)
  const bounds = limbs.reduce<Box>(
    (all, limb) => [
      Math.min(all[0], limb.bounds[0]),
      Math.min(all[1], limb.bounds[1]),
      Math.max(all[2], limb.bounds[2]),
      Math.max(all[3], limb.bounds[3]),
    ],
    body.solid.bounds,
  )
  const step = reach * 0.05

  return {
    bounds,
    look(x, y, glimpse) {
      body.solid.look(x, y, glimpse)
      const alone = glimpse.edge
      const start = alone > 0 ? glimpse.z : 0
      const own = field(x, y, start)

      // Away from the limbs the body keeps its own shape.
      if (alone > 0 && pulled.every((limb) => limb(x, y, start) - own > reach)) {
        return
      }

      const level = whole(x, y, 0)
      glimpse.edge = -level

      if (level >= 0) {
        return
      }

      // The front moves only outward where clay is added.
      let low = start
      let high = start + reach

      while (whole(x, y, high) < 0) {
        low = high
        high += reach
      }

      for (let pass = 0; pass < 12; pass++) {
        const middle = (low + high) / 2

        if (whole(x, y, middle) < 0) {
          low = middle
        } else {
          high = middle
        }
      }

      const z = (low + high) / 2
      glimpse.z = z
      glimpse.nx = whole(x + step, y, z) - whole(x - step, y, z)
      glimpse.ny = whole(x, y + step, z) - whole(x, y - step, z)
      glimpse.nz = whole(x, y, z + step) - whole(x, y, z - step)
    },
  }
}

/** Height of a roll of clay at a place, or 0 beside it. */
function heightAlong(path: readonly (Place | Point)[], radius: number, x: number, y: number) {
  let best = 0

  // The start counts on its own as well, because it can stand out from where the line goes on.
  for (let i = 0; i < path.length; i++) {
    const [ax, ay, az = 0] = path[Math.max(i - 1, 0)]!
    const [bx, by, bz = 0] = path[i]!
    const ex = bx - ax
    const ey = by - ay
    const share = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)))
    const distance = Math.hypot(x - ax - ex * share, y - ay - ey * share) / radius

    if (distance < 1) {
      best = Math.max(best, az + (bz - az) * share + radius * Math.sqrt(1 - distance * distance))
    }
  }

  return best
}

/** Height of the front of a lump at a place, or 0 beside it. */
function heightOf(lump: Lump, x: number, y: number) {
  return lump.kind === 'cushion' ? lump.surface(x, y) : heightAlong(lump.path, lump.radius, x, y)
}

export {
  LINE,
  createBodySolid,
  createCoil,
  createCushion,
  createLimb,
  heightAlong,
  heightOf,
  join,
  sizeLimb,
}
export type { Coil, Cushion, Glimpse, Limb, Lump, Solid }
