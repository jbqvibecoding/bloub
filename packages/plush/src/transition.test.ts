import { describe, expect, it } from 'vitest'
import { BotEngine, BODY_RADIUS } from '@meowsora/bloub-core'
import { radiusAtAngle } from '../../core/src/engine/contour.js'
import { lerp, TAU, SHAPE_BY_ID } from '@meowsora/bloub-core/internal'
import { DURATION, POP, SHRINK_TIME, PLUSH_TRANSITIONS, popCurve, transitionFrame } from './transition'

const STEP_SIZE = 1 / 240

const EDGE_ON = 0.05

describe('body transitions', () => {
  it('start and end at full scale with the correct body', () => {
    for (const t of PLUSH_TRANSITIONS) {
      const before = transitionFrame(t, -STEP_SIZE)
      expect([before.body, before.sx, before.sy, before.switched], t).toEqual(['before', 1, 1, false])
      const end = transitionFrame(t, t === 'cut' ? 0 : DURATION[t])
      expect([end.body, end.blend, end.sx, end.sy, end.switched, end.finished], t).toEqual([
        'after',
        1,
        1,
        1,
        true,
        true,
      ])

      if (t === 'cut') {
        continue
      }

      const startTime = transitionFrame(t, 0)
      expect(startTime.sx, t).toBeCloseTo(1, 6)
      expect(startTime.body === 'after' ? 1 : startTime.blend, t).toBeCloseTo(0, 6)
    }
  })

  it('keep changes continuous', () => {
    for (const t of PLUSH_TRANSITIONS.filter((t) => t !== 'cut')) {
      let previous = transitionFrame(t, 0)
      let maxChange = 0

      for (let s = STEP_SIZE; s <= DURATION[t] + STEP_SIZE; s += STEP_SIZE) {
        const r = transitionFrame(t, s)

        function weight(x: typeof r) {
          return x.body === 'before' ? 0 : x.body === 'after' ? 1 : x.blend
        }

        if (r.body !== previous.body && r.body !== 'both' && previous.body !== 'both') {
          expect(Math.max(r.sx * r.sy, previous.sx * previous.sy), `${t} switches at ${s}`).toBeLessThan(
            EDGE_ON,
          )
        } else {
          maxChange = Math.max(maxChange, Math.abs(weight(r) - weight(previous)))
        }

        maxChange = Math.max(maxChange, Math.abs(r.sx - previous.sx), Math.abs(r.sy - previous.sy))
        previous = r
      }

      expect(maxChange, t).toBeLessThan((5 / Math.min(DURATION[t], SHRINK_TIME)) * STEP_SIZE * 1.05)
    }
  })

  it('switch the engine shape when the flip is edge-on', () => {
    for (let s = 0; s < DURATION.flip; s += STEP_SIZE) {
      const r = transitionFrame('flip', s)
      const before = transitionFrame('flip', s - STEP_SIZE)

      if (r.switched && !before.switched) {
        expect(r.sx).toBeLessThan(EDGE_ON)
      }
    }
  })

  it('reuse the notification bounce for pop', () => {
    expect(POP).toBeGreaterThan(0.2)
    expect(Math.max(...Array.from({ length: 200 }, (_, i) => popCurve((i / 200) * POP)))).toBeGreaterThan(
      1.1,
    )
    expect(popCurve(POP)).toBe(1)
  })

  it('warp the plush image to follow the engine outline', () => {
    const before = SHAPE_BY_ID.get('circle')!.radii
    const after = SHAPE_BY_ID.get('diamond')!.radii
    const engine = new BotEngine(BODY_RADIUS, 'idle', before, null)
    const t0 = 3.2
    engine.setShape(after, t0)
    const bodyShape = engine as unknown as { shapeAtTime(t: number): number[] }

    for (let s = 0; s <= DURATION.warp + 0.05; s += STEP_SIZE * 7) {
      const engineUnderTest = bodyShape.shapeAtTime(t0 + s)
      const { blend } = transitionFrame('warp', s)

      // The fragment shader interpolates two sampled radii, including between profile points.
      for (let i = 0; i < before.length * 2; i++) {
        const angle = (i * TAU) / (before.length * 2)
        const radius = lerp(radiusAtAngle(before, angle), radiusAtAngle(after, angle), blend)
        expect(radius).toBeCloseTo(radiusAtAngle(engineUnderTest, angle), 12)
      }
    }
  })
})
