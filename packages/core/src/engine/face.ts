import { clamp, createRng, loopNoise } from './math.js'

type Vec3 = [number, number, number]

interface EyePose {
  x: number
  y: number
  a: number
  b: number
  c: number
  d: number
  depth: number
}

/** Orientation of the head before projecting the eyes onto the body. */
interface HeadGaze {
  /** Horizontal turn in degrees. */
  yaw: number
  /** Vertical turn in degrees. */
  pitch: number
  /** Rotation in the image plane, in degrees. */
  roll: number
}

interface Liveliness {
  dYaw: number
  dPitch: number
  dRoll: number
  lid: number
  driftX: number
  driftY: number
  breath: number
}

interface LivelinessOptions {
  wander?: number
  blink?: boolean
}

// Measured half separation in degrees. Eye dimensions are fractions of the resting radius.
const EYE_SPLIT = 15.46

const EYE_W = 0.186
const EYE_H = 0.412

const REST_GAZE: HeadGaze = {
  yaw: 28.49,
  pitch: 28.62,
  roll: -13,
}

function deg(d: number) {
  return (d * Math.PI) / 180
}

function spin(u: Vec3, v: Vec3, angle: number): [Vec3, Vec3] {
  const c = Math.cos(angle)
  const s = Math.sin(angle)

  return [
    [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s],
    [v[0] * c - u[0] * s, v[1] * c - u[1] * s, v[2] * c - u[2] * s],
  ]
}

// Project two tangent planes on the head sphere. Depth foreshortens the far eye.
function eyePoses(gaze: HeadGaze, scale: number, split = EYE_SPLIT): [EyePose, EyePose] {
  let f: Vec3 = [0, 0, 1]
  let right: Vec3 = [1, 0, 0]
  let down: Vec3 = [0, 1, 0]

  ;[f, right] = spin(f, right, deg(gaze.yaw))
  ;[down, f] = spin(down, f, deg(gaze.pitch))
  ;[right, down] = spin(right, down, deg(gaze.roll))

  function build(side: number): EyePose {
    const [ef, er] = spin(f, right, deg(split * side))

    return {
      x: ef[0] * scale,
      y: ef[1] * scale,
      a: er[0],
      b: er[1],
      c: down[0],
      d: down[1],
      depth: ef[2],
    }
  }

  return [build(-1), build(1)]
}

const BLINK_RNG = createRng(0x5eed)

const BLINKS: number[] = (() => {
  const out: number[] = []
  let t = 1.4

  while (t < 900) {
    out.push(t)

    t += 1.9 + BLINK_RNG() * 2.7

    if (BLINK_RNG() < 0.18) {
      out.push(t)
      t += 0.24
    }
  }

  return out
})()

const BLINK_DUR = 0.18
// Leave a full resting interval between the last blink and the first one on the next pass.
const BLINK_PERIOD = BLINKS.at(-1)! + 1.9 - BLINKS[0]!

function blinkLid(t: number): number {
  const phase = t % BLINK_PERIOD
  let low = 0
  let high = BLINKS.length

  while (low < high) {
    const mid = (low + high) >>> 1

    if (BLINKS[mid]! <= phase) {
      low = mid + 1
    } else {
      high = mid
    }
  }

  const start = BLINKS[low - 1]

  if (start === undefined || phase - start >= BLINK_DUR) {
    return 1
  }

  const k = (phase - start) / BLINK_DUR

  return k < 0.45 ? 1 - k / 0.45 : (k - 0.45) / 0.55
}

function liveliness(t: number, opt: LivelinessOptions = {}): Liveliness {
  const { wander = 1, blink = true } = opt

  return {
    dYaw: (loopNoise(t, 11.3, 0.4) * 5.5 + loopNoise(t, 3.7, 2.1) * 1.6) * wander,
    dPitch: (loopNoise(t, 9.1, 1.3) * 4.2 + loopNoise(t, 4.3, 0.7) * 1.3) * wander,
    dRoll: loopNoise(t, 13.7, 3.2) * 2.2 * wander,
    lid: blink ? blinkLid(t) : 1,
    driftX: loopNoise(t, 7.9, 1.9) * 0.006,
    driftY: loopNoise(t, 5.3, 0.3) * 0.007,
    breath: 1 + Math.sin((t / 3.4) * Math.PI * 2) * 0.005,
  }
}

function blinkScale(lid: number): number {
  return 0.06 + 0.94 * clamp(lid)
}

export { EYE_SPLIT, EYE_W, EYE_H, REST_GAZE, eyePoses, liveliness, blinkScale }
export type { EyePose, HeadGaze }
