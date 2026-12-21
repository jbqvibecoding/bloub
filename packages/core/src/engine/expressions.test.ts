import { describe, expect, it } from 'vitest'
import { BotEngine } from './engine.js'
import type { RenderedEye } from './engine.js'
import { EXPRESSIONS, EXPRESSION_BY_ID, blendExpression } from './expressions.js'
import { radiusAtAngle } from './contour.js'
import { SHAPE_BY_ID } from './shapes.js'

function circle() {
  return SHAPE_BY_ID.get('circle')!.radii
}

function transitionFrame({ coefficients: [a, b, c, d, x, y] }: RenderedEye, w: number, h: number) {
  return {
    x,
    y,
    width: Math.hypot(a, b) * w,
    height: Math.hypot(c, d) * h,
    axis: (Math.atan2(d, c) * 180) / Math.PI - 90,
  }
}

describe('expression catalogue', () => {
  it('contains 16 unique expressions', () => {
    expect(EXPRESSIONS).toHaveLength(16)
    expect(new Set(EXPRESSIONS.map((e) => e.id)).size).toBe(16)
    expect(EXPRESSION_BY_ID.size).toBe(16)
  })

  it('only tilts elongated eyes', () => {
    for (const e of EXPRESSIONS) {
      for (const eyeConfig of e.eyes) {
        const tilt = Math.abs(eyeConfig.tilt ?? 0)

        if (tilt < 1) {
          continue
        }

        const ratio = eyeConfig.w / eyeConfig.h
        const threshold = tilt >= 20 ? [0.6, 1.7] : [0.8, 1.25]
        expect(
          ratio < threshold[0]! || ratio > threshold[1]!,
          `${e.id}: aspect ratio ${ratio.toFixed(2)} is too close to 1 for a tilt of ${tilt}deg`,
        ).toBe(true)
      }
    }
  })

  it('mirrors angry and sad eye angles in opposite directions', () => {
    function angles(id: string) {
      const f = new BotEngine(100, 'idle', circle(), EXPRESSION_BY_ID.get(id)!).sample(1)
      const e = EXPRESSION_BY_ID.get(id)!

      return f.eyes.map((eyeConfig, i) => transitionFrame(eyeConfig, e.eyes[i]!.w, e.eyes[i]!.h).axis)
    }

    const angry = angles('angry')
    const sad = angles('sad')

    expect(Math.sign(angry[0]!)).toBe(-Math.sign(angry[1]!))
    expect(Math.sign(sad[0]!)).toBe(-Math.sign(sad[1]!))

    expect(Math.sign(angry[0]!)).toBe(-Math.sign(sad[0]!))
  })

  it('keeps eyes inside the body for all expressions', () => {
    for (const e of EXPRESSIONS) {
      const f = new BotEngine(100, 'idle', circle(), e).sample(1)
      expect(f.eyes, e.id).toHaveLength(2)

      for (let i = 0; i < 2; i++) {
        const r = transitionFrame(f.eyes[i]!, e.eyes[i]!.w, e.eyes[i]!.h)

        const half = Math.hypot(r.width, r.height) / 2
        const edge = radiusAtAngle(circle(), Math.atan2(r.y, r.x)) * 100
        expect(Math.hypot(r.x, r.y) + half, `${e.id} eye ${i}`).toBeLessThan(edge * 1.02)
      }
    }
  })
})

describe('expression changes', () => {
  it('interpolate dimensions monotonically', () => {
    const start = EXPRESSION_BY_ID.get('neutral')!
    const towards = EXPRESSION_BY_ID.get('scared')!
    const heights = [0, 0.25, 0.5, 0.75, 1].map((t) => blendExpression(start, towards, t).eyes[0]!.h)

    for (let i = 1; i < heights.length; i++) {
      expect(heights[i]!).toBeGreaterThan(heights[i - 1]!)
    }

    expect(heights[0]!).toBeCloseTo(start.eyes[0]!.h, 5)
    expect(heights[4]!).toBeCloseTo(towards.eyes[0]!.h, 5)
  })

  it('blend into the next expression', () => {
    const target = EXPRESSION_BY_ID.get('scared')!
    const e = new BotEngine(100, 'idle', circle(), EXPRESSION_BY_ID.get('neutral')!)
    e.setExpression(target, 1)

    const early = e.sample(1.02).eyes[0]!.d
    const arrived = new BotEngine(100, 'idle', circle(), target).sample(1).eyes[0]!.d
    expect(early).not.toBe(arrived)

    expect(e.sample(1 + BotEngine.SHAPE_MORPH + 0.05).eyes[0]!.d).toBe(arrived)
  })

  it('remain deterministic during blending', () => {
    const e = new BotEngine(100, 'idle', circle(), EXPRESSION_BY_ID.get('neutral')!)
    e.setExpression(EXPRESSION_BY_ID.get('angry')!, 1)
    const midpoint = e.sample(1.12).eyes[0]!.matrix
    e.sample(3)
    expect(e.sample(1.12).eyes[0]!.matrix).toBe(midpoint)
  })

  it('only overrides the face in idle and swirl', () => {
    const expr = EXPRESSION_BY_ID.get('scared')!

    for (const id of ['wink', 'wide', 'notify'] as const) {
      const baseline = new BotEngine(100, id).sample(1)
      expect(new BotEngine(100, id, null, expr).sample(1).eyes, id).toEqual(baseline.eyes)
    }

    for (const id of ['idle', 'swirl'] as const) {
      const baseline = new BotEngine(100, id).sample(1)
      expect(new BotEngine(100, id, null, expr).sample(1).eyes, id).not.toEqual(baseline.eyes)
    }
  })

  it('interpolate all properties including tilt', () => {
    const a = EXPRESSION_BY_ID.get('angry')!
    const b = EXPRESSION_BY_ID.get('sad')!
    const m = blendExpression(a, b, 0.5)
    expect(m.eyes[0]!.tilt).toBeCloseTo(((a.eyes[0]!.tilt ?? 0) + (b.eyes[0]!.tilt ?? 0)) / 2, 5)
    expect(m.split).toBeCloseTo((a.split + b.split) / 2, 5)
    expect(m.gaze.pitch).toBeCloseTo((a.gaze.pitch + b.gaze.pitch) / 2, 5)
  })
})
