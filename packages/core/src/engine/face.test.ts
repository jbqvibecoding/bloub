import { describe, expect, it } from 'vitest'
import { EYE_H, EYE_SPLIT, EYE_W, REST_GAZE, eyePoses } from './face.js'
import type { HeadGaze } from './face.js'

const MEASUREMENTS: Array<{
  name: string
  gaze: HeadGaze
  split: number
  w: number
  h: number
  eyes: Array<{
    x: number
    y: number
    shortSide: number
    long: number
  }>
}> = [
  {
    name: 'rest',
    gaze: REST_GAZE,
    split: EYE_SPLIT,
    w: EYE_W,
    h: EYE_H,
    eyes: [
      {
        x: 0.189,
        y: -0.412,
        shortSide: 0.178,
        long: 0.39,
      },
      {
        x: 0.614,
        y: -0.51,
        shortSide: 0.12,
        long: 0.395,
      },
    ],
  },
  {
    name: 'wide eyes',
    gaze: {
      yaw: 6.92,
      pitch: -21.96,
      roll: 11.6,
    },
    split: 18.43,
    w: 0.356,
    h: 0.875,
    eyes: [
      {
        x: -0.198,
        y: 0.295,
        shortSide: 0.353,
        long: 0.82,
      },
      {
        x: 0.412,
        y: 0.415,
        shortSide: 0.315,
        long: 0.826,
      },
    ],
  },
  {
    name: 'notification',
    gaze: {
      yaw: -21.94,
      pitch: -5.82,
      roll: -12.2,
    },
    split: 18.89,
    w: 0.505,
    h: 0.498,
    eyes: [
      {
        x: -0.675,
        y: 0.172,
        shortSide: 0.39,
        long: 0.495,
      },
      {
        x: -0.059,
        y: 0.027,
        shortSide: 0.495,
        long: 0.5,
      },
    ],
  },
]

function shortSide(e: ReturnType<typeof eyePoses>[number], w: number) {
  return Math.hypot(e.a, e.b) * w
}

function long(e: ReturnType<typeof eyePoses>[number], h: number) {
  return Math.hypot(e.c, e.d) * h
}

describe('spherical eye projection', () => {
  for (const m of MEASUREMENTS) {
    it(`matches the measured "${m.name}" pose`, () => {
      const poses = eyePoses(m.gaze, 1, m.split)

      for (let i = 0; i < 2; i++) {
        const p = poses[i]!
        const expected = m.eyes[i]!

        expect(p.x).toBeCloseTo(expected.x, 1)
        expect(p.y).toBeCloseTo(expected.y, 1)
        expect(Math.abs(shortSide(p, m.w) - expected.shortSide)).toBeLessThan(0.04)
        expect(Math.abs(long(p, m.h) - expected.long)).toBeLessThan(0.04)
      }
    })
  }

  it('compresses eye width by depth', () => {
    for (const e of eyePoses(REST_GAZE, 1)) {
      expect(e.a * e.d - e.b * e.c).toBeCloseTo(e.depth, 6)
    }

    const [nearEye, farEye] = eyePoses(REST_GAZE, 1)
    expect(farEye.depth / nearEye.depth).toBeCloseTo(0.663, 1)

    expect(shortSide(farEye, EYE_W) / shortSide(nearEye, EYE_W)).toBeCloseTo(0.674, 1)
  })

  it('preserves length along the tangent', () => {
    const [a, b] = eyePoses(REST_GAZE, 1)
    expect(long(a, EYE_H)).toBeCloseTo(long(b, EYE_H), 3)
  })

  it('preserves the angular separation between the eyes as the head turns', () => {
    for (const gaze of [
      REST_GAZE,
      {
        yaw: -40,
        pitch: 10,
        roll: 5,
      },
      {
        yaw: 0,
        pitch: 0,
        roll: 0,
      },
    ]) {
      const [a, b] = eyePoses(gaze, 1)
      const dot = a.x * b.x + a.y * b.y + a.depth * b.depth
      expect((Math.acos(dot) * 180) / Math.PI).toBeCloseTo(EYE_SPLIT * 2, 4)
    }
  })

  it('hides the far eye at high yaw', () => {
    const [, farEye] = eyePoses(
      {
        yaw: 80,
        pitch: 0,
        roll: 0,
      },
      1,
    )
    expect(farEye.depth).toBeLessThan(0)
  })
})
