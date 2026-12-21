import { describe, expect, it } from 'vitest'
import { BotEngine } from './engine.js'
import type { Look } from './engine.js'
import { EXPRESSION_BY_ID } from './expressions.js'
import { REST_GAZE } from './face.js'
import { SHAPE_BY_ID } from './shapes.js'
import { SEQUENCE, STATES } from './states.js'
import type { StateId } from './states.js'

function anchors(d: string): Array<[number, number]> {
  const out: Array<[number, number]> = []
  const head = /^M(-?[\d.]+) (-?[\d.]+)/.exec(d)

  if (head) {
    out.push([+head[1]!, +head[2]!])
  }

  for (const seg of d.matchAll(/C[-\d. ]+? (-?[\d.]+) (-?[\d.]+)(?=C|Z)/g)) {
    out.push([+seg[1]!, +seg[2]!])
  }

  return out
}

function footprint(d: string) {
  const pts = anchors(d)
  const xs = pts.map((p) => p[0])
  const ys = pts.map((p) => p[1])

  return {
    w: (Math.max(...xs) - Math.min(...xs)) / 100,
    h: (Math.max(...ys) - Math.min(...ys)) / 100,
  }
}

const BOUNDS: Array<[StateId, number, number, number, number]> = [
  ['idle', 0.5, 2.0, 2.0, 0.05],
  ['egg', 0.9, 1.653, 2.0, 0.06],
  ['hexagon', 0.9, 1.82, 2.01, 0.07],
  ['exclaim', 0.9, 0.263, 0.842, 0.03],
  ['alert', 0.8, 0.421, 0.753, 0.04],
  ['sleep', 0.6, 0.317, 0.317, 0.03],
  ['comet', 1.0, 0.258, 0.258, 0.03],
]

describe('silhouettes', () => {
  for (const [id, t, w, h, tol] of BOUNDS) {
    it(`matches the measured bounds of "${id}"`, () => {
      const e = new BotEngine(100, id)
      const { w: gw, h: gh } = footprint(e.sample(t).bodyPath)
      expect(Math.abs(gw - w)).toBeLessThan(tol)
      expect(Math.abs(gh - h)).toBeLessThan(tol)
    })
  }

  it('draws a circle at rest', () => {
    const e = new BotEngine()
    const { w, h } = footprint(e.sample(0.5).bodyPath)
    expect(Math.abs(w - h)).toBeLessThan(0.03)
  })

  it('points the wide triangle upwards', () => {
    const e = new BotEngine(100, 'play')
    const { w, h } = footprint(e.sample(0.9).bodyPath)
    expect(w).toBeGreaterThan(h)
    expect(Math.abs(w - 1.99)).toBeLessThan(0.08)
  })
})

describe('engine', () => {
  it('returns identical frames at the same time', () => {
    const a = new BotEngine(100, 'orbit')
    const b = new BotEngine(100, 'orbit')
    expect(a.sample(1.3).bodyPath).toBe(b.sample(1.3).bodyPath)

    const first = a.sample(0.7).bodyPath
    a.sample(2.5)
    expect(a.sample(0.7).bodyPath).toBe(first)
  })

  it('replays intermediate frames consistently', () => {
    const e = new BotEngine()
    e.setState('egg', 1)
    const during = e.sample(1.2).bodyPath
    e.sample(3)
    expect(e.sample(1.2).bodyPath).toBe(during)
  })

  it('handles sample times before a state change', () => {
    const e = new BotEngine()
    const before = e.sample(0.5).bodyPath
    e.setState('egg', 1)
    expect(e.sample(0.5).bodyPath).toBe(before)
  })

  it('changes the outline over time', () => {
    const e = new BotEngine(100, 'thinking')
    const paths = [0.1, 0.4, 0.8, 1.2].map((t) => e.sample(t).bodyPath)
    expect(new Set(paths).size).toBe(paths.length)
  })

  it('interpolates outlines continuously', () => {
    const e = new BotEngine()
    e.setState('egg', 1)
    const widths = [1, 1.1, 1.2, 1.3, 1.4].map((t) => footprint(e.sample(t).bodyPath).w)

    for (let i = 1; i < widths.length; i++) {
      expect(widths[i]!).toBeLessThan(widths[i - 1]!)
    }

    expect(widths[0]!).toBeCloseTo(2, 1)
    expect(footprint(e.sample(2).bodyPath).w).toBeCloseTo(1.65, 1)
  })

  it('keeps the body inside the viewBox', () => {
    for (const s of STATES) {
      const e = new BotEngine(100, s.id)

      for (const t of [0.2, 0.9, 1.8, 3]) {
        const pts = anchors(e.sample(t).bodyPath)

        for (const [x, y] of pts) {
          expect(Math.abs(x)).toBeLessThan(158)
          expect(Math.abs(y)).toBeLessThan(158)
        }
      }
    }
  })
})

