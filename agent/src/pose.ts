import { GROUND } from './body.js'
import type { Figure } from './figure.js'

/** Points along each bendable wire. */
const WIRE_POINTS = 24

/** Recent brush strokes that still push the coat. */
const MAX_STROKES = 6

/** Overall brightness of the coat at rest. */
const EXPOSURE = 1.15

/** Positions of the stalk of the antenna, its pom-pom and the first snore in `Pose.wires`. */
const STALK = 1
const POM = 4
const FIRST_SNORE = 12

/** Placement of the body. Lengths are in body units with y pointing down. */
interface BodyPose {
  x: number
  y: number
  /** Rotation around the feet, in radians. */
  roll: number
  /** Sideways shear that grows with height. */
  lean: number
  /** Curve of the spine. */
  bend: number
  /** Forward dip, which lowers the head. */
  dip: number
  /** Width scale. */
  sx: number
  /** Height scale measured from the floor. */
  sy: number
  /** Horizontal shift of the closest point as the body turns. */
  turnX: number
  /** Vertical shift of the closest point as the body tilts. */
  turnY: number
}

/** One felt eye in body space. */
interface EyePose {
  x: number
  y: number
  /** Local axes, already foreshortened by the curve of the face. */
  ax: number
  ay: number
  bx: number
  by: number
  width: number
  height: number
  /** Curve of the eye. Positive smiles upward, and negative closes downward. */
  bend: number
  /** Share of the height hidden by the upper lid. */
  lid: number
  /** Slope of the lid, as the drop per unit of width. */
  slant: number
  alpha: number
}

/** State of the coat. Pushes are measured in fiber lengths. */
interface FurPose {
  /** Fiber length in body units. */
  length: number
  /** How far the fibers lie down, from 0 to 1. */
  lay: number
  /** How strongly fibers gather into tufts. */
  clump: number
  swayX: number
  swayY: number
  /** Light breeze amplitude and phase. */
  wind: number
  windPhase: number
  /** Ring that travels between the center and the outline. */
  ripple: number
  ripplePhase: number
  /** Gust that circles the body, with its angle in radians. */
  swirl: number
  swirlAngle: number
  /** Dimple under a finger or pointer. */
  press: number
  pressX: number
  pressY: number
  /** Brush marks as x, y, push x and push y. */
  strokes: Float32Array
  /** Overall brightness. */
  exposure: number
}

/** A pipe-cleaner stroke. With no length it closes into a pom-pom. */
interface WirePose {
  /** Points as x, y, tangent x and tangent y in view space. */
  points: Float32Array
  length: number
  radius: number
  alpha: number
  /** How firmly the first point sits in the body, from 0 to 1. A floating wire has 0. */
  rooted: number
  /** Push on the fiber tips, in fiber lengths. */
  swayX: number
  swayY: number
  /** Share of the coat and each accent color. The shares add up to 1. */
  tones: Float32Array
}

interface ShadowPose {
  x: number
  width: number
  alpha: number
}

/** Everything needed to draw one frame. */
interface Pose {
  /** Shape, material and art style. They change while the body is squashed. */
  figure: Figure
  body: BodyPose
  eyes: readonly [EyePose, EyePose]
  fur: FurPose
  /**
   * Wires from back to front: the ring of progress, the stalk, a stroke on each side, the pom-pom,
   * sparks and snores.
   */
  wires: readonly WirePose[]
  shadow: ShadowPose
}

/** Apply the body's stretch, bend and placement to a point on it. */
function deform(body: BodyPose, x: number, y: number): [number, number] {
  const h = GROUND - y
  const qx = x * body.sx + body.lean * h + body.bend * h * h
  const qy = -h * body.sy + body.dip * h * h
  const cos = Math.cos(body.roll)
  const sin = Math.sin(body.roll)

  return [qx * cos - qy * sin + body.x, qx * sin + qy * cos + GROUND + body.y]
}

export { EXPOSURE, FIRST_SNORE, MAX_STROKES, POM, STALK, WIRE_POINTS, deform }
export type { BodyPose, EyePose, FurPose, Pose, ShadowPose, WirePose }
