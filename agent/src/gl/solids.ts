import { TAU, createRng, radiusAtAngle } from '@meowsora/bloub-core/internal'
import { DEPTH, surfaceAt } from '../body.js'
import { spaceEvenly } from '../shapes.js'
import type { Figure } from '../figure.js'

/** Numbers per corner of a facet: position, place in the triangle, normal, center and chance. */
const FACET_STRIDE = 12

/** Numbers per block: center, chance, open sides, corner shading, place in the row and spare. */
const BLOCK_STRIDE = 8

interface FacetOptions {
  /** Corners along the outline of a ball. */
  corners: number
  /** Share of the way to the outline for each inner ring, from outside to inside. */
  rings: readonly number[]
  /** Irregularity, from 0 to 1. */
  jitter: number
}

type Point = readonly [number, number, number]

/** Cut the front of a body into flat triangles. */
function cutFacets(figure: Figure, { corners, rings, jitter }: FacetOptions): Float32Array {
  const random = createRng(0xfa)
  const outline = Math.round(corners * figure.girth)
  const bands = [1, ...rings].map((rho, ring) => {
    const count = Math.max(5, Math.round(outline * (ring === 0 ? 1 : rho * 0.92)))
    const shift = ring === 0 ? 0 : random()

    return spaceEvenly(figure.radii, count).map((angle, i, all) => {
      const next = all[(i + 1) % count]! + (i + 1 === count ? TAU : 0)
      const loose = ring === 0 ? 0 : jitter
      const turn = angle + (next - angle) * (shift * 0.8 + (random() - 0.5) * loose * 0.9)
      const share = ring === 0 ? 1 : Math.min(0.97, rho + (random() - 0.5) * loose * 0.16)
      const { x, y, z } = surfaceAt(figure, turn, Math.sqrt(1 - share * share))

      return { turn, at: [x, y, z] as Point }
    })
  })
  const center = surfaceAt(figure, 0, 1)
  const triangles: [Point, Point, Point][] = []

  for (let ring = 0; ring + 1 < bands.length; ring++) {
    const outer = bands[ring]!
    const inner = bands[ring + 1]!
    let i = 0
    let j = 0

    // Walk both rings side by side and close a triangle at every step.
    while (i < outer.length || j < inner.length) {
      const a = outer[i % outer.length]!
      const b = inner[j % inner.length]!
      const aNext = outer[(i + 1) % outer.length]!.turn + (i + 1 >= outer.length ? TAU : 0)
      const bNext = inner[(j + 1) % inner.length]!.turn + (j + 1 >= inner.length ? TAU : 0)

      if (j >= inner.length || (i < outer.length && aNext < bNext)) {
        triangles.push([a.at, outer[(i + 1) % outer.length]!.at, b.at])
        i++
      } else {
        triangles.push([a.at, inner[(j + 1) % inner.length]!.at, b.at])
        j++
      }
    }
  }

  const last = bands.at(-1)!

  for (let i = 0; i < last.length; i++) {
    triangles.push([last[i]!.at, last[(i + 1) % last.length]!.at, [center.x, center.y, center.z]])
  }

  const data = new Float32Array(triangles.length * 3 * FACET_STRIDE)
  let at = 0

  for (const [a, b, c] of triangles) {
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    const normal = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
    const size = Math.hypot(normal[0]!, normal[1]!, normal[2]!) * (normal[2]! < 0 ? -1 : 1) || 1
    const chance = random()

    for (const [corner, point] of [a, b, c].entries()) {
      data.set(
        [
          ...point,
          corner,
          normal[0]! / size,
          normal[1]! / size,
          normal[2]! / size,
          chance,
          (a[0] + b[0] + c[0]) / 3,
          (a[1] + b[1] + c[1]) / 3,
          0,
          0,
        ],
        at,
      )
      at += FACET_STRIDE
    }
  }

  return data
}

interface BlockOptions {
  /** Width, height and depth of a block, in body units. */
  cell: readonly [number, number, number]
  /** Size of the squares on a block that draw the eyes, in body units. */
  square: number
}

/** Height of the floor below the middle of a body, where the lowest row of blocks stands. */
function findFloor({ radii, y }: Figure): number {
  return y + radiusAtAngle(radii, TAU / 4)
}

/**
 * Stack blocks into a body, sorted from back to front. Only blocks that show a side are listed.
 * The viewer looks from above and from the right.
 */
function stackBlocks(figure: Figure, { cell: [w, h, d] }: BlockOptions): Float32Array {
  const random = createRng(0xb1)
  const { radii, y: middle } = figure
  const right = Math.ceil(Math.max(...radii) / w) + 1
  const reach = Math.ceil(Math.max(...radii) / h) + 1
  const deep = Math.ceil(DEPTH / d) + 1

  // The front ends in one wall that is wide enough for the eyes.
  let wall = 1

  while ((((wall + 1) * d) / DEPTH) ** 3.6 < 0.66) {
    wall++
  }

  // Rows sit on the floor, so the lowest one is whole.
  const lowest = findFloor(figure) - h / 2

  function solid(i: number, j: number, k: number) {
    const x = i * w
    const y = lowest - j * h - middle
    const z = k * d
    const rho = Math.hypot(x, y) / radiusAtAngle(radii, Math.atan2(y, x))

    // A flatter front than that of other bodies gives the eyes one even wall.
    return j >= 0 && k <= wall && rho ** 2.3 + Math.abs(z / DEPTH) ** 3.6 < 0.99
  }

  // Corners in a nook get less light.
  function shade(one: boolean, two: boolean, both: boolean) {
    return one && two ? 0 : 3 - Number(one) - Number(two) - Number(both)
  }

  const blocks: number[][] = []

  for (let k = -deep; k <= deep; k++) {
    for (let j = 0; j <= reach * 2; j++) {
      for (let i = -right; i <= right; i++) {
        if (!solid(i, j, k)) {
          continue
        }

        const top = !solid(i, j + 1, k)
        const side = !solid(i + 1, j, k)
        const front = !solid(i, j, k + 1)

        if (!top && !side && !front) {
          continue
        }

        const near = (a: number, b: number, c: number) => solid(i + a, j + b, k + c)
        let corners = 0

        // Top: x then z. Side: z then y. Front: x then y, each from low to high.
        for (const [n, [u, v]] of [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ].entries()) {
          corners += shade(near(u!, 1, 0), near(0, 1, v!), near(u!, 1, v!)) * 4 ** n
          corners += shade(near(1, 0, u!), near(1, -v!, 0), near(1, -v!, u!)) * 4 ** (n + 4)
          corners += shade(near(u!, 0, 1), near(0, -v!, 1), near(u!, -v!, 1)) * 4 ** (n + 8)
        }

        // Two blocks make a brick. Every row and every layer starts half a brick later.
        const second = (((i + j + k) % 2) + 2) % 2
        const joints = second + (solid(i + 1, j, k) ? 0 : 2) + (solid(i - 1, j, k) ? 0 : 4)
        blocks.push([
          i * w,
          lowest - j * h,
          k * d,
          random(),
          Number(top) + Number(side) * 2 + Number(front) * 4,
          corners,
          joints,
          0,
        ])
      }
    }
  }

  return new Float32Array(blocks.flat())
}

export { BLOCK_STRIDE, FACET_STRIDE, cutFacets, findFloor, stackBlocks }
export type { BlockOptions, FacetOptions }
