import { TAU, clamp, createRng, lerp, loopNoise, radiusAtAngle } from '@meowsora/bloub-core/internal'
import { spaceEvenly } from './shapes.js'
import type { Figure } from './figure.js'
import type { Pile } from './materials.js'

/** Fiber attributes ready to upload, with farther fibers first. */
interface Fur {
  data: Float32Array
  count: number
}

/** Triangle mesh of a body. Each corner has a position, its distance to the outline and a normal. */
interface Skin {
  data: Float32Array
  indices: Uint16Array
}

interface SurfacePoint {
  x: number
  y: number
  z: number
  nx: number
  ny: number
  nz: number
  /** Distance from the center to the outline, from 0 to 1. */
  rho: number
}

/** Neighboring fibers that lean the same way. */
interface Tuft {
  x: number
  y: number
  shade: number
  turn: number
  length: number
}

/** Root of a fiber and what its direction depends on. */
interface Root {
  at: SurfacePoint
  tuft: Tuft
  /** Closeness to the outline, from 0 to 1. */
  edge: number
  /** Disorder around the crown. */
  tousle: number
}

/** What a kind of coat decides about one fiber. */
interface Strand {
  /** Turn away from the combed direction, in radians. */
  turn: number
  /** Brightness from -1 to 1. */
  shade: number
  /** Combed direction. By default the fibers run outward from the crown and down. */
  comb?: readonly [number, number]
  /** Length relative to the other fibers. */
  length?: number
  /** Layer or direction of the curl for the shader. Random when omitted. */
  kind?: number
  /** Start of the curl for the shader. Random when omitted. */
  phase?: number
  /** Drawn on top of fibers with less. */
  lift?: number
}

/** Height of the floor below the center of the body, in body units. */
const GROUND = 0.96

/** Depth of the body toward the viewer, in body units. */
const DEPTH = 0.86

/** Floats per fiber in `Fur.data`. */
const FIBER_STRIDE = 16

/** Floats per corner in `Skin.data`. */
const SKIN_STRIDE = 7

// Fibers behind the outline thicken the edge of the coat.
const WRAP = 0.16

/** Curls stay this large at every size, because fewer and larger ones would look like stones. */
const RINGLETS = 420

/** Locate a point on the inflated body from an outline angle and a facing between -1 and 1. */
function surfaceAt({ radii, y, refined }: Figure, angle: number, facing: number): SurfacePoint {
  const rho = Math.sqrt(Math.max(0, 1 - facing * facing))
  const step = TAU / radii.length
  const radius = radiusAtAngle(radii, angle)
  const crease = refined ? rho * rho * (3 - 2 * rho) : 1
  const slope =
    (crease * (radiusAtAngle(radii, angle + step) - radiusAtAngle(radii, angle - step))) / (2 * step)
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const ex = cos + (slope / radius) * sin
  const ey = sin - (slope / radius) * cos
  const length = Math.hypot(ex, ey)
  let nx = (ex / length) * rho
  let ny = (ey / length) * rho
  let nz = facing / DEPTH
  const size = Math.hypot(nx, ny, nz)
  nx /= size
  ny /= size
  nz /= size

  return {
    x: cos * radius * rho,
    y: sin * radius * rho + y,
    z: facing * DEPTH,
    nx,
    ny,
    nz,
    rho,
  }
}

/**
 * Turn equal shares into angles that cut a body into equal areas. Equal angles would crowd the
 * fibers where a long outline comes close to its center.
 */
function createSpread({ radii, refined }: Figure) {
  if (!refined) {
    return (share: number) => TAU * share
  }

  const count = radii.length
  const areas = [0]

  for (const [i, radius] of radii.entries()) {
    const next = radii[(i + 1) % count]!
    areas.push(areas[i]! + radius * radius + radius * next + next * next)
  }

  return (share: number) => {
    const area = share * areas[count]!
    let low = 0
    let high = count - 1

    while (low < high) {
      const middle = (low + high + 1) >> 1

      if (areas[middle]! <= area) {
        low = middle
      } else {
        high = middle - 1
      }
    }

    return ((low + (area - areas[low]!) / (areas[low + 1]! - areas[low]!)) / count) * TAU
  }
}

