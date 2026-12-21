import { describe, expect, it } from 'vitest'
import { COMET_RIBBONS, RINGS, SWOOSH, arcRender } from './decor.js'
import type { ArcSeed } from './decor.js'
import { TAU, r2 } from './math.js'

const seed: ArcSeed = {
  ...SWOOSH[0]!,
  a: 0.5,
  k: 0.4,
  tilt: 0,
  speed: 0.25,
  phase: 0,
  sweep: 0.5,
  cx: 0.1,
  cy: -0.05,
}

describe('projected orbits', () => {
  it('joins the back and front at the exact depth crossing for negative starting angles', () => {
    const arc = arcRender({ ...seed, phase: -Math.PI / 2 }, 0, 100, 'cross')

    expect(arc.back).toBe('M10 -25A50 20 0 0 1 60 -5')
    expect(arc.front).toBe('M60 -5A50 20 0 0 1 10 15')
  })

  it('draws two separate front segments when a tilted arc crosses the body twice', () => {
    const arc = arcRender({ ...seed, tilt: Math.PI / 2, sweep: 0.75 }, 1.5, 100, 'wrap')

    expect(arc.front).toBe('M-4.14 -40.36A50 20 90 0 1 10 -55M10 45A50 20 90 0 1 -4.14 30.36')
    expect(arc.back).toBe('M10 -55A50 20 90 0 1 30 -5A50 20 90 0 1 10 45')
  })

  it('keeps a face-on circle entirely in front', () => {
    const arc = arcRender({ ...seed, k: 1 }, 2, 100, 'circle')

    expect(arc.back).toBe('')
    expect(arc.front).toBe('M-40 -5A50 50 0 0 1 10 -55A50 50 0 0 1 60 -5')
  })

  it('splits a near half turn without adding a zero-length stroke on the other side', () => {
    for (const delta of [-Number.EPSILON, 0, Number.EPSILON]) {
      const orbit = { ...seed, sweep: 0.5 + delta }
      const front = arcRender(orbit, 0, 100, 'front')
      const back = arcRender(orbit, 2, 100, 'back')

      expect(front.front).toBe('M60 -5A50 20 0 0 1 10 15A50 20 0 0 1 -40 -5')
      expect(front.back).toBe('')
      expect(back.back).toBe('M-40 -5A50 20 0 0 1 10 -25A50 20 0 0 1 60 -5')
      expect(back.front).toBe('')
    }
  })

  it('preserves projected endpoints, direction and depth for each built-in orbit', () => {
    for (const orbit of [...RINGS, ...SWOOSH, ...COMET_RIBBONS]) {
      function endpoint(angle: number) {
        const x = Math.cos(angle)
        const y = Math.sin(angle) * orbit.k
        const c = Math.cos(orbit.tilt)
        const s = Math.sin(orbit.tilt)

        return `${r2((orbit.cx + orbit.a * (x * c - y * s)) * 100)} ${r2((orbit.cy + orbit.a * (x * s + y * c)) * 100)}`
      }

      for (const t of [0, 0.5, 1.25, 3.4, 3600]) {
        const { front, back } = arcRender(orbit, t, 100, 'preset')
        const a = orbit.phase + t * orbit.speed * TAU
        const b = a + orbit.sweep * TAU

        // A point exactly on a depth crossing belongs to the adjacent visible segment.
        expect((Math.sin(a + 1e-8) < 0 ? back : front).startsWith(`M${endpoint(a)}`)).toBe(true)
        expect((Math.sin(b - 1e-8) < 0 ? back : front).endsWith(` ${endpoint(b)}`)).toBe(true)
        expect(front + back).toMatch(/^[MA\d. -]+$/)
        expect((front + back).match(/A/g)!.length).toBeLessThanOrEqual(5)
      }
    }
  })
})