describe('custom shapes', () => {
  function radii(id: string) {
    return SHAPE_BY_ID.get(id)!.radii
  }

  function height(e: BotEngine, t: number) {
    return footprint(e.sample(t).bodyPath).h
  }

  it('replace the resting silhouette', () => {
    const round = new BotEngine()
    const droplet = new BotEngine(100, 'idle', radii('droplet'))
    expect(droplet.sample(1).bodyPath).not.toBe(round.sample(1).bodyPath)
  })

  it('morph smoothly between shapes', () => {
    const e = new BotEngine(100, 'idle', radii('circle'))

    expect(height(e, 1)).toBeCloseTo(2, 1)
    e.setShape(radii('capsule'), 1)

    const steps = [1.06, 1.14, 1.26].map((t) => height(e, t))

    for (let i = 1; i < steps.length; i++) {
      expect(steps[i]!).toBeLessThan(steps[i - 1]!)
    }

    expect(steps[0]!).toBeLessThan(2)
    expect(steps[steps.length - 1]!).toBeGreaterThan(1.24)

    expect(height(e, 1 + BotEngine.SHAPE_MORPH + 0.05)).toBeCloseTo(1.24, 1)
  })

  it('produce deterministic intermediate frames', () => {
    const e = new BotEngine(100, 'idle', radii('circle'))
    e.setShape(radii('capsule'), 1)
    const midpoint = e.sample(1.1).bodyPath

    e.sample(3)
    expect(e.sample(1.1).bodyPath).toBe(midpoint)
  })
})

describe('states', () => {
  it('includes all 14 reference states in the default sequence', () => {
    expect(SEQUENCE).toHaveLength(14)
    expect(new Set(SEQUENCE).size).toBe(14)

    for (const id of SEQUENCE) {
      expect(
        STATES.some((s) => s.id === id),
        id,
      ).toBe(true)
    }
  })

  it('keeps interface transitions separate', () => {
    const outsideSequence = STATES.filter((s) => !SEQUENCE.includes(s.id)).map((s) => s.id)
    expect(outsideSequence).toEqual(['swirl'])
  })

  it('only draws eyes in states with faces', () => {
    const customized: StateId[] = ['idle', 'wink', 'wide', 'notify', 'egg', 'hexagon']
    const baseline: StateId[] = ['thinking', 'alert', 'exclaim', 'sleep']

    for (const id of customized) {
      expect(new BotEngine(100, id).sample(0.9).eyes.length).toBe(2)
    }

    for (const id of baseline) {
      expect(new BotEngine(100, id).sample(0.9).eyes.length).toBe(0)
    }
  })

  it('cuts a notch around the notification badge', () => {
    const f = new BotEngine(100, 'notify').sample(1)
    expect(f.notif).not.toBeNull()
    expect(f.notch).not.toBeNull()

    expect((f.notch!.r - f.notif!.r) / 100).toBeCloseTo(0.054, 2)

    expect(Math.hypot(f.notif!.x, f.notif!.y) / 100).toBeCloseTo(1.003, 1)
  })

  it('draws rings in front of and behind the body', () => {
    const f = new BotEngine(100, 'orbit').sample(1.4)
    expect(f.arcs.length).toBeGreaterThan(3)
    expect(f.arcs.some((a) => a.back.length > 0)).toBe(true)
    expect(f.arcs.some((a) => a.front.length > 0)).toBe(true)
  })

  it('spirals burst particles towards the centre', () => {
    const e = new BotEngine(100, 'burst')

    function radius(t: number) {
      const d = e.sample(t).dots[0]

      return d ? Math.hypot(d.x, d.y) : 0
    }

    expect(radius(0.15)).toBeGreaterThan(radius(0.45))
    expect(radius(0.45)).toBeGreaterThan(0)
  })
})