/** Gather the coat into tufts and return a function that finds the nearest one. */
function createTufts(count: number, place: (i: number) => SurfacePoint, random: () => number) {
  const tufts = Array.from({ length: count }, (_, i): Tuft => {
    const { x, y } = place(i)

    return {
      x,
      y,
      shade: random() * 2 - 1,
      turn: (random() * 2 - 1) * 0.42,
      length: random() * 2 - 1,
    }
  })

  // Bucket the tufts so the nearest one is found without scanning them all.
  const cell = Math.sqrt((Math.PI * 1.1) / count) * 1.6
  const buckets = new Map<number, Tuft[]>()

  function locate(column: number, row: number) {
    return column * 4096 + row
  }

  for (const tuft of tufts) {
    const id = locate(Math.floor(tuft.x / cell), Math.floor(tuft.y / cell))
    const bucket = buckets.get(id)

    if (bucket) {
      bucket.push(tuft)
    } else {
      buckets.set(id, [tuft])
    }
  }

  return (x: number, y: number) => {
    const column = Math.floor(x / cell)
    const row = Math.floor(y / cell)
    let best = tufts[0]!
    let distance = Infinity

    for (let i = column - 1; i <= column + 1; i++) {
      for (let j = row - 1; j <= row + 1; j++) {
        for (const tuft of buckets.get(locate(i, j)) ?? []) {
          const d = (tuft.x - x) ** 2 + (tuft.y - y) ** 2

          if (d < distance) {
            distance = d
            best = tuft
          }
        }
      }
    }

    return best
  }
}

/** Smooth noise from about -1 to 1 for the wisps of a coat. */
function drift(x: number, y: number, scale: number, phase: number) {
  return (
    Math.sin(x * scale + phase + 1.9 * Math.sin(y * scale * 0.83 + phase * 1.7)) *
    Math.cos(y * scale * 1.13 - phase + 1.6 * Math.sin(x * scale * 0.71 + phase * 2.3))
  )
}

const STRANDS: Record<Pile['flow'], (root: Root, random: () => number) => Strand> = {
  fall: ({ at, tuft, edge, tousle }, random) => ({
    turn:
      tuft.turn * (1 + tousle * 2) +
      loopNoise(at.x * 1.7 + at.y * 0.9, 1.9, 0.6) * lerp(0.34, 0.08, edge) +
      loopNoise(at.y * 2.3 - at.x * 0.7, 2.3, 2.2) * lerp(0.3, 0.06, edge) +
      (random() * 2 - 1) * (0.24 + tousle),
    shade: tuft.shade,
  }),
  wisps({ at, tuft, edge, tousle }, random) {
    const broad = drift(at.x, at.y, 3.1, 0.7)
    const locks = drift(at.x, at.y, 7.3, 2.1)
    const fine = drift(at.x, at.y, 19, 4.4)
    const share = random()

    // A short dense undercoat, the coat itself and a few longer guard hairs.
    const layer = share < 0.34 ? 0 : share < 0.88 ? 1 : 2

    return {
      turn:
        (broad * 0.6 + locks * 0.55 + fine * 0.35) * lerp(1, 0.4, edge) +
        tuft.turn * 0.7 +
        (random() * 2 - 1) * (0.42 + tousle * 0.5),
      shade: clamp(locks * 0.5 + fine * 0.55 + tuft.shade * 0.3, -1, 1),
      length: [0.55, 1, 1.22][layer]!,
      kind: layer,
      lift: layer * 0.35,
    }
  },
  ringlets: ({ tuft }, random) => ({
    turn: tuft.turn * 7.5 + (random() * 2 - 1) * 0.12,
    shade: tuft.shade,
    kind: tuft.length > 0 ? 1 : -1,
    phase: tuft.turn,
  }),
  nap: ({ at, edge }, random) => ({
    turn: drift(at.x, at.y, 2.2, 1.4) * 1.1 + (random() * 2 - 1) * 0.7,
    shade: clamp(drift(at.x, at.y, 3.4, 0.9) * 0.8 + drift(at.x, at.y, 9, 3.1) * 0.35, -1, 1),
    comb: [lerp(0.35, at.nx, edge), lerp(1, at.ny, edge)],
  }),
}

/** Tufts for each fiber of a full coat. */
function countTufts(flow: Pile['flow'], count: number) {
  return flow === 'ringlets' ? RINGLETS : Math.max(24, Math.round(count / (flow === 'fall' ? 26 : 40)))
}

