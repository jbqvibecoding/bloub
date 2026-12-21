import { describe, expect, it } from 'vitest'
import { blockAt, defaultCycle, makeBlock, offsetOf, totalDuration } from './cycles.js'
import { SEQUENCE, STATES, STATE_BY_ID } from './states.js'

describe('default cycle', () => {
  it('creates independent blocks in the reference order with measured durations', () => {
    const first = defaultCycle()
    const second = defaultCycle()
    expect(first).toEqual(second)
    expect(first.blocks[0]).not.toBe(second.blocks[0])
    expect(first.blocks).toEqual(
      SEQUENCE.map((state) => ({ state, duration: STATE_BY_ID.get(state)!.duration })),
    )
  })

  it('uses the measured duration even for states outside the default sequence', () => {
    for (const { id, duration, morph, minDuration } of STATES) {
      expect(makeBlock(id)).toEqual({ state: id, duration })
      expect(duration).toBeGreaterThanOrEqual(minDuration ?? morph)
    }
  })
})

describe('playback', () => {
  const blocks = [
    { state: 'idle', duration: 2 },
    { state: 'wink', duration: 1 },
    { state: 'egg', duration: 3 },
  ] as const

  it('sums block durations', () => {
    expect(totalDuration(blocks)).toBe(6)
  })

  it('finds the current block and time within it', () => {
    expect(blockAt(blocks, 0)).toEqual({ index: 0, elapsed: 0 })
    expect(blockAt(blocks, 1.9)).toEqual({ index: 0, elapsed: 1.9 })

    expect(blockAt(blocks, 2)).toEqual({ index: 1, elapsed: 0 })
    expect(blockAt(blocks, 3.5)).toEqual({ index: 2, elapsed: 0.5 })
  })

  it('wraps past the last block', () => {
    expect(blockAt(blocks, 6)).toEqual({ index: 0, elapsed: 0 })
    expect(blockAt(blocks, 8)).toEqual({ index: 1, elapsed: 0 })
  })

  it('handles empty cycles', () => {
    expect(blockAt([], 3)).toEqual({ index: 0, elapsed: 0 })
    expect(totalDuration([])).toBe(0)
  })

  it('wraps backwards and skips zero-length blocks', () => {
    expect(blockAt(blocks, -1)).toEqual({ index: 2, elapsed: 2 })
    expect(blockAt([{ state: 'idle', duration: 0 }, ...blocks], 0)).toEqual({ index: 1, elapsed: 0 })
    expect(blockAt([{ state: 'idle', duration: 0 }], 2)).toEqual({ index: 0, elapsed: 0 })
  })
})

it('preserves decimal boundaries across a full cycle', () => {
  const cycle = defaultCycle().blocks

  for (let index = 0; index < cycle.length; index++) {
    for (const lap of [-1, 0, 1, 2]) {
      const t = offsetOf(cycle, index) + lap * totalDuration(cycle)
      expect(blockAt(cycle, t)).toEqual({ index, elapsed: 0 })
    }
  }
})