describe('pointer tracking', () => {
  function look(overrides: Partial<Look>): Look {
    return {
      yaw: 0,
      pitch: 0,
      mix: 1,
      spin: 0,
      wander: 0,
      ...overrides,
    }
  }

  function eyeX(e: BotEngine, t: number) {
    return e.sample(t).eyes[0]!.coefficients[4]
  }

  function amplitude(e: BotEngine, from: number, to: number) {
    const xs: number[] = []

    for (let t = from; t <= to; t += 0.1) {
      xs.push(eyeX(e, t))
    }

    return Math.max(...xs) - Math.min(...xs)
  }

  it('uses the original gaze until given a target', () => {
    const plain = new BotEngine()
    const aim = new BotEngine()
    aim.setLook(null, 0)
    expect(aim.sample(1).eyes[0]!.matrix).toBe(plain.sample(1).eyes[0]!.matrix)
  })

  it('reaches an absolute yaw', () => {
    const right = new BotEngine()
    const left = new BotEngine()
    right.setLook(look({ yaw: 45 }), 0)
    left.setLook(look({ yaw: -45 }), 0)
    const t = 1 + BotEngine.LOOK_MORPH
    expect(eyeX(right, t)).toBeGreaterThan(eyeX(left, t) + 40)
  })

  it('replaces the yaw of the pose', () => {
    const model = EXPRESSION_BY_ID.get('neutral')!

    function facing(yaw: number) {
      return new BotEngine(100, 'idle', null, {
        ...model,
        gaze: { ...model.gaze, yaw },
      })
    }

    const a = facing(-30)
    const b = facing(60)

    expect(Math.abs(eyeX(a, 1) - eyeX(b, 1))).toBeGreaterThan(40)

    a.setLook(look({ yaw: -26 }), 1)
    b.setLook(look({ yaw: -26 }), 1)

    const t = 1 + BotEngine.LOOK_MORPH
    expect(eyeX(a, t)).toBeCloseTo(eyeX(b, t), 5)
  })

  it('finishes a spin on target', () => {
    const direct = new BotEngine()
    const running = new BotEngine()
    direct.setLook(look({ yaw: -26 }), 0)
    running.setLook(look({ yaw: -26, spin: 360 }), 0)
    const t = 1 + BotEngine.LOOK_MORPH

    expect(running.sample(t).eyes[0]!.matrix).toBe(direct.sample(t).eyes[0]!.matrix)

    const mi = new BotEngine()
    mi.setLook(look({ yaw: -26, spin: 180 }), 0)
    expect(mi.sample(t).eyes).toHaveLength(0)
  })

  it('suppresses wander while tracking the pointer', () => {
    const uncapped = new BotEngine()
    const held = new BotEngine()
    held.setLook(look({ yaw: REST_GAZE.yaw }), 0)

    expect(amplitude(uncapped, 0, 6)).toBeGreaterThan(4)
    expect(amplitude(held, 1, 8)).toBeLessThan(2)
    expect(amplitude(uncapped, 1, 8)).toBeGreaterThan(5 * amplitude(held, 1, 8))
  })

  it('restores the original gaze on release', () => {
    const plain = new BotEngine()
    const e = new BotEngine()
    e.setLook(look({ yaw: -20, pitch: -10 }), 0)
    e.sample(1)
    e.setLook(null, 1)

    expect(eyeX(e, 1.05)).not.toBeCloseTo(eyeX(plain, 1.05), 1)
    const finished = 1 + BotEngine.LOOK_MORPH
    expect(eyeX(e, finished)).toBeCloseTo(eyeX(plain, finished), 5)
  })

  it('samples the tracking transition deterministically', () => {
    const e = new BotEngine()
    e.setLook(look({ yaw: -18, pitch: -8 }), 1)
    const midpoint = e.sample(1.1).eyes[0]!.matrix

    e.sample(3)
    expect(e.sample(1.1).eyes[0]!.matrix).toBe(midpoint)
  })

  it('rejects nonfinite targets', () => {
    const valid = new BotEngine()
    const e = new BotEngine()
    e.setLook(look({ yaw: NaN, pitch: 10 }), 0)
    expect(e.sample(1).eyes[0]!.matrix).toBe(valid.sample(1).eyes[0]!.matrix)

    e.setLook(look({ yaw: -26, pitch: 10 }), 1)
    expect(e.sample(1 + BotEngine.LOOK_MORPH).eyes[0]!.matrix).not.toBe(
      valid.sample(1 + BotEngine.LOOK_MORPH).eyes[0]!.matrix,
    )
  })

  it('retains subtle motion without pointer input', () => {
    const withoutPointer = new BotEngine()
    withoutPointer.setLook(look({ yaw: -26, pitch: 10, wander: 1 }), 0)
    const withPointer = new BotEngine()
    withPointer.setLook(look({ yaw: -26, pitch: 10 }), 0)

    expect(eyeX(withoutPointer, 1)).toBeLessThan(0)
    expect(eyeX(withPointer, 1)).toBeLessThan(0)

    expect(amplitude(withoutPointer, 1, 8)).toBeGreaterThan(5 * amplitude(withPointer, 1, 8))
  })
})

