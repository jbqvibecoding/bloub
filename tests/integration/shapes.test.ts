import { describe, expect, it } from 'vitest'
import { plushExpression } from '../../packages/plush/src/appearance.js'
import {
  BODY_RADIUS,
  BotEngine,
  EXPRESSIONS,
  blendExpression,
  lookTarget,
  DEFAULT_SHAPE,
  SHAPES,
  STATES,
} from '@meowsora/bloub-core'
import type { BotExpression, BotFrame, RenderedEye, StateId } from '@meowsora/bloub-core'
import type { Point } from '../../packages/core/src/engine/contour.js'
import { eyeOffset } from '../../packages/core/src/engine/eyeFit.js'
import { EXPRESSION_BY_ID, SHAPE_BY_ID } from '@meowsora/bloub-core/internal'

const NEUTRAL = EXPRESSION_BY_ID.get('neutral')!
const SCARED = EXPRESSION_BY_ID.get('scared')!
const CAPSULE = SHAPE_BY_ID.get('capsule')!.radii
const REST = {
  yaw: 0,
  pitch: 0,
  mix: 0,
  spin: 0,
  wander: 1,
}

const POINTER_OFFSETS = [-1, 0, 1]
const POINTERS = POINTER_OFFSETS.flatMap((nx) =>
  POINTER_OFFSETS.map((ny) => ({
    label: `pointer (${nx}, ${ny})`,
    look: lookTarget({ nx, ny, turnProgress: 1, pointer: true }),
  })),
)

function bodyContour(path: string): Point[] {
  // Both the initial move and each cubic curve end with a point on the outline.
  return path.split('C').map((segment) => {
    const coordinates = segment.match(/-?\d+\.?\d*/g)
    if (!coordinates || coordinates.length < 2) {
      throw new Error(`Missing endpoint in body segment: ${segment}`)
    }

    return { x: Number(coordinates.at(-2)), y: Number(coordinates.at(-1)) }
  })
}

function inside(polygon: Point[], { x, y }: Point) {
  let contained = false

  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!
    const b = polygon[j]!

    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) {
      contained = !contained
    }
  }

  return contained
}

function eyeContour(eye: RenderedEye) {
  const r = Math.min(eye.w, eye.h) / 2
  const dx = eye.w / 2 - r
  const dy = eye.h / 2 - r
  const [a, b, c, d, e, f] = eye.coefficients
  const out: Point[] = []

  // Each semicircle includes its two endpoints, where the straight edges begin.
  for (const sign of [-1, 1]) {
    for (let i = 0; i <= 16; i++) {
      const t = Math.PI * (i / 16 - (dx > 0 ? 0.5 : 0))
      const x = sign * (dx + Math.cos(t) * r)
      const y = sign * (dy + Math.sin(t) * r)
      out.push({ x: a * x + c * y + e, y: b * x + d * y + f })
    }
  }

  return out
}

function expectEyesInside(frame: BotFrame, label: string) {
  expect(frame.eyes, label).toHaveLength(2)
  const body = bodyContour(frame.bodyPath)
  const left = eyeContour(frame.eyes[0]!)
  const right = eyeContour(frame.eyes[1]!)
  expect(
    [...left, ...right].every((point) => inside(body, point)),
    `${label} outside`,
  ).toBe(true)

  return { left, right }
}

function overflow(state: StateId, radii: readonly number[], expression: BotExpression | null) {
  const engine = new BotEngine(BODY_RADIUS, state, radii, expression)
  const samples = 60
  const step = 1 / 20
  let maxDistance = 0

  for (let i = 0; i < samples; i++) {
    const frame = engine.sample(i * step)
    if (frame.eyes.length !== 2) {
      throw new Error(`Missing eye in ${state}/${expression?.id ?? 'pose'} at ${i * step}s`)
    }

    const body = bodyContour(frame.bodyPath)

    for (const eye of frame.eyes) {
      for (const p of eyeContour(eye)) {
        if (inside(body, p)) {
          continue
        }

        const nearest = Math.min(...body.map((q) => Math.hypot(q.x - p.x, q.y - p.y)))
        maxDistance = Math.max(maxDistance, nearest)
      }
    }
  }

  return maxDistance
}

