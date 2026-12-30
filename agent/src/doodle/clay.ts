// Ported from claykit.js of claymation by Narinthon Yangngam (MIT). See THIRD_PARTY_NOTICES.md.

/** Distance from a point to the surface of a lump of clay, negative inside. */
type Field = (x: number, y: number, z: number) => number

/** Point as x, y and z. */
type Point = readonly [number, number, number]

/** Part of a rolled coil between two points. */
interface Segment {
  /** Middle of the part, and a radius around it that holds all of it. */
  middle: Point
  bound: number
  from: Point
  /** Way to the other end, and its squared length. */
  way: Point
  squared: number
  /** Radius at the start, and how much it grows. */
  radius: number
  growth: number
}

/** Neighboring parts that are skipped together when they are far away. */
interface Run {
  middle: Point
  bound: number
  segments: Segment[]
}

function ball(cx: number, cy: number, cz: number, radius: number): Field {
  return (x, y, z) => Math.hypot(x - cx, y - cy, z - cz) - radius
}

function ellipsoid(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number): Field {
  const least = Math.min(rx, ry, rz)

  return (x, y, z) => {
    const px = (x - cx) / rx
    const py = (y - cy) / ry
    const pz = (z - cz) / rz
    const k0 = Math.sqrt(px * px + py * py + pz * pz)
    const k1 = Math.sqrt((px / rx) ** 2 + (py / ry) ** 2 + (pz / rz) ** 2)

    return k1 === 0 ? -least : (k0 * (k0 - 1)) / k1
  }
}

/** Block with rounded edges, given by its middle and its half sizes. */
function block(
  cx: number,
  cy: number,
  cz: number,
  hx: number,
  hy: number,
  hz: number,
  round: number,
): Field {
  return (x, y, z) => {
    const qx = Math.abs(x - cx) - hx + round
    const qy = Math.abs(y - cy) - hy + round
    const qz = Math.abs(z - cz) - hz + round

    return (
      Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) +
      Math.min(Math.max(qx, qy, qz), 0) -
      round
    )
  }
}

/** Disk or tower that stands upright, given by its middle. */
function cylinder(
  cx: number,
  cy: number,
  cz: number,
  radius: number,
  halfHeight: number,
  round: number,
): Field {
  return (x, y, z) => {
    const dx = Math.hypot(x - cx, z - cz) - radius + round
    const dy = Math.abs(y - cy) - halfHeight + round

    return Math.min(Math.max(dx, dy), 0) + Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) - round
  }
}

/** Upright cone with rounded edges. It stands on `cy` and narrows from the radius `rb` to `rt`. */
function cone(
  cx: number,
  cy: number,
  cz: number,
  rb: number,
  rt: number,
  height: number,
  edge: number,
): Field {
  const round = Math.max(1e-4, Math.min(edge, rb, height / 2))
  const half = height / 2 - round
  const r1 = rb - round
  const r2 = Math.max(rt - round, 0)
  const middle = cy + height / 2
  const kx = r2 - r1
  const ky = 2 * half
  const squared = kx * kx + ky * ky

  return (x, y, z) => {
    const qx = Math.hypot(x - cx, z - cz)
    const qy = y - middle
    const ax = qx - Math.min(qx, qy < 0 ? r1 : r2)
    const ay = Math.abs(qy) - half
    const share = Math.max(0, Math.min(1, ((r2 - qx) * kx + (half - qy) * ky) / squared))
    const bx = qx - r2 + kx * share
    const by = qy - half + ky * share
    const side = bx < 0 && ay < 0 ? -1 : 1

    return side * Math.sqrt(Math.min(ax * ax + ay * ay, bx * bx + by * by)) - round
  }
}