describe('reset', () => {
  it('forgets the previous state immediately', () => {
    const blended = new BotEngine()
    blended.setState('egg', 0)
    const resetEngine = new BotEngine()
    resetEngine.reset('egg', 0)

    expect(blended.sample(0).bodyPath).not.toBe(resetEngine.sample(0).bodyPath)

    expect(resetEngine.sample(0).bodyPath).toBe(new BotEngine(100, 'egg').sample(0).bodyPath)
  })

  it('sets the specified state start time', () => {
    const early = new BotEngine()
    early.reset('alert', 0)
    const late = new BotEngine()
    late.reset('alert', 5)

    expect(early.sample(5).bodyPath).not.toBe(late.sample(5).bodyPath)
    expect(late.state).toBe('alert')
  })

  it('keeps sampling deterministic', () => {
    const e = new BotEngine()
    e.reset('orbit', 0)
    const early = e.sample(0.3).bodyPath
    e.sample(9)
    expect(e.sample(0.3).bodyPath).toBe(early)
  })
})

describe('interrupted transitions', () => {
  const FRAME = 1 / 60

  function jumpAfter(changes: Array<[StateId, number]>, at: number) {
    const e = new BotEngine()
    for (const [id, time] of changes) {
      if (time <= at) {
        e.setState(id, time)
      }
    }

    function distances(t: number) {
      return e.sample(t).eyes.map(({ coefficients: [, , , , x, y] }) => Math.hypot(x, y))
    }

    let previous = distances(at)
    let maxChange = 0
    for (const step of [1, 2]) {
      const current = distances(at + step * FRAME)
      expect(current).toHaveLength(previous.length)
      maxChange = Math.max(maxChange, ...current.map((d, i) => Math.abs(d - previous[i]!)))
      previous = current
    }

    return maxChange
  }

  const NORMAL = 14

  it('limits displacement to that of normal transitions', () => {
    const spaced = jumpAfter(
      [
        ['wide', 0.5],
        ['idle', 2],
      ],
      2,
    )
    expect(spaced).toBeLessThan(NORMAL)

    expect(
      jumpAfter(
        [
          ['wide', 0.5],
          ['idle', 0.6],
        ],
        0.6,
      ),
    ).toBeLessThanOrEqual(spaced)
  })

  it('handles consecutive interruptions', () => {
    const series: Array<[StateId, number]> = [
      ['wide', 0.5],
      ['idle', 0.55],
      ['egg', 0.6],
      ['orbit', 0.65],
      ['notify', 0.7],
    ]

    for (const [, at] of series.slice(1)) {
      expect(jumpAfter(series, at), `change at ${at}s`).toBeLessThan(NORMAL)
    }
  })

  it('freezes the eye offset of the custom shape', () => {
    const EPS = 1e-4

    function centers(e: BotEngine, t: number) {
      return e.sample(t).eyes.flatMap(({ coefficients: [, , , , x, y] }) => [x, y])
    }

    const sequences: StateId[][] = [
      ['notify', 'idle', 'notify'],
      ['wide', 'wink', 'idle'],
      ['wink', 'wide', 'notify'],
    ]

    for (const shape of SHAPE_BY_ID.values()) {
      for (const series of sequences) {
        const e = new BotEngine(100, 'idle', shape.radii, EXPRESSION_BY_ID.get('neutral')!)
        let t = 1

        for (const id of series) {
          const before = centers(e, t - EPS)
          e.setState(id, t)
          const after = centers(e, t + EPS)
          const gap = Math.max(...before.map((v, i) => Math.abs(v - after[i]!)))
          expect(gap, `${shape.id} ${series.join('>')} at ${t}s`).toBeLessThan(0.5)
          t += 0.05
        }
      }
    }
  })

  it('preserves the original timing of spaced transitions', () => {
    const withHistory = new BotEngine()
    withHistory.setState('thinking', 1)
    withHistory.setState('wink', 2)
    const direct = new BotEngine()
    direct.reset('wink', 2)

    withHistory.setState('alert', 3)
    direct.setState('alert', 3)

    for (const t of [3, 3.05, 3.2, 3.5, 3.9]) {
      expect(withHistory.sample(t)).toEqual(direct.sample(t))
    }
  })
})