// Fixed poses only need one override to check that the supplied face is ignored.
const BASE_STATES = STATES.filter((s) => s.baseBody).map(({ id, baseFace }) => ({
  id,
  faces: baseFace ? [null, ...EXPRESSIONS] : [null, SCARED],
}))

const MEASURED_STATES = STATES.filter((s) => !s.baseBody).map((s) => s.id)

describe('custom body shapes', () => {
  it('contain both eyes for every shape', () => {
    for (const { id, faces } of BASE_STATES) {
      for (const shape of SHAPES) {
        for (const face of faces) {
          const label = `${id}/${shape.id}/${face?.id ?? 'pose'}`
          expect(overflow(id, shape.radii, face), label).toBeLessThanOrEqual(0.05)
        }
      }
    }
  }, 30_000)

  it('render the default circle identically with or without an explicit shape', () => {
    expect(DEFAULT_SHAPE).toBe('circle')
    const circle = SHAPE_BY_ID.get('circle')!.radii

    for (const { id: state, faces } of BASE_STATES) {
      for (const expr of faces) {
        const customized = new BotEngine(BODY_RADIUS, state, circle, expr).sample(1)
        const baseline = new BotEngine(BODY_RADIUS, state, null, expr).sample(1)
        expect(customized.eyes, `${state}/${expr?.id ?? 'pose'}`).toEqual(baseline.eyes)
      }

      expect(eyeOffset(circle, state, NEUTRAL, REST)).toEqual({ x: 0, y: 0 })
    }
  })

  it('preserve states with measured silhouettes', () => {
    expect(MEASURED_STATES).toEqual(expect.arrayContaining(['exclaim', 'alert', 'sleep', 'egg', 'hexagon']))

    for (const state of MEASURED_STATES) {
      const baseline = new BotEngine(BODY_RADIUS, state).sample(1)

      for (const bodyShape of SHAPES) {
        const custom = new BotEngine(BODY_RADIUS, state, bodyShape.radii, null).sample(1)
        expect(custom.eyes, `${state}/${bodyShape.id}`).toEqual(baseline.eyes)
        expect(custom.bodyPath).toBe(baseline.bodyPath)
      }
    }
  })

  it('keep eye size independent of the shape', () => {
    const expected = new BotEngine().sample(1).eyes.map((eye) => eye.d)
    expect(expected).toHaveLength(2)

    for (const { id, radii } of SHAPES) {
      const frame = new BotEngine(BODY_RADIUS, 'idle', radii).sample(1)
      expect(
        frame.eyes.map((eye) => eye.d),
        id,
      ).toEqual(expected)
    }
  })

  it('avoid oscillating corrections', () => {
    function reversals(engine: BotEngine, duration = BotEngine.SHAPE_MORPH) {
      const velocity = [
        { x: 0, y: 0 },
        { x: 0, y: 0 },
      ]
      let previous = engine.sample(0).eyes
      let count = 0
      let amplitude = 0

      for (let t = 1 / 60; t <= duration + 1 / 60; t += 1 / 60) {
        const eyes = engine.sample(t).eyes

        for (const [i, eye] of eyes.entries()) {
          const before = previous[i]!.coefficients
          const dx = eye.coefficients[4] - before[4]
          const dy = eye.coefficients[5] - before[5]
          const distance = Math.hypot(dx, dy)

          if (distance <= 0.05) {
            continue
          }

          const last = velocity[i]!
          if (dx * last.x + dy * last.y < 0) {
            count++
            amplitude = Math.max(amplitude, distance)
          }

          velocity[i] = { x: dx, y: dy }
        }

        previous = eyes
      }

      return { count, amplitude }
    }

    const rest = reversals(new BotEngine(), 3).count
    const morph = reversals(new BotEngine()).count

    for (const { id, radii } of SHAPES) {
      const drift = reversals(new BotEngine(BODY_RADIUS, 'idle', radii), 3)
      expect(drift.count, `${id} drift`).toBeLessThanOrEqual(rest + 1)

      const engine = new BotEngine()
      engine.setShape(radii, 0)
      expect(reversals(engine).count, `morph to ${id}`).toBeLessThanOrEqual(morph + 1)

      for (const expression of EXPRESSIONS) {
        const face = new BotEngine(BODY_RADIUS, 'idle', radii, NEUTRAL)
        face.setExpression(expression, 0)
        const result = reversals(face)
        const label = `${id}/${expression.id}`
        expect(result.amplitude, label).toBeLessThan(14)

        if (id === 'circle') {
          expect(result.count, label).toBe(0)
        }
      }
    }
  })

  it('keeps flat and responsive plush eyes inside and apart at rest and when tracking a pointer', () => {
    const directions = [{ label: 'rest', look: null }, ...POINTERS]
    const faces = new Set([
      ...EXPRESSIONS,
      ...[20, 32, 70, 96].flatMap((size) => EXPRESSIONS.map(({ id }) => plushExpression(null, id, size))),
    ])

    for (const shape of SHAPES) {
      for (const expr of faces) {
        const engine = new BotEngine(BODY_RADIUS, 'idle', shape.radii, expr)
        for (const { look, label } of directions) {
          engine.setLook(look, 0)
          const context = `${shape.id}/${expr.id} w=${expr.eyes[0].w} ${label}`
          const { left, right } = expectEyesInside(engine.sample(8.2), context)
          const leftMax = Math.max(...left.map((point) => point.x))
          const rightMin = Math.min(...right.map((point) => point.x))
          expect(leftMax, `${context} overlapping`).toBeLessThan(rightMin)
        }
      }
    }
  })

  it('keeps wide eyes inside each shape across gaze directions and blinks', () => {
    for (const shape of SHAPES) {
      const engine = new BotEngine(BODY_RADIUS, 'wide', shape.radii)

      for (const { look, label } of POINTERS) {
        engine.setLook(look, 0, 0)

        for (const t of [1, 1.481, 1.58]) {
          expectEyesInside(engine.sample(t), `${shape.id} ${label} at ${t}s`)
        }
      }
    }
  })

  it('leaves room for gaze drift on a tapered body', () => {
    const engine = new BotEngine(BODY_RADIUS, 'wide', SHAPE_BY_ID.get('droplet')!.radii)
    engine.setLook(lookTarget({ nx: 1, ny: 1, turnProgress: 1, pointer: false }), 0, 0)

    expectEyesInside(engine.sample(53.376), 'droplet at 53.376s')
  })

  it('fits custom and blended expressions according to geometry even when their IDs match', () => {
    const baseline = new BotEngine(BODY_RADIUS, 'idle', CAPSULE, NEUTRAL).sample(1)
    const scared = new BotEngine(BODY_RADIUS, 'idle', CAPSULE, SCARED).sample(1)
    expect(scared.eyes).not.toEqual(baseline.eyes)

    for (const expr of [{ ...NEUTRAL, id: SCARED.id }, blendExpression(NEUTRAL, SCARED, 0)]) {
      expect(new BotEngine(BODY_RADIUS, 'idle', CAPSULE, expr).sample(1).eyes).toEqual(baseline.eyes)
    }
  })

  it('avoids jumping when a gaze crosses the center', () => {
    const left = eyeOffset(CAPSULE, 'idle', SCARED, { ...REST, mix: 1, yaw: -0.001 })
    const right = eyeOffset(CAPSULE, 'idle', SCARED, { ...REST, mix: 1, yaw: 0.001 })
    expect(Math.hypot(left.x - right.x, left.y - right.y)).toBeLessThan(0.001)
  })

  it('reuses offsets across frames for the same face and direction', () => {
    const fit = eyeOffset(CAPSULE, 'idle', SCARED, REST)
    expect(eyeOffset(CAPSULE, 'idle', SCARED, REST)).toBe(fit)
  })
})
