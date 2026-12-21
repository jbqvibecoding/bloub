import { SEQUENCE, STATE_BY_ID } from './states.js'
import type { StateId } from './states.js'

/** One timed state in a playback cycle. */
interface Block {
  /** State displayed during this block. */
  state: StateId
  /** Positive length in seconds, including the entry transition. */
  duration: number
}

/** A named, ordered sequence of timed states. */
interface Cycle {
  /** Identifier used to distinguish saved cycles. */
  id: string
  /** Display name, which may be empty. */
  name: string
  /** Playback order. Pass this array to the `cycle` prop of `BloubBot`. */
  blocks: Block[]
}

// Keep decimal block boundaries stable after wrapping or accumulating frame deltas.
const TIME_EPSILON = 1e-9

/** Create a block with the default duration for the selected state. */
function makeBlock(state: StateId): Block {
  return {
    state,
    duration: STATE_BY_ID.get(state)!.duration,
  }
}

/** Create a fresh cycle with one block per state in `SEQUENCE`. */
function defaultCycle(): Cycle {
  return {
    name: '',
    id: 'default',
    blocks: SEQUENCE.map(makeBlock),
  }
}

/** Return the combined duration of all blocks in seconds. */
function totalDuration(blocks: readonly Block[]): number {
  return blocks.reduce((sum, b) => sum + b.duration, 0)
}

/**
 * Return the start time of the block at the given zero-based index, in seconds.
 * Pass `blocks.length` to get the total duration.
 */
function offsetOf(blocks: readonly Block[], index: number): number {
  let acc = 0

  for (let i = 0; i < index && i < blocks.length; i++) {
    acc += blocks[i]!.duration
  }

  return acc
}

/**
 * Locate a time in a repeating cycle. Positive and negative times wrap around the cycle.
 *
 * @param blocks - Blocks in playback order.
 * @param t - Seconds from the start of the cycle.
 * @returns The zero-based block index and elapsed seconds within that block.
 * Both values are zero if the cycle is empty or its total duration is nonpositive.
 */
function blockAt(blocks: readonly Block[], t: number): { index: number; elapsed: number } {
  const total = totalDuration(blocks)

  if (!blocks.length || total <= 0) {
    return { index: 0, elapsed: 0 }
  }

  const wrapped = t >= 0 && t < total ? t : ((t % total) + total) % total
  let acc = 0

  for (let i = 0; i < blocks.length; i++) {
    const end = acc + blocks[i]!.duration

    if (wrapped < end - TIME_EPSILON) {
      const elapsed = wrapped - acc

      return { index: i, elapsed: elapsed < TIME_EPSILON ? 0 : elapsed }
    }

    acc = end
  }

  return { index: 0, elapsed: 0 }
}

export { TIME_EPSILON, makeBlock, defaultCycle, totalDuration, offsetOf, blockAt }
export type { Block, Cycle }
