import { describe, expect, it } from 'vitest'
import { BotEngine } from './engine.js'
import { EXPRESSIONS, EXPRESSION_BY_ID } from './expressions.js'
import type { ExpressionId } from './expressions.js'
import { SHAPE_BY_ID } from './shapes.js'
import { lookTarget, PITCH, SPIN, SPIN_TIME, spinLook, TURN, YAW_MAX } from './gaze.js'
import type { Aim } from './gaze.js'

const MOODS: readonly ExpressionId[] = ['surprised', 'happy', 'laughing', 'excited', 'proud', 'unimpressed']

function bot(id: ExpressionId = 'neutral') {
  return new BotEngine(100, 'idle', SHAPE_BY_ID.get('circle')!.radii, EXPRESSION_BY_ID.get(id)!)
}

function aim(o: Partial<Aim> = {}): Aim {
  return {
    nx: 0,
    ny: 0,
    turnProgress: 1,
    pointer: true,
    ...o,
  }
}

describe('gaze target', () => {
  it('keeps the original pose before turning', () => {
    const target = lookTarget(aim({ turnProgress: 0, pointer: false }))
    expect(target.mix).toBe(0)
    expect(target.spin).toBe(SPIN)

    const start = bot()
    const original = start.sample(1).eyes.map((eye) => eye.matrix)
    start.setLook(target, 0)
    expect(start.sample(1).eyes.map((eye) => eye.matrix)).toEqual(original)
  })

  it('tracks both axes across the full yaw and pitch range', () => {
    expect(lookTarget(aim()).yaw).toBe(-TURN)
    expect(lookTarget(aim({ nx: -1, ny: -1 }))).toMatchObject({ yaw: -42, pitch: 23 })
    expect(lookTarget(aim({ nx: 1, ny: 1 }))).toMatchObject({ yaw: -10, pitch: -3 })
  })

  it('blends the spin into the target', () => {
    expect(lookTarget(aim({ turnProgress: 0.5 })).spin).toBe(SPIN / 2)
    expect(lookTarget(aim()).spin).toBe(0)
  })
})

describe('visibility of both eyes', () => {
  it('keeps both eyes visible across the tracking range for every expression', () => {
    for (const e of EXPRESSIONS) {
      for (const nx of [-1, 0, 1]) {
        for (const ny of [-1, 0, 1]) {
          const engine = bot(e.id)
          engine.setLook(lookTarget(aim({ nx, ny })), 0)
          const image = engine.sample(1)
          expect(image.eyes, `${e.id} nx=${nx} ny=${ny}`).toHaveLength(2)

          for (const eyeConfig of image.eyes) {
            expect(eyeConfig.alpha, `${e.id} nx=${nx} ny=${ny}`).toBeGreaterThan(0.5)
          }
        }
      }
    }
  })

  it('allows headroom at the tracking limit', () => {
    const engine = bot()
    engine.setLook(
      {
        yaw: -(TURN + YAW_MAX) - 25,
        pitch: 0,
        mix: 1,
        spin: 0,
        wander: 0,
      },
      0,
    )
    expect(engine.sample(1).eyes).toHaveLength(2)
  })
})

describe('spin', () => {
  it('passes behind the body before returning to the left', () => {
    function image(turnProgress: number) {
      const engine = bot()
      engine.setLook(lookTarget(aim({ turnProgress })), 0)

      return engine.sample(1)
    }

    expect(image(0).eyes).toHaveLength(2)
    expect(image(0.5).eyes).toHaveLength(0)
    const complete = image(1).eyes
    expect(complete).toHaveLength(2)

    const withoutSpin = bot()
    withoutSpin.setLook(
      {
        yaw: -TURN,
        pitch: PITCH,
        mix: 1,
        spin: 0,
        wander: 0,
      },
      0,
    )
    expect(complete).toEqual(withoutSpin.sample(1).eyes)
  })
})

describe('arrival spin', () => {
  it('leaves direction and drift to the pose and stops after one turn', () => {
    for (const k of [0, 0.25, 0.5, 0.75, 1]) {
      expect(spinLook(k * SPIN_TIME)).toMatchObject({ mix: 0, wander: 1 })
    }

    expect(spinLook(0)).not.toHaveProperty('roll')
    expect(spinLook(0).spin).toBe(SPIN)
    expect(spinLook(SPIN_TIME + 5).spin).toBe(0)
  })

  it('settles on every selected expression', () => {
    for (const { id } of EXPRESSIONS) {
      const playFrames = bot(id)
      playFrames.setLook(spinLook(SPIN_TIME), 0)
      expect(playFrames.sample(1).eyes[0]!.matrix, id).toBe(bot(id).sample(1).eyes[0]!.matrix)
    }
  })

  it('starts exactly one turn from the target', () => {
    const startValue = bot()
    startValue.setLook(spinLook(0), 0)
    expect(startValue.sample(1).eyes[0]!.matrix).toBe(bot().sample(1).eyes[0]!.matrix)
  })

  it('hides the eyes behind the body mid-turn', () => {
    const midpoint = bot()
    midpoint.setLook(spinLook(SPIN_TIME / 2), 0)
    expect(midpoint.sample(1).eyes).toHaveLength(0)
  })
})

describe('gaze stability', () => {
  function eyeY(m: BotEngine) {
    return m.sample(1).eyes[0]!.coefficients[5]
  }

  it('keeps eyes level when changing moods', () => {
    const heights = MOODS.map((id) => {
      const m = bot(id)
      m.setLook(lookTarget(aim()), 0)

      return eyeY(m)
    })

    const gap = Math.max(...heights) - Math.min(...heights)

    expect(gap, `height difference ${gap.toFixed(1)} px`).toBeLessThan(4)
  })

  it('preserves distinct heights without tracking', () => {
    const heights = EXPRESSIONS.map((e) => eyeY(bot(e.id)))
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(30)
  })

  it('limits tracking moods to zero roll', () => {
    for (const id of MOODS) {
      expect(EXPRESSION_BY_ID.get(id)!.gaze.roll, id).toBe(0)
    }
  })
})
