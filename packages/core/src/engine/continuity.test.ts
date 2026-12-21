import { describe, expect, it } from 'vitest'
import { BotEngine } from './engine.js'
import { EXPRESSION_BY_ID } from './expressions.js'
import { REST_GAZE, liveliness } from './face.js'
import { SHAPE_BY_ID } from './shapes.js'
import { dotPulse, rotationAt, STATES } from './states.js'

describe('animation continuity', () => {
  it('uses the sampled rotation of each state when choosing the direction of a turn', () => {
    for (const state of STATES) {
      for (const t of [0, 0.25, 0.75, state.duration]) {
        expect(rotationAt(state.id, t)).toBe(state.pose(t).sil.rot)
      }
    }
  })

  it('keeps the visible eye steady when the far eye crosses the horizon', () => {
    const engine = new BotEngine(100, 'idle', SHAPE_BY_ID.get('droplet')!.radii)

    function nearEye(yaw: number) {
      engine.setLook({ yaw: 0, pitch: 0, mix: 0, spin: REST_GAZE.yaw - yaw, wander: 0 }, 0, 0)
      return engine.sample(0).eyes[0]!.coefficients[4]
    }

    expect(nearEye(71.03434)).toBeCloseTo(nearEye(71.03437), 2)
  })

  it('grows and shrinks the badge and cutout together', () => {
    for (const offset of [0, 1]) {
      const bot = new BotEngine()
      bot.setState('notify', 0)
      if (offset) {
        bot.setState('idle', offset)
      }

      let last = bot.sample(offset)
      for (let i = 1; i <= 500; i++) {
        const frame = bot.sample(offset + i / 1000)
        for (const key of ['notif', 'notch'] as const) {
          expect(Math.abs((frame[key]?.r ?? 0) - (last[key]?.r ?? 0))).toBeLessThan(0.4)
        }

        last = frame
      }
    }
  })

  it('retargets the visible outline and eye positions even during simultaneous face changes', () => {
    const engine = new BotEngine(
      100,
      'idle',
      SHAPE_BY_ID.get('circle')!.radii,
      EXPRESSION_BY_ID.get('scared')!,
    )

    for (const [i, id] of ['capsule', 'triangle', 'cloud', 'capsule', 'ghost'].entries()) {
      const t = 1 + i * 0.02
      const before = engine.sample(t)
      engine.setShape(SHAPE_BY_ID.get(id)!.radii, t)
      engine.setExpression(EXPRESSION_BY_ID.get(i % 2 ? 'neutral' : 'happy')!, t)
      expect(engine.sample(t).eyes.map((eye) => eye.matrix)).toEqual(before.eyes.map((eye) => eye.matrix))
      expect(engine.sample(t).bodyPath).toBe(before.bodyPath)
    }

    const target = new BotEngine(
      100,
      'idle',
      SHAPE_BY_ID.get('ghost')!.radii,
      EXPRESSION_BY_ID.get('happy')!,
    )
    expect(engine.sample(2)).toEqual(target.sample(2))
  })

  it('clears a custom face and shape without jumping', () => {
    const engine = new BotEngine(
      100,
      'idle',
      SHAPE_BY_ID.get('capsule')!.radii,
      EXPRESSION_BY_ID.get('scared')!,
    )
    const before = engine.sample(1)
    engine.setExpression(null, 1)
    engine.setShape(null, 1)
    expect(engine.sample(1)).toEqual(before)
    expect(engine.sample(2)).toEqual(new BotEngine().sample(2))
  })

  it('keeps the same rotation branch on both sides of a half turn', () => {
    const entering = new BotEngine(100, 'play')
    entering.setState('orbit', 0)
    const leaving = new BotEngine(100, 'orbit')
    leaving.setState('play', 0.34)

    for (const engine of [entering, leaving]) {
      const a = engine.sample(0.4 - 1e-7)
      const b = engine.sample(0.4 + 1e-7)
      const before = a.bodyPath.match(/-?[\d.]+/g)!.map(Number)
      const after = b.bodyPath.match(/-?[\d.]+/g)!.map(Number)
      expect(Math.max(...after.map((v, i) => Math.abs(v - before[i]!)))).toBeLessThan(0.02)
      expect(a.eyes.map((eye) => eye.matrix)).toEqual(b.eyes.map((eye) => eye.matrix))
    }
  })

  it('finishes an active blink when another state requests one', () => {
    const engine = new BotEngine()
    engine.setState('wink', 1)
    const closed = engine.sample(1.1).eyes[0]!.open
    expect(closed).toBeCloseTo(0.06)
    engine.setState('wide', 1.1)
    expect(engine.sample(1.1).eyes[0]!.open).toBe(closed)
    expect(engine.sample(1.21).eyes[0]!.open).toBe(1)
  })

  it('keeps blinking after hours and never cuts a blink at the repeat boundary', () => {
    for (const start of [900, 3600, 86400]) {
      let min = 1
      let maxChange = 0
      let last = liveliness(start).lid

      for (let i = 1; i <= 1200; i++) {
        const current = liveliness(start + i / 120).lid
        min = Math.min(min, current)
        maxChange = Math.max(maxChange, Math.abs(current - last))
        last = current
      }

      expect(maxChange).toBeLessThan(0.11)
      expect(min).toBeLessThan(0.1)
    }
  })

  it('keeps the gaze still when only its weight changes', () => {
    const original = new BotEngine()
    const engine = new BotEngine()
    const start = { yaw: 0, pitch: 0, mix: 0, spin: 0, wander: 0 }
    original.setLook(start, 0)
    engine.setLook(start, 0)
    engine.setLook({ ...start, yaw: REST_GAZE.yaw, pitch: REST_GAZE.pitch, mix: 1 }, 1)

    for (const t of [1, 1.031, 1.1, 1.2, 1.24]) {
      expect(engine.sample(t).eyes).toEqual(original.sample(t).eyes)
    }
  })

  it('eases a thinking dot back to rest before its next pulse', () => {
    for (let i = 0; i < 3; i++) {
      const start = i * 0.5
      expect(dotPulse(start, i)).toBe(0)
      expect(dotPulse(start + 0.375, i)).toBeCloseTo(1)
      expect(dotPulse(start + 0.75 - 1e-5, i)).toBeCloseTo(0, 6)
      expect(dotPulse(start + 0.75, i)).toBe(0)
    }
  })

  it('discards spent effects when a blend is interrupted repeatedly', () => {
    const engine = new BotEngine(100, 'orbit')

    for (let i = 0; i < 120; i++) {
      engine.setState(i % 2 ? 'orbit' : 'swirl', i / 60)
    }

    const frame = engine.sample(2)
    expect(frame.arcs.length).toBeGreaterThan(0)
    expect(new Set(frame.arcs.map((arc) => arc.id)).size).toBe(frame.arcs.length)
    expect(engine['frozenStart']!.arcs.every((arc) => arc.opacity > 0.01)).toBe(true)
  })
})

it('applies a zero-duration gaze without invalidating the next transition', () => {
  const engine = new BotEngine()
  const target = { yaw: 45, pitch: 0, mix: 1, wander: 0, spin: 0 }
  engine.setLook(target, 1, 0)
  const frame = engine.sample(1)

  expect(frame.eyes).toHaveLength(2)

  for (const eye of frame.eyes) {
    expect(eye.matrix).not.toMatch(/NaN|Infinity/)
    expect(eye.alpha).toBe(1)
  }

  engine.setLook(null, 1)
  expect(engine.sample(1)).toEqual(frame)
  expect(engine.sample(2)).toEqual(new BotEngine().sample(2))
})
