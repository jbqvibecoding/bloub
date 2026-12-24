import {
  PROFILE_SAMPLES,
  TAU,
  clamp,
  createRng,
  lerp,
  loopNoise,
  radiusAtAngle,
} from '@meowsora/bloub-core/internal'

/** Fiber attributes ready to upload, with farther fibers first. */
interface Fur {
  data: Float32Array
  count: number
}

/** Triangle mesh of the skin under the fibers. */
interface Skin {
  data: Float32Array
  indices: Uint16Array
}

/** Height of the floor below the center of the body, in body units. */
const GROUND = 0.96

/** Depth of the body toward the viewer, in body units. */
const DEPTH = 0.86

/** Floats per fiber in `Fur.data`. */
const FIBER_STRIDE = 16

// Fibers behind the outline thicken the edge of the coat.
const WRAP = 0.16

/** Outline of the body, slightly wider than tall and flatter at the base. */
const BODY_RADII: readonly number[] = Array.from({ length: PROFILE_SAMPLES }, (_, i) => {
  const angle = (i / PROFILE_SAMPLES) * TAU
  const x = Math.abs(Math.cos(angle)) / 0.97
  const y = Math.abs(Math.sin(angle))
  const lower = Math.sin(angle) > 0
  const power = lower ? 2.6 : 2.12

  return (x ** power + (y / (lower ? 0.87 : 0.93)) ** power) ** (-1 / power)
})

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

/** Locate a point on the inflated body from an outline angle and a facing between -1 and 1. */
function surfaceAt(radii: readonly number[], angle: number, facing: number): SurfacePoint {
  const rho = Math.sqrt(Math.max(0, 1 - facing * facing))
  const step = TAU / radii.length
  const radius = radiusAtAngle(radii, angle)
  const slope = (radiusAtAngle(radii, angle + step) - radiusAtAngle(radii, angle - step)) / (2 * step)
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
    y: sin * radius * rho,
    z: facing * DEPTH,
    nx,
    ny,
    nz,
    rho,
  }
}

// The coat fans out from the root of the antenna and falls over the face.
const CROWN = { x: -0.03, y: -0.74 }

