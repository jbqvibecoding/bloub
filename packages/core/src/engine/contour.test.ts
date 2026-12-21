import { describe, expect, it } from 'vitest'
import { TAU } from './math.js'
import { PROFILE_SAMPLES } from './profiles.js'
import { radiusAtAngle, silhouette } from './contour.js'
import { SHAPES } from './shapes.js'

const TRIANGLE = silhouette('triangle').radii

describe('radiusAtAngle', () => {
  it('samples the radial profile', () => {
    const seen = new Set(Array.from({ length: 16 }, (_, i) => radiusAtAngle(TRIANGLE, (i / 16) * TAU)))
    expect(seen.size).toBeGreaterThan(8)
  })

  it('wraps multiple full turns in either direction', () => {
    for (const base of [-30, -12.5, -1, -0.1, 7.3]) {
      for (const turns of [-3, -1, 1, 5]) {
        expect(radiusAtAngle(TRIANGLE, base), `base=${base} turns=${turns}`).toBeCloseTo(
          radiusAtAngle(TRIANGLE, base + turns * TAU),
          12,
        )
      }
    }
  })

  it('is continuous across zero', () => {
    expect(radiusAtAngle(TRIANGLE, -1e-9)).toBeCloseTo(radiusAtAngle(TRIANGLE, 1e-9), 8)

    expect(radiusAtAngle(TRIANGLE, 0)).toBeCloseTo(TRIANGLE[0]!, 12)
  })
})

it('uses the same sampling and bounded radii for every shape', () => {
  for (const { id, radii } of SHAPES) {
    expect(radii, id).toHaveLength(PROFILE_SAMPLES)
    expect(Math.min(...radii), id).toBeGreaterThan(0.3)
    expect(Math.max(...radii), id).toBeLessThan(1.6)
  }
})
