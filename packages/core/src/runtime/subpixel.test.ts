import { describe, expect, it } from 'vitest'
import type { RenderedEye } from '../engine/engine.js'
import { stabilizeEyes } from './subpixel.js'

function eyeConfig(e: number, f: number, b = -0.17): RenderedEye {
  return {
    side: 0,
    coefficients: [0.98, b, 0.19, 0.92, e, f],
    d: 'M0,0',
    matrix: `matrix(0.98,${b},0.19,0.92,${e},${f})`,
    alpha: 1,
    w: 20,
    h: 30,
    open: 1,
    rest: 1,
  }
}

describe('stabilizeEyes', () => {
  it('hold the previous eyes until drift exceeds tolerance', () => {
    let published = [eyeConfig(3.68, -35.23)]
    const firstSet = published
    const outputs: number[] = []

    for (let i = 1; i <= 40; i++) {
      const nextSet = [eyeConfig(3.68 - i * 0.01, -35.23)]
      published = stabilizeEyes(published, nextSet, 0.15)

      if (published === nextSet) {
        outputs.push(i)
      }
    }

    expect(outputs).toEqual([16, 32])
    expect(published).not.toBe(firstSet)
  })

  it('publish changes to geometry, linear transforms and eye count', () => {
    const before = [eyeConfig(1, 1)]
    expect(stabilizeEyes(before, [{ ...eyeConfig(1, 1), side: 1 }], 1)).not.toBe(before)
    expect(stabilizeEyes(before, [{ ...eyeConfig(1, 1), alpha: 0.9 }], 1)).not.toBe(before)
    expect(stabilizeEyes(before, [eyeConfig(1, 1, -0.1)], 1)).not.toBe(before)
    expect(stabilizeEyes(before, [eyeConfig(1, 1), eyeConfig(2, 2)], 1)).not.toBe(before)
    expect(stabilizeEyes(before, [eyeConfig(1.001, 1)], 0)).not.toBe(before)
    expect(stabilizeEyes(before, [eyeConfig(1.001, 1)], 1)).toBe(before)
  })
})
