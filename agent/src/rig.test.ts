import { describe, expect, it } from 'vitest'
import { FULL } from './flat.js'
import { Rig } from './rig.js'
import { STATE_IDS } from './states.js'
import type { Pose } from './pose.js'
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

function run(rig: Rig, seconds: number, options: RigInput, visit?: (pose: Pose) => void) {
  for (let i = 0; i < Math.round(seconds / FRAME); i++) {
    const pose = rig.advance(FRAME, options)
    visit?.(pose)
  }
}

/** Ends of the antenna, the pom-pom and both eyes: the parts whose jumps would be visible. */
function landmarks({ wires, eyes, body }: Pose) {
  const main = wires[1]!
  const pom = wires[4]!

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

function extent({ wires }: Pose) {
  const box = { left: 0, right: 0, top: 0, bottom: 0 }

  for (const { points, radius, alpha } of wires) {
    if (alpha < 0.05 || radius < 0.004) {
      continue
    }

    for (let i = 0; i < points.length; i += 4) {
      // Fibers reach past the radius of the wire.
      const reach = radius * 1.25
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

    rig.advance(0, input('success', { reduced: true }))
    expect(rig.pose.eyes[0].bend).toBeCloseTo(0.1)
    expect(rig.pose.body.y).toBe(-0)
  })
})