function growFur(figure: Figure, pile: Pile, count: number, seed = 0x70f7): Fur {
  const { flow } = pile
  const random = createRng(seed)
  const spread = createSpread(figure)

  function place(i: number, jitter = 0) {
    return surfaceAt(
      figure,
      spread((0.5 + i * 0.5698402909980532 + jitter) % 1),
      1 - ((0.5 + i * 0.7548776662466927 + jitter) % 1) * (1 + WRAP),
    )
  }

  const nearest = createTufts(countTufts(flow, count), place, random)

  // The coat fans out from the root of the antenna and falls over the face. Shorter ones have a small
  // whorl on the forehead instead.
  const crown =
    flow === 'fall' ? { x: -0.03, y: figure.top + 0.19 } : { x: -0.24, y: lerp(figure.top, figure.y, 0.42) }
  const values = new Float32Array(count * FIBER_STRIDE)
  const depths = new Float64Array(count)

  for (let i = 0; i < count; i++) {
    // Fine and short fibers would show the regular pattern of the roots.
    const at = place(i, flow === 'fall' ? 0 : random() * 0.013)
    const tuft = nearest(at.x, at.y)
    const dx = at.x - crown.x
    const dy = at.y - crown.y
    const away = Math.hypot(dx, dy) || 1
    const edge = clamp((at.rho - 0.55) / 0.45)

    // Fibers at the crown point every way, which hides the parting.
    const tousle = Math.exp(-(away * away) * 14) * 2.6
    const strand = STRANDS[flow]({ at, tuft, edge, tousle }, random)

    // Comb outward from the crown, along the outline near the edge, and down with gravity.
    const [cx, cy] = strand.comb ?? [
      lerp(dx / away, at.nx, edge * 0.7),
      lerp(dy / away, at.ny, edge * 0.7) + 0.3 * (1 - edge),
    ]
    const cos = Math.cos(strand.turn)
    const sin = Math.sin(strand.turn)
    const x = cx * cos - cy * sin
    const y = cx * sin + cy * cos
    const size = Math.hypot(x, y) || 1

    // A few long flyaways keep the outline from looking trimmed.
    const stray = random() < 0.06 ? 1.35 : 1
    const length = (0.78 + random() * 0.44) * (1 + tuft.length * 0.12) * stray

    // Upstream fibers overlap the roots of those they fall over, like shingles.
    depths[i] = Math.min(at.z, 0) * 8 - away + (strand.lift ?? 0)
    values.set(
      [
        at.x,
        at.y,
        at.z,
        length * (strand.length ?? 1),
        at.nx,
        at.ny,
        at.nz,
        0.75 + random() * 0.5,
        x / size,
        y / size,
        tuft.x - at.x,
        tuft.y - at.y,
        random() * 2 - 1,
        strand.kind ?? random() * 2 - 1,
        strand.phase ?? random(),
        strand.shade,
      ],
      i * FIBER_STRIDE,
    )
  }

  // Painter's order, from the far side of the outline to the crown.
  const order = Array.from(depths.keys()).sort((a, b) => depths[a]! - depths[b]!)
  const data = new Float32Array(count * FIBER_STRIDE)

  for (const [i, from] of order.entries()) {
    data.set(values.subarray(from * FIBER_STRIDE, (from + 1) * FIBER_STRIDE), i * FIBER_STRIDE)
  }

  return { data, count }
}

/** Build the skin under the fibers, or the whole body of a smooth material. */
function createSkin(figure: Figure): Skin {
  const { radii, refined, surface } = figure
  const rings = surface ? 22 : 14
  const spokes = surface ? 192 : refined ? 128 : 64
  const angles =
    surface || refined
      ? spaceEvenly(radii, spokes)
      : Array.from({ length: spokes }, (_, i) => (i / spokes) * TAU)

  // A smooth body has one more ring outside the outline, where its edge fades out.
  const last = surface ? rings + 1 : rings
  const data = new Float32Array((last + 1) * spokes * SKIN_STRIDE)
  const indices: number[] = []

  for (let ring = 0; ring <= last; ring++) {
    const facing = Math.cos((Math.min(ring, rings) / rings) * (Math.PI / 2))

    for (const [spoke, angle] of angles.entries()) {
      const at = surfaceAt(figure, angle, facing)
      const inset = ring > rings ? -1 : (1 - at.rho) * radiusAtAngle(radii, angle)
      data.set([at.x, at.y, at.z, inset, at.nx, at.ny, at.nz], (ring * spokes + spoke) * SKIN_STRIDE)

      if (ring < last) {
        const next = (spoke + 1) % spokes
        const a = ring * spokes + spoke
        const b = ring * spokes + next
        indices.push(a, b, a + spokes, b, b + spokes, a + spokes)
      }
    }
  }

  return { data, indices: new Uint16Array(indices) }
}

export { DEPTH, FIBER_STRIDE, GROUND, SKIN_STRIDE, createSkin, growFur, surfaceAt }
export type { Fur, Skin, SurfacePoint }
