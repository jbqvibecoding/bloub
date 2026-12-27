import { describe, expect, it } from 'vitest'
import { countCells, measureEyes } from './cells.js'
import { createFigure } from './figure.js'
import { Rig } from './rig.js'

/** Two eyes of these sizes with their middles 12 cells apart. */
function pair(left: readonly [number, number], right: readonly [number, number], apart = 12) {
  return [left, right].map(([width, height], i) => ({
    x: i * apart,
    width,
    height,
  }))
}

describe('countCells', () => {
  it('gives eyes of nearly the same size the same number of cells', () => {
    // On their own they would become 4 by 6 and 3 by 7 cells.
    expect(countCells(pair([3.6, 6.4], [3.3, 6.6]))).toEqual([
      [3, 7],
      [3, 7],
    ])
  })

  it('keeps a clear difference', () => {
    expect(countCells(pair([3, 5], [4, 8]))).toEqual([
      [3, 5],
      [4, 8],
    ])
  })

  it('leaves a free cell between the eyes', () => {
    for (let apart = 2; apart < 8; apart += 0.3) {
      for (const [width] of countCells(pair([6, 2], [6, 2], apart), 0.65)) {
        expect(width).toBeLessThanOrEqual(Math.max(Math.floor(apart) - 1, 1))
      }
    }
  })

  it('never lets an eye disappear', () => {
    expect(
      countCells([
        {
          x: 0,
          width: 0.2,
          height: 0,
        },
      ]),
    ).toEqual([[1, 1]])
  })
})

it('measures the eyes of a body at rest', () => {
  const { pose } = new Rig({
    state: 'idle',
    progress: null,
    level: null,
    look: null,
    press: null,
    reduced: true,
    optics: {
      eyes: 1,
      wires: 1,
    },
    figure: createFigure('round', 'fur', 'farm'),
  })
  const [left, right] = measureEyes(pose, 14)
  const [eye] = pose.eyes

  expect(right!.x - left!.x).toBeGreaterThan(6)
  expect(left!.width / 14 / eye.width).toBeCloseTo(pose.body.sx * Math.hypot(eye.ax, eye.ay), 1)
  expect(left!.height / 14 / eye.height).toBeCloseTo(pose.body.sy * Math.hypot(eye.bx, eye.by), 1)
})
