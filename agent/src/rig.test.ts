import { describe, expect, it } from 'vitest'
import { TAU, radiusAtAngle } from '@meowsora/bloub-core/internal'
import { createFigure } from './figure.js'
import { FULL } from './flat.js'
import { MATERIAL_IDS } from './materials.js'
import { FIRST_SNORE, POM, STALK, deform } from './pose.js'
import { Rig } from './rig.js'
import { SHAPE_IDS } from './shapes.js'
import { STEP } from './springs.js'
import { STATE_IDS } from './states.js'
import { ART_STYLE_IDS } from './styles.js'
import type { EyePose, Pose } from './pose.js'
import type { RigInput } from './rig.js'
import type { AgentState } from './states.js'

const FRAME = 1 / 60

function input(state: AgentState, options: Partial<RigInput> = {}): RigInput {
  return {
    state,
    progress: null,
    level: null,
    look: null,
    press: null,
    reduced: false,
    optics: {
      eyes: 1,
      wires: 1,
    },
    ...options,
  }
}

function run(
  rig: Rig,
  seconds: number,
  options: RigInput,
  visit?: (pose: Pose) => void,
  frame: number = FRAME,
) {
  for (let i = 0; i < Math.round(seconds / frame); i++) {
    const pose = rig.advance(frame, options)
    visit?.(pose)
  }
}

/** Ends of the antenna, the pom-pom and both eyes: the parts whose jumps would be visible. */
function landmarks({ wires, eyes, body }: Pose) {
  const main = wires[STALK]!
  const pom = wires[POM]!

  return [
    main.points[0]!,
    main.points[1]!,
    main.points[92]!,
    main.points[93]!,
    pom.points[0]!,
    pom.points[1]!,
    eyes[0].x,
    eyes[0].y,
    eyes[1].x,
    eyes[1].y,
    body.y,
    body.sx,
    body.sy,
  ]
}

/** Smallest distance from the edge of an eye to the outline of the body. */
function eyeMargin({ figure, eyes }: Pose) {
  function margin({ x, y, ax, ay, bx, by, width, height }: EyePose, angle: number) {
    const radius = Math.min(width, height) / 2
    const u = Math.cos(angle) * radius + Math.sign(Math.cos(angle)) * (width / 2 - radius)
    const v = Math.sin(angle) * radius + Math.sign(Math.sin(angle)) * (height / 2 - radius)
    const right = x + ax * u + bx * v
    const down = y + ay * u + by * v - figure.y

    return radiusAtAngle(figure.radii, Math.atan2(down, right)) - Math.hypot(right, down)
  }

  return Math.min(
    ...eyes.flatMap((eye) => Array.from({ length: 24 }, (_, i) => margin(eye, (i / 24) * TAU))),
  )
}

/** Largest distance of the coat from the middle of the canvas. */
function spread({ figure, body, fur }: Pose) {
  const reach = figure.radii.map((radius, i) => {
    const angle = (i / figure.radii.length) * TAU
    const length = radius + fur.length * 0.9
    const [x] = deform(body, Math.cos(angle) * length, Math.sin(angle) * length + figure.y)

    return Math.abs(x)
  })

  return Math.max(...reach)
}

function extent({ wires, figure }: Pose) {
  const box = { left: 0, right: 0, top: 0, bottom: 0 }

  for (const { points, radius, alpha } of wires) {
    if (alpha < 0.05 || radius < 0.004) {
      continue
    }

    for (let i = 0; i < points.length; i += 4) {
      // Fibers reach past the radius of the wire.
      const reach = radius * (figure.pile ? 1.25 : 1)
      box.left = Math.min(box.left, points[i]! - reach)
      box.right = Math.max(box.right, points[i]! + reach)
      box.top = Math.min(box.top, points[i + 1]! - reach)
      box.bottom = Math.max(box.bottom, points[i + 1]! + reach)
    }
  }

  return box
}