/** Clay rolled along some points. It is `r0` thick at the start and `r1` at the end. */
function coil(points: readonly Point[], r0: number, r1 = r0): Field {
  const count = points.length - 1
  const segments = Array.from({ length: count }, (_, i): Segment => {
    const from = points[i]!
    const to = points[i + 1]!
    const radius = r0 + ((r1 - r0) * i) / count
    const last = r0 + ((r1 - r0) * (i + 1)) / count
    const way: Point = [to[0] - from[0], to[1] - from[1], to[2] - from[2]]

    return {
      middle: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2],
      bound: Math.hypot(...way) / 2 + Math.max(radius, last),
      from,
      way,
      squared: way[0] ** 2 + way[1] ** 2 + way[2] ** 2,
      radius,
      growth: last - radius,
    }
  })
  const runs: Run[] = []

  for (let i = 0; i < count; i += 8) {
    const run = segments.slice(i, i + 8)
    const middle: [number, number, number] = [0, 0, 0]

    for (const segment of run) {
      middle[0] += segment.middle[0] / run.length
      middle[1] += segment.middle[1] / run.length
      middle[2] += segment.middle[2] / run.length
    }

    runs.push({
      middle,
      bound: Math.max(
        ...run.map(
          (segment) =>
            Math.hypot(
              segment.middle[0] - middle[0],
              segment.middle[1] - middle[1],
              segment.middle[2] - middle[2],
            ) + segment.bound,
        ),
      ),
      segments: run,
    })
  }

  return (x, y, z) => {
    let distance = Infinity

    function isFar(part: { middle: Point; bound: number }) {
      const reach = distance + part.bound

      return (
        reach <= 0 ||
        (x - part.middle[0]) ** 2 + (y - part.middle[1]) ** 2 + (z - part.middle[2]) ** 2 >= reach * reach
      )
    }

    for (const run of runs) {
      if (isFar(run)) {
        continue
      }

      for (const segment of run.segments) {
        if (isFar(segment)) {
          continue
        }

        const { from, way, squared, radius, growth } = segment
        const px = x - from[0]
        const py = y - from[1]
        const pz = z - from[2]
        const share =
          squared > 0 ? Math.max(0, Math.min(1, (px * way[0] + py * way[1] + pz * way[2]) / squared)) : 0
        distance = Math.min(
          distance,
          Math.hypot(px - way[0] * share, py - way[1] * share, pz - way[2] * share) -
            (radius + growth * share),
        )
      }
    }

    return distance
  }
}

function union(...fields: readonly Field[]): Field {
  return (x, y, z) => {
    let distance = Infinity

    for (const field of fields) {
      distance = Math.min(distance, field(x, y, z))
    }

    return distance
  }
}

/** Melt pieces into each other. `reach` is how far the seam goes, and 0 leaves a hard one. */
function blend(reach: number, ...fields: readonly Field[]): Field {
  return (x, y, z) => {
    let distance = fields[0]!(x, y, z)

    for (let i = 1; i < fields.length; i++) {
      const other = fields[i]!(x, y, z)
      const share = Math.max(reach - Math.abs(distance - other), 0) / reach
      distance = Math.min(distance, other) - share * share * reach * 0.25
    }

    return distance
  }
}

/** Scoop one piece out of another. */
function carve(reach: number, field: Field, tool: Field): Field {
  return (x, y, z) => {
    const a = field(x, y, z)
    const b = -tool(x, y, z)
    const share = Math.max(reach - Math.abs(a - b), 0) / reach

    return Math.max(a, b) + share * share * reach * 0.25
  }
}

function intersect(a: Field, b: Field): Field {
  return (x, y, z) => Math.max(a(x, y, z), b(x, y, z))
}

function move(field: Field, dx: number, dy: number, dz: number): Field {
  return (x, y, z) => field(x - dx, y - dy, z - dz)
}

/** Turn a piece in the plane of the paper. */
function rotate(field: Field, angle: number): Field {
  const c = Math.cos(-angle)
  const s = Math.sin(-angle)

  return (x, y, z) => field(c * x - s * y, s * x + c * y, z)
}

export { ball, blend, block, carve, coil, cone, cylinder, ellipsoid, intersect, move, rotate, union }
export type { Field, Point }
