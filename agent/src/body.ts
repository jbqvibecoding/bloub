import { TAU, clamp, createRng, lerp, loopNoise, radiusAtAngle } from '@meowsora/bloub-core/internal'
import { createBed, growthOf } from './doodle/bed.js'
import { RELIEF_SIZE, toPlace } from './doodle/relief.js'
import { spaceEvenly } from './shapes.js'
import type { Bed } from './doodle/bed.js'
import type { Relief } from './doodle/relief.js'
import type { Figure } from './figure.js'
import type { Pile } from './materials.js'

/** Fiber attributes ready to upload, with farther fibers first. */
interface Fur {
  data: Float32Array
  count: number
  /** Numbers for each fiber. */
  stride: number
}

/** Triangle mesh of a body. Each corner has a position, its distance to the outline and a normal. */
interface Skin {
  /** Position, distance to the outline and normal of each corner. Drawings add the dye. */
  data: Float32Array
  indices: Uint16Array
  /** Numbers per corner. */
  stride: number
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

/** Floats per fiber on a drawing. They include the dye, and the distance to the edge of its piece. */
const PLANT_STRIDE = 20

/** Floats per corner in `Skin.data`. */
const SKIN_STRIDE = 7

// Fibers behind the outline thicken the edge of the coat.
const WRAP = 0.16

/** Least share of its length that a fiber keeps where a closer piece covers its tip. */
const COVERED = 0.03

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

/**
 * Gather the coat into tufts and return a function that finds the nearest one on the same piece. `share`
 * is the size of the body compared with the default one.
 */
function createTufts(
  count: number,
  place: (i: number) => SurfacePoint & { piece?: number },
  random: () => number,
  share = 1,
) {
  // Bucket the tufts so the nearest one is found without scanning them all.
  const cell = Math.sqrt((Math.PI * 1.1 * share) / count) * 1.6
  const buckets = new Map<number, Tuft[]>()

  function locate(column: number, row: number, piece: number) {
    return column * 4096 + row + piece * 2 ** 26
  }

  const tufts = Array.from({ length: count }, (_, i): Tuft => {
    const { x, y, piece = 0 } = place(i)
    const id = locate(Math.floor(x / cell), Math.floor(y / cell), piece)
    const bucket = buckets.get(id) ?? []
    const tuft: Tuft = {
      x,
      y,
      shade: random() * 2 - 1,
      turn: (random() * 2 - 1) * 0.42,
      length: random() * 2 - 1,
    }
    bucket.push(tuft)
    buckets.set(id, bucket)

    return tuft
  })

  return (x: number, y: number, piece = 0) => {
    const column = Math.floor(x / cell)
    const row = Math.floor(y / cell)

    // A small piece of a drawing can be without a tuft. Its fibers do not lean toward another one.
    let best = piece ? { x, y, shade: 0, turn: 0, length: 0 } : tufts[0]!
    let distance = Infinity

    for (let i = column - 1; i <= column + 1; i++) {
      for (let j = row - 1; j <= row + 1; j++) {
        for (const tuft of buckets.get(locate(i, j, piece)) ?? []) {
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

/** Choose the places for the roots on a body with a round outline. */
function createGround(figure: Figure): (i: number, jitter?: number) => SurfacePoint {
  const spread = createSpread(figure)

  return (i, jitter = 0) =>
    surfaceAt(
      figure,
      spread((0.5 + i * 0.5698402909980532 + jitter) % 1),
      1 - ((0.5 + i * 0.7548776662466927 + jitter) % 1) * (1 + WRAP),
    )
}

/** Place from which the coat fans out. */
function findCrown({ clay, face, top, y }: Figure, flow: Pile['flow']) {
  // Long fibers fall over the face from the root of the antenna. Shorter ones have a small whorl on
  // the forehead instead.
  if (flow === 'fall') {
    return {
      x: (clay?.crown ?? 0) - 0.03,
      y: top + 0.19,
    }
  }

  return clay
    ? {
        x: clay.crown - 0.24 * Math.min(face.width, 1),
        y: lerp(top, face.y, 0.5),
      }
    : {
        x: -0.24,
        y: lerp(top, y, 0.42),
      }
}

/** Course of a fiber that nothing moves: its direction at the root, and how it bends. */
function bend(
  at: SurfacePoint,
  comb: readonly [number, number],
  tuft: { x: number; y: number },
  length: number,
  { length: unit, lay, clump }: Pile,
): [a: [number, number], b: [number, number]] {
  const size = length * unit
  const lean = lay * 0.8
  const course = (normal: number, along: number, pull: number): [number, number] => [
    size * lerp(normal, along, lean),
    size * (along * lay * 0.3 - normal * 0.12) + pull * clump,
  ]
  const [ax, bx] = course(at.nx, comb[0], tuft.x - at.x)
  const [ay, by] = course(at.ny, comb[1], tuft.y - at.y)

  return [
    [ax, ay],
    [bx, by],
  ]
}

/**
 * Grow the fibers of a coat. `density` is their number on the default body. Drawings with more surface
 * get more of them.
 */
function growFur(figure: Figure, pile: Pile, density: number, seed = 0x70f7): Fur {
  const { flow } = pile
  const random = createRng(seed)
  const bed: Bed | null = figure.clay ? createBed(figure.clay.relief, figure.y, WRAP) : null
  const share = bed?.share ?? 1
  const count = Math.round(density * share)
  const stride = bed ? PLANT_STRIDE : FIBER_STRIDE
  const place = bed?.place ?? createGround(figure)
  const nearest = createTufts(Math.round(countTufts(flow, density) * share), place, random, share)
  const crown = findCrown(figure, flow)
  const values = new Float32Array(count * stride)
  const depths = new Float64Array(count)

  for (let i = 0; i < count; i++) {
    // Fine and short fibers would show the regular pattern of the roots.
    const jitter = flow === 'fall' ? 0 : random() * 0.013
    const plant = bed?.place(i, jitter)
    const at = plant ?? place(i, jitter)
    const tuft = nearest(at.x, at.y, plant?.piece)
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
    const length = (0.78 + random() * 0.44) * (1 + tuft.length * 0.12) * stray * (strand.length ?? 1)

    // Where an arm lies on fibers, they would show through its coat.
    const grown = plant ? length * growthOf(plant.girth) : length
    const free = plant
      ? Math.max(bed!.reach(plant, ...bend(plant, [x / size, y / size], tuft, grown, pile)), COVERED)
      : 1

    // Upstream fibers overlap the roots of those they fall over, like shingles. Pieces of a drawing
    // cover the ones that they lie on.
    depths[i] = Math.min(at.z, 0) * 8 - away + (strand.lift ?? 0) + (plant?.piece ?? 0) * 8
    values.set(
      [
        at.x,
        at.y,
        at.z,
        grown * free,
        at.nx,
        at.ny,
        at.nz,
        0.75 + random() * 0.5,
        x / size,
        y / size,
        (tuft.x - at.x) * free,
        (tuft.y - at.y) * free,
        random() * 2 - 1,
        strand.kind ?? random() * 2 - 1,
        strand.phase ?? random(),
        strand.shade,
        ...(plant ? [plant.dye, plant.depth, plant.girth, 0] : []),
      ],
      i * stride,
    )
  }

  // Painter's order, from the far side of the outline to the crown.
  const order = Array.from(depths.keys()).sort((a, b) => depths[a]! - depths[b]!)
  const data = new Float32Array(count * stride)

  for (const [i, from] of order.entries()) {
    data.set(values.subarray(from * stride, (from + 1) * stride), i * stride)
  }

  return { data, count, stride }
}

/** Build the skin of a drawing from the cells of its relief. It ends a little outside of the outline. */
function createReliefSkin({ form, pieces, tints, crossings }: Relief, middle: number): Skin {
  const corners = new Int32Array(RELIEF_SIZE * RELIEF_SIZE).fill(-1)
  const stride = SKIN_STRIDE + 1
  const values: number[] = []

  /** Add a corner with the height and the normal of a cell, and return its number. */
  function addCorner(cell: number, right = 0, down = 0) {
    const [distance, z, nx, ny] = form.subarray(cell * 4, cell * 4 + 4) as unknown as [
      number,
      number,
      number,
      number,
    ]
    values.push(
      toPlace((cell % RELIEF_SIZE) + right),
      toPlace(Math.floor(cell / RELIEF_SIZE) + down) + middle,
      z,
      -distance,
      nx,
      ny,
      Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)),
      tints[cell]!,
    )

    return values.length / stride - 1
  }

  for (let cell = 0; cell < corners.length; cell++) {
    if (form[cell * 4]! < 0.022) {
      corners[cell] = addCorner(cell)
    }
  }

  // Closer squares cover the others where the body turns, so they come last.
  const layers = Array.from({ length: 64 }, (): number[] => [])

  function addTriangles(cell: number, triangles: readonly number[]) {
    layers[clamp(Math.floor((form[cell * 4 + 1]! / DEPTH) * 40), 0, 63)]!.push(...triangles)
  }

  /** Share of the way from a cell to one beside it at which the piece changes, or 0. */
  function findCrossing(from: number, to: number) {
    const share = crossings.get(Math.min(from, to) * 2 + Number(Math.abs(from - to) > 1)) ?? 0

    return share && from > to ? 1 - share : share
  }

  for (let cell = 0; cell < corners.length - RELIEF_SIZE - 1; cell++) {
    const square = [cell, cell + 1, cell + RELIEF_SIZE + 1, cell + RELIEF_SIZE]
    const [a, b, d, c] = square.map((at) => corners[at]!) as [number, number, number, number]

    if (a < 0 || b < 0 || c < 0 || d < 0) {
      continue
    }

    const own = square.map((at) => pieces[at]!)
    const changes = own.filter((piece, i) => piece !== own[(i + 1) % 4]).length

    if (changes !== 2 || own.includes(0)) {
      addTriangles(cell, [a, b, c, b, d, c])
      continue
    }

    // Two pieces meet here. Where they slide apart as the body turns, a square behind both fills the gap.
    layers[0]!.push(a, b, c, b, d, c)

    for (const piece of new Set(own)) {
      const loop: number[] = []

      for (const [i, from] of square.entries()) {
        const to = square[(i + 1) % 4]!
        const isInside = own[i] === piece
        const share = findCrossing(from, to)

        if (isInside) {
          loop.push(corners[from]!)
        }

        if (share) {
          const [near, far] = isInside ? [from, to] : [to, from]
          const way = isInside ? share : 1 - share
          const step = far - near
          const isDown = Math.abs(step) > 1
          loop.push(addCorner(near, isDown ? 0 : step * way, isDown ? Math.sign(step) * way : 0))
        }
      }

      addTriangles(
        square[own.indexOf(piece)]!,
        loop.slice(2).flatMap((corner, i) => [loop[0]!, loop[i + 1]!, corner]),
      )
    }
  }

  return {
    data: new Float32Array(values),
    indices: new Uint16Array(layers.flat()),
    stride,
  }
}

/** Build the skin under the fibers, or the whole body of a smooth material. */
function createSkin(figure: Figure): Skin {
  const { clay, radii, refined, surface } = figure

  if (clay) {
    return createReliefSkin(clay.relief, figure.y)
  }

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

  return {
    data,
    indices: new Uint16Array(indices),
    stride: SKIN_STRIDE,
  }
}

export { DEPTH, FIBER_STRIDE, GROUND, SKIN_STRIDE, createSkin, growFur, surfaceAt }
export type { Fur, Skin, SurfacePoint }