describe('Rig', () => {
  it('repeats the same motion for the same input', () => {
    const a = new Rig(input('idle'))
    const b = new Rig(input('idle'))

    for (const state of STATE_IDS) {
      run(a, 0.8, input(state))
      run(b, 0.8, input(state))
    }

    expect(landmarks(a.pose)).toEqual(landmarks(b.pose))
  })

  it('moves at the same speed at any frame rate', () => {
    const smooth = new Rig(input('idle'))
    const rough = new Rig(input('idle'))

    for (let i = 0; i < 120; i++) {
      smooth.advance(1 / 120, input('success'))
    }

    for (let i = 0; i < 20; i++) {
      rough.advance(1 / 20, input('success'))
    }

    const expected = landmarks(smooth.pose)

    for (const [i, value] of landmarks(rough.pose).entries()) {
      expect(value).toBeCloseTo(expected[i]!, 1)
    }
  })

  it.each(STATE_IDS)('keeps %s inside the canvas', (state) => {
    const rig = new Rig(input('idle'))
    run(rig, 0.5, input('idle'))
    run(rig, 9, input(state, { level: state === 'listening' ? 1 : null }), (pose) => {
      const { left, right, top } = extent(pose)
      expect(left).toBeGreaterThan(FULL.x)
      expect(right).toBeLessThan(FULL.x + FULL.size)
      expect(top).toBeGreaterThan(FULL.y)
      expect(Math.abs(pose.body.x) + pose.body.sx).toBeLessThan(FULL.size / 2 - 0.12)
    })
  })

  it.each([
    ...SHAPE_IDS.map((shape) => createFigure(shape)),
    ...MATERIAL_IDS.map((material) => createFigure('triangle', material)),
  ])('keeps $shape made of $material inside the canvas', (figure) => {
    for (const state of STATE_IDS) {
      const options = { figure, level: state === 'listening' ? 1 : null }
      const rig = new Rig(input('idle', options))
      let top = 0
      let side = 0

      run(rig, 5, input(state, options), (pose) => {
        const { left, right, top: height } = extent(pose)
        top = Math.min(top, height)
        side = Math.max(side, -left, right, spread(pose))
      })

      // A wave of the loudest voice may lose half a pixel.
      expect(top, state).toBeGreaterThan(FULL.y - 0.01)
      expect(side, state).toBeLessThan(FULL.size / 2)
    }
  })

  it.each(SHAPE_IDS)('keeps the eyes on %s wherever they look', (shape) => {
    const optics = { eyes: 1.26, wires: 1.08 }

    for (const state of STATE_IDS) {
      for (const [x, y] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ] as const) {
        const options = input(state, { figure: createFigure(shape), look: { x, y }, optics })
        const rig = new Rig(options)
        run(rig, 0.8, options, (pose) => {
          expect(eyeMargin(pose), `${state} looking at ${x}, ${y}`).toBeGreaterThan(0.02)
        })
      }
    }
  })

  it('keeps the wires in the order that art styles rely on', () => {
    const rig = new Rig(input('idle'))
    run(rig, 0.5, input('success'))
    const { wires } = rig.pose

    expect(wires[STALK]!.length).toBeGreaterThan(0.3)
    expect(wires.slice(POM + 1, FIRST_SNORE).some(({ alpha, radius }) => alpha * radius > 0)).toBe(true)

    // Only snores are left once the agent sleeps.
    run(rig, 6, input('asleep'))
    expect(wires.slice(POM + 1, FIRST_SNORE).every(({ alpha, radius }) => alpha * radius === 0)).toBe(true)
    expect(wires.slice(FIRST_SNORE).some(({ alpha, length }) => alpha * length > 0.1)).toBe(true)
  })

  it('changes shape, material and art style while the body is flat', () => {
    const before = input('idle', { figure: createFigure('round', 'fur') })
    const after = input('idle', { figure: createFigure('octopus', 'clay', 'comic') })
    const rig = new Rig(before)
    let height = 1
    let changes = 0
    let last = rig.pose.figure

    run(rig, 1.2, after, ({ figure, body }) => {
      if (figure !== last) {
        height = body.sy
        changes++
        last = figure
      }
    })

    expect(changes).toBe(1)
    expect(last).toBe(after.figure)
    expect(height).toBeLessThan(0.7)
    expect(rig.pose.body.sy).toBeCloseTo(1, 1)
    expect(rig.pose.fur.length).toBe(0)
  })

  it('turns around when the old shape returns halfway', () => {
    const before = input('idle')
    const rig = new Rig(before)
    run(rig, 0.08, input('idle', { figure: createFigure('ghost') }))
    const flat = rig.pose.body.sy
    run(rig, 0.8, before, ({ figure }) => {
      expect(figure).toBe(createFigure())
    })

    expect(flat).toBeLessThan(0.9)
    expect(rig.pose.body.sy).toBeGreaterThan(0.95)
  })

  it('comes up from the floor and grows its antenna', () => {
    const rig = new Rig(input('idle'))
    rig.arise()
    expect(rig.pose.body.sy).toBeLessThan(0.7)
    expect(rig.pose.wires[STALK]!.length).toBeLessThan(0.01)
    run(rig, 1.5, input('idle'))
    expect(rig.pose.body.sy).toBeCloseTo(1, 1)
    expect(rig.pose.wires[STALK]!.length).toBeGreaterThan(0.3)

    // A still pose has nothing to come up from.
    const still = new Rig(input('idle', { reduced: true }))
    still.arise()
    expect(still.pose.body.sy).toBeCloseTo(1, 1)
  })

  it('takes on the work of a hand at once, with a wobble', () => {
    const rig = new Rig(input('idle'))
    run(rig, 1, input('idle'))
    const figure = createFigure('triangle')
    rig.reshape(figure)
    expect(rig.pose.figure).toBe(figure)
    expect(rig.pose.body.sy).toBeGreaterThan(0.9)
    const heights: number[] = []
    run(rig, 0.6, input('idle', { figure }), ({ body }) => heights.push(body.sy))
    expect(Math.min(...heights)).toBeLessThan(0.98)
    expect(heights.at(-1)).toBeCloseTo(1, 1)
  })

  it('holds still for a hand that works on it', () => {
    const rig = new Rig(input('working'))
    const work = input('working', { still: true, press: { x: 0.4, y: 0 }, look: { x: 1, y: 0 } })
    run(rig, 1, work)
    run(rig, 2, work, ({ body }) => {
      expect(Math.abs(body.roll) + Math.abs(body.lean) + Math.abs(body.turnX)).toBeLessThan(0.01)
      expect(Math.abs(body.sx - 1)).toBeLessThan(0.03)
    })
  })

  it('never jumps when states and looks change at any moment', () => {
    const rig = new Rig(input('idle'))
    let last = landmarks(rig.pose)
    let figure = createFigure()
    let seed = 11

    for (let i = 0; i < 160; i++) {
      seed = (seed * 16807) % 2147483647
      const state = STATE_IDS[seed % STATE_IDS.length]!

      if (seed % 5 > 1) {
        figure = createFigure(
          SHAPE_IDS[seed % SHAPE_IDS.length],
          MATERIAL_IDS[(seed >> 5) % MATERIAL_IDS.length],
          ART_STYLE_IDS[(seed >> 9) % ART_STYLE_IDS.length],
        )
      }

      function check(pose: Pose) {
        const next = landmarks(pose)

        for (const [part, value] of next.entries()) {
          const limit = part < 6 ? 0.22 : 0.1
          expect(Number.isFinite(value)).toBe(true)
          expect(Math.abs(value - last[part]!), `${state} moved landmark ${part}`).toBeLessThan(limit)
        }

        expect(spread(pose)).toBeLessThan(FULL.size / 2 + 0.02)
        last = next
      }

      // Single steps tell a jump from a fast movement.
      run(rig, 0.03 + (seed % 40) / 60, input(state, { figure }), check, STEP)
    }
  })

  it('never jumps when states change at any moment', () => {
    const rig = new Rig(input('idle'))
    let last = landmarks(rig.pose)
    let seed = 7

    for (let i = 0; i < 90; i++) {
      seed = (seed * 16807) % 2147483647
      const state = STATE_IDS[seed % STATE_IDS.length]!
      const progress = seed % 3 === 0 ? (seed % 97) / 97 : null

      run(rig, 0.05 + (seed % 50) / 60, input(state, { progress }), (pose) => {
        const next = landmarks(pose)

        for (const [part, value] of next.entries()) {
          expect(Number.isFinite(value)).toBe(true)
          expect(Math.abs(value - last[part]!), `${state} moved landmark ${part}`).toBeLessThan(0.32)
        }

        last = next
      })
    }
  })

  it('closes the ring as progress grows', () => {
    const rig = new Rig(input('working', { progress: 0.25 }))
    run(rig, 2, input('working', { progress: 0.25 }))
    const main = rig.pose.wires[1]!
    const quarter = [main.points[92]! - main.points[0]!, main.points[93]! - main.points[1]!]

    // A quarter of a clockwise turn from the top ends on the right, one radius lower.
    expect(quarter[0]).toBeCloseTo(quarter[1]!, 1)
    expect(quarter[0]).toBeGreaterThan(0.12)

    run(rig, 2, input('working', { progress: 1 }))
    expect(Math.hypot(main.points[92]! - main.points[0]!, main.points[93]! - main.points[1]!)).toBeLessThan(
      0.05,
    )
  })

  it('reacts to loudness while listening', () => {
    const quiet = new Rig(input('listening', { level: 0 }))
    const loud = new Rig(input('listening', { level: 0 }))
    run(quiet, 1, input('listening', { level: 0 }))
    run(loud, 1, input('listening', { level: 1 }))

    expect(loud.pose.wires[4]!.radius).toBeGreaterThan(quiet.pose.wires[4]!.radius * 1.2)

    // The sound waves move apart.
    const gap = ({ wires }: Pose) => wires[3]!.points[48]! - wires[2]!.points[48]!
    expect(gap(quiet.pose)).toBeGreaterThan(0.4)
    expect(gap(loud.pose)).toBeGreaterThan(gap(quiet.pose) + 0.15)
    expect(loud.pose.fur.ripple).toBeGreaterThan(quiet.pose.fur.ripple + 0.3)
  })

  it('looks toward the pointer', () => {
    const rig = new Rig(input('idle'))
    run(rig, 1, input('idle', { look: { x: 1, y: 0 } }))
    const right = rig.pose.eyes[0].x
    run(rig, 1, input('idle', { look: { x: -1, y: 0 } }))

    expect(rig.pose.eyes[0].x).toBeLessThan(right - 0.5)
  })

  it('squashes under a press and recovers', () => {
    const rig = new Rig(input('idle'))
    run(rig, 0.6, input('idle', { press: { x: 0, y: 0 } }))
    const pressed = rig.pose.body.sy
    const eye = rig.pose.eyes[0].height
    run(rig, 2, input('idle'))

    expect(pressed).toBeLessThan(0.86)
    expect(eye).toBeLessThan(0.16)
    expect(rig.pose.body.sy).toBeGreaterThan(0.95)
  })

  it('trails behind while its window moves, then settles', () => {
    const rig = new Rig(input('idle'))
    const still = new Rig(input('idle'))

    for (let i = 0; i < 20; i++) {
      rig.carry(0.08, 0)
      run(rig, FRAME, input('idle'))
      run(still, FRAME, input('idle'))
    }

    // The tip of the antenna and the coat hang back while the window moves right.
    expect(rig.pose.wires[1]!.points[92]).toBeLessThan(still.pose.wires[1]!.points[92]! - 0.05)
    expect(rig.pose.fur.swayX).toBeLessThan(-0.2)

    run(rig, 3, input('idle'))
    run(still, 3, input('idle'))
    expect(rig.pose.wires[1]!.points[92]).toBeCloseTo(still.pose.wires[1]!.points[92]!, 1)
  })

  it('smiles after some petting, but not while it needs an answer', () => {
    for (const [state, bends] of [
      ['idle', true],
      ['asking', false],
    ] as const) {
      const rig = new Rig(input(state))

      for (let i = 0; i < 12; i++) {
        rig.brush({ x: -0.4, y: 0 }, { x: 0.4, y: 0 })
        run(rig, 0.05, input(state))
      }

      expect(rig.pose.eyes[0].bend > 0.05).toBe(bends)
    }
  })

  it('never smiles into a new state, but greets right after entering one', () => {
    const rig = new Rig(input('idle'))
    rig.play('hello')
    run(rig, 0.4, input('idle'))
    expect(rig.pose.eyes[0].bend).toBeGreaterThan(0.05)
    run(rig, 0.4, input('failed'))
    expect(rig.pose.eyes[0].bend).toBeLessThan(0.03)

    const change = input('failed')
    const other = new Rig(change)
    change.state = 'idle'
    other.play('hello')
    let height = 0
    run(other, 0.5, change, ({ body }) => {
      height = Math.min(height, body.y)
    })
    expect(height).toBeLessThan(-0.08)
    expect(other.pose.eyes[0].bend).toBeGreaterThan(0.05)
  })

  it('holds a still pose with reduced motion', () => {
    const rig = new Rig(input('thinking', { reduced: true }))
    const before = landmarks(rig.pose)
    run(rig, 2, input('thinking', { reduced: true }))
    expect(landmarks(rig.pose)).toEqual(before)

    const figure = createFigure('capsule', 'jelly')
    rig.advance(0, input('success', { reduced: true, figure }))
    expect(rig.pose.eyes[0].bend).toBeGreaterThan(0.09)
    expect(rig.pose.body.y).toBe(-0)
    expect(rig.pose.figure).toBe(figure)
    expect(landmarks(rig.pose)).toEqual(
      landmarks(new Rig(input('success', { reduced: true, figure })).pose),
    )
  })
})