describe('interrupted expression changes', () => {
  const EPS = 1e-4

  function centers(e: BotEngine, t: number) {
    return e.sample(t).eyes.flatMap(({ coefficients: [, , , , x, y], w, h }) => [x, y, w, h])
  }

  function gap(a: number[], b: number[]) {
    return Math.max(...a.map((v, i) => Math.abs(v - b[i]!)))
  }

  const ids = ['neutral', 'happy', 'sad', 'surprised', 'angry', 'sleepy'] as const

  function expr(id: string) {
    return EXPRESSION_BY_ID.get(id)!
  }

  it('stay continuous across all shapes and sample times', () => {
    for (const shape of SHAPE_BY_ID.values()) {
      for (const [i, a] of ids.entries()) {
        const b = ids[(i + 1) % ids.length]!
        const c = ids[(i + 2) % ids.length]!

        for (const delay of [0.02, 0.08, 0.2, 0.4]) {
          const e = new BotEngine(100, 'idle', shape.radii, expr(a))
          e.setExpression(expr(b), 1)
          const t = 1 + delay
          const before = centers(e, t - EPS)
          e.setExpression(expr(c), t)
          expect(gap(before, centers(e, t + EPS)), `${shape.id} ${a}>${b}>${c} at ${delay}s`).toBeLessThan(
            0.5,
          )
        }
      }
    }
  })

  it('handle repeated interruptions', () => {
    const e = new BotEngine(100, 'idle', SHAPE_BY_ID.get('capsule')!.radii, expr('neutral'))
    let t = 1

    for (const id of [...ids, ...ids]) {
      const before = centers(e, t - EPS)
      e.setExpression(expr(id), t)
      expect(gap(before, centers(e, t + EPS)), `${id} at ${t}s`).toBeLessThan(0.5)
      t += 0.06
    }
  })

  it('preserve spaced transitions', () => {
    const radii = SHAPE_BY_ID.get('cloud')!.radii
    const withHistory = new BotEngine(100, 'idle', radii, expr('neutral'))
    withHistory.setExpression(expr('happy'), 1)
    withHistory.setExpression(expr('sad'), 1.5)
    const withoutHistory = new BotEngine(100, 'idle', radii, expr('happy'))
    withoutHistory.setExpression(expr('sad'), 1.5)

    for (let t = 1.5; t < 2.5; t += 1 / 60) {
      expect(withHistory.sample(t)).toEqual(withoutHistory.sample(t))
    }
  })

  it('checks for rest after morphs and blinks without changing the frame', () => {
    const e = new BotEngine(100, 'idle', SHAPE_BY_ID.get('circle')!.radii, EXPRESSION_BY_ID.get('neutral')!)

    let t = 20

    while (t < 21 && !e.quiet(t)) {
      t += 0.01
    }

    const before = e.sample(t)
    expect(e.quiet(t)).toBe(true)
    expect(e.sample(t)).toEqual(before)

    e.setShape(SHAPE_BY_ID.get('diamond')!.radii, t)
    expect(e.quiet(t + BotEngine.SHAPE_MORPH / 2)).toBe(false)
    e.setExpression(EXPRESSION_BY_ID.get('surprised')!, t)
    expect(e.quiet(t + BotEngine.SHAPE_MORPH / 2)).toBe(false)

    const stateId = STATES.find((s) => s.blinkIn && s.id !== 'idle')!
    e.setState(stateId.id, t)
    expect(e.quiet(t + 0.1)).toBe(false)
    expect(e.quiet(t + 0.01)).toBe(false)

    let quietCount = 0
    let blinking = 0

    for (let u = t + Math.max(stateId.morph, BotEngine.SHAPE_MORPH) + 0.01; u < t + 40; u += 0.01) {
      if (e.quiet(u)) {
        quietCount++
      } else {
        blinking++
      }
    }

    expect(quietCount).toBeGreaterThan(0)
    expect(blinking).toBeGreaterThan(0)
  })
})