function growFur(radii: readonly number[], count: number, seed = 0x70f7): Fur {
  const random = createRng(seed)
  const tufts = Math.max(24, Math.round(count / 26))
  const tuftPoints: { x: number; y: number; shade: number; turn: number; length: number }[] = []

  for (let i = 0; i < tufts; i++) {
    const at = surfaceAt(
      radii,
      TAU * ((0.5 + i * 0.5698402909980532) % 1),
      1 - ((0.5 + i * 0.7548776662466927) % 1) * (1 + WRAP),
    )
    tuftPoints.push({
      x: at.x,
      y: at.y,
      shade: random() * 2 - 1,
      turn: (random() * 2 - 1) * 0.42,
      length: random() * 2 - 1,
    })
  }

  // Bucket the tufts so the nearest one is found without scanning them all.
  const cell = Math.sqrt((Math.PI * 1.1) / tufts) * 1.6
  const buckets = new Map<string, number[]>()

  for (const [i, tuft] of tuftPoints.entries()) {
    const key = `${Math.floor(tuft.x / cell)},${Math.floor(tuft.y / cell)}`
    const bucket = buckets.get(key)

    if (bucket) {
      bucket.push(i)
    } else {
      buckets.set(key, [i])
    }
  }

  function nearest(x: number, y: number) {
    const cx = Math.floor(x / cell)
    const cy = Math.floor(y / cell)
    let best = 0
    let distance = Infinity

    for (let i = cx - 1; i <= cx + 1; i++) {
      for (let j = cy - 1; j <= cy + 1; j++) {
        for (const id of buckets.get(`${i},${j}`) ?? []) {
          const tuft = tuftPoints[id]!
          const d = (tuft.x - x) ** 2 + (tuft.y - y) ** 2

          if (d < distance) {
            distance = d
            best = id
          }
        }
      }
    }

    return tuftPoints[best]!
  }

  const fibers: { depth: number; values: number[] }[] = []

  for (let i = 0; i < count; i++) {
    const at = surfaceAt(
      radii,
      TAU * ((0.5 + i * 0.5698402909980532) % 1),
      1 - ((0.5 + i * 0.7548776662466927) % 1) * (1 + WRAP),
    )
    const tuft = nearest(at.x, at.y)

    // Comb outward from the crown, along the outline near the edge, and down with gravity.
    const dx = at.x - CROWN.x
    const dy = at.y - CROWN.y
    const away = Math.hypot(dx, dy) || 1
    const edge = clamp((at.rho - 0.55) / 0.45)
    let cx = lerp(dx / away, at.nx, edge * 0.7)
    let cy = lerp(dy / away, at.ny, edge * 0.7) + 0.3 * (1 - edge)

    // Fibers at the crown point every way, which hides the parting.
    const tousle = Math.exp(-(away * away) * 14) * 2.6
    const swirl =
      tuft.turn * (1 + tousle * 2) +
      loopNoise(at.x * 1.7 + at.y * 0.9, 1.9, 0.6) * lerp(0.34, 0.08, edge) +
      loopNoise(at.y * 2.3 - at.x * 0.7, 2.3, 2.2) * lerp(0.3, 0.06, edge) +
      (random() * 2 - 1) * (0.24 + tousle)
    const cos = Math.cos(swirl)
    const sin = Math.sin(swirl)
    ;[cx, cy] = [cx * cos - cy * sin, cx * sin + cy * cos]
    const size = Math.hypot(cx, cy) || 1

    // A few long flyaways keep the outline from looking trimmed.
    const stray = random() < 0.06 ? 1.35 : 1
    const length = (0.78 + random() * 0.44) * (1 + tuft.length * 0.12) * stray

    // Upstream fibers overlap the roots of those they fall over, like shingles.
    fibers.push({
      depth: Math.min(at.z, 0) * 8 - away,
      values: [
        at.x,
        at.y,
        at.z,
        length,
        at.nx,
        at.ny,
        at.nz,
        0.75 + random() * 0.5,
        cx / size,
        cy / size,
        tuft.x - at.x,
        tuft.y - at.y,
        random() * 2 - 1,
        random() * 2 - 1,
        random(),
        tuft.shade,
      ],
    })
  }

  // Painter's order, from the far side of the outline to the crown.
  fibers.sort((a, b) => a.depth - b.depth)
  const data = new Float32Array(count * FIBER_STRIDE)

  for (const [i, { values }] of fibers.entries()) {
    data.set(values, i * FIBER_STRIDE)
  }

  return { data, count }
}

const SKIN_RINGS = 14
const SKIN_SPOKES = 64

function createSkin(radii: readonly number[]): Skin {
  const data = new Float32Array((SKIN_RINGS + 1) * SKIN_SPOKES * 6)
  const indices: number[] = []

  for (let ring = 0; ring <= SKIN_RINGS; ring++) {
    for (let spoke = 0; spoke < SKIN_SPOKES; spoke++) {
      const facing = Math.cos((ring / SKIN_RINGS) * (Math.PI / 2))
      const at = surfaceAt(radii, (spoke / SKIN_SPOKES) * TAU, facing)
      data.set([at.x, at.y, at.z, at.nx, at.ny, at.nz], (ring * SKIN_SPOKES + spoke) * 6)

      if (ring < SKIN_RINGS) {
        const next = (spoke + 1) % SKIN_SPOKES
        const a = ring * SKIN_SPOKES + spoke
        const b = ring * SKIN_SPOKES + next
        indices.push(a, b, a + SKIN_SPOKES, b, b + SKIN_SPOKES, a + SKIN_SPOKES)
      }
    }
  }

  return { data, indices: new Uint16Array(indices) }
}

export { BODY_RADII, DEPTH, FIBER_STRIDE, GROUND, createSkin, growFur, surfaceAt }
export type { Fur, Skin, SurfacePoint }
