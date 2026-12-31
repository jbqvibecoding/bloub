import { describe, expect, it } from 'vitest'
import {
  addLetter,
  addLimb,
  addLine,
  addPrint,
  addSticker,
  center,
  changeStep,
  createBlank,
  dragLimb,
  dragPrint,
  findMiddle,
  findSticker,
  isOff,
  outlineSticker,
  removeLetter,
  removeStep,
  scaleSticker,
  settle,
  startLimb,
  startPrint,
  turnSticker,
} from './edit.js'
import { raise } from './raise.js'
import { sculpt } from './sculpt.js'
import { STICKER_IDS } from './stickers.js'
import { line, ring } from '../../../tests/helpers/drawing.js'
import type { Print, Word } from './edit.js'
import type { Ink } from './raise.js'
import type { Doodle, StickerStep } from './recipe.js'
import type { AgentSticker } from './stickers.js'
import type { Place } from './strokes.js'

/** Drawings in the space where stickers and prints count: the body stands on 0, 0. */
function draw(...lines: Ink[]): Doodle {
  return center(raise(lines, 7)).doodle
}

const BALL: Ink = { points: ring(0, 0.6, 0.5), crayon: 'main', width: 1 }
const ball = draw(BALL)
const clay = sculpt(ball)

function stickerAt({ steps }: Doodle, at: number): StickerStep {
  const step = steps.at(at)

  if (step?.kind !== 'sticker') {
    throw new Error('no sticker')
  }

  return step
}

/** Set some letters one after another. */
function spell(doodle: Doodle, text: string): { doodle: Doodle; word: Word | null } {
  let state: { doodle: Doodle; word: Word | null } = { doodle, word: null }

  for (const letter of text) {
    state = addLetter(state.doodle, clay, letter as AgentSticker, state.word)
  }

  return state
}

describe('addLine', () => {
  it('keeps the place on the paper and joins lines that end near the clay', () => {
    const { doodle, at } = center(raise([{ ...BALL, points: ring(0.4, 0.2, 0.5) }], 7))
    expect(at[0]).toBeCloseTo(0.4, 1)
    expect(at[1]).toBeCloseTo(-0.3, 1)
    expect(sculpt(doodle).core[1]).toBeCloseTo(0, 1)

    // The arm ends a little beside the ball.
    const arm = addLine(ball, clay, { points: line([1, 0.9], [0.6, 0.6]), crayon: 'sky', width: 1 })
    const step = arm.steps.at(-1)!
    expect(step.kind).toBe('stroke')
    const end = (step.kind === 'stroke' ? step.points : []).at(-1)!
    expect(Math.hypot(end[0], end[1] - 0.5)).toBeLessThan(0.53)
  })

  it('draws on clay in a color that shows', () => {
    const smile = line([-0.2, 0.4], [0, 0.3], [0.2, 0.4])
    const same = addLine(ball, clay, { points: smile, crayon: 'main', width: 1 }).steps.at(-1)
    const other = addLine(ball, clay, { points: smile, crayon: 'pink', width: 2 }).steps.at(-1)
    expect(same).toMatchObject({ kind: 'stroke', crayon: 'liquorice' })
    expect(other).toMatchObject({ kind: 'stroke', crayon: 'pink', width: 2 })
  })
})

describe('addPrint', () => {
  it('leaves a groove, and replaces an old print in the same place', () => {
    expect(startPrint(clay, [0.9, 0.5])).toBeNull()
    const first = startPrint(clay, [0, 0.4])!
    expect(first.path[0]!.at[2]).toBeGreaterThan(0.2)

    // Small movements are not worth another point, and past the edge it is no print any more.
    expect(dragPrint(clay, first, [0.005, 0.4])).toBe(first)
    const groove = dragPrint(clay, first, [0.2, 0.4])!
    expect(groove.path).toHaveLength(2)
    expect(dragPrint(clay, groove, [0.8, 0.4])).toBeNull()

    const once = addPrint(ball, clay, groove)
    const twice = addPrint(once, clay, startPrint(clay, [0.02, 0.42])!)
    const beside = addPrint(once, clay, startPrint(clay, [-0.3, 0.6])!)
    expect(once.steps.map(({ kind }) => kind)).toEqual(['stroke', 'mark'])
    expect(twice.steps).toHaveLength(2)
    expect(beside.steps).toHaveLength(3)
    const [mark] = sculpt(once).marks
    expect(mark!.path).toBe(groove.path)
    expect(mark!.depth).toBeGreaterThan(0)
    expect(mark!.depth).toBeLessThan(mark!.radius / 5)
  })
})

describe('addLimb', () => {
  function pull(doodle: Doodle, from: Place, ...stops: Place[]) {
    const body = sculpt(doodle)
    let path = startLimb(startPrint(body, from) as Print)

    for (const place of line(from, ...stops)) {
      path = dragLimb(body, path, place)
    }

    return addLimb(doodle, body, path)
  }

  it('pulls clay out of the body, but not without end', () => {
    const arm = pull(ball, [0.4, 0.5], [1, 0.8])
    const { limbs, bounds } = sculpt(arm)
    expect(arm.steps.at(-1)!.kind).toBe('limb')
    expect(limbs).toHaveLength(1)
    expect(bounds[2]).toBeGreaterThan(0.9)

    const long = pull(ball, [0.4, 0.5], [3.5, 0.5])
    expect(sculpt(long).bounds[2]).toBeLessThan(2.6)
  })

  it('lets a second leg end where the first one does', () => {
    const one = pull(ball, [-0.25, 0.15], [-0.25, -0.4])
    const two = pull(one, [0.25, 0.15], [0.25, -0.3])
    const [left, right] = sculpt(two).limbs.map(({ path }) => path.at(-1)![1])
    expect(right).toBeCloseTo(left!, 1)
  })
})

describe('addSticker', () => {
  it('puts every piece where it belongs, in a color that shows', () => {
    for (const sticker of STICKER_IDS) {
      const { at, size, crayon } = stickerAt(addSticker(ball, clay, sticker), -1)
      expect(isOff(clay, { kind: 'sticker', sticker, at, size, turn: 0 }, at), sticker).toBe(false)
      expect(crayon, sticker).toBeUndefined()
    }

    const red = draw({ ...BALL, crayon: 'tomato' })
    expect(stickerAt(addSticker(red, sculpt(red), 'heart'), -1).crayon).toBe('pink')
    expect(stickerAt(addSticker(red, sculpt(red), 'heart', undefined, 'sky'), -1).crayon).toBe('sky')
  })

  it('snaps to the usual place when it lands close by, and stays on the clay otherwise', () => {
    const usual = stickerAt(addSticker(ball, clay, 'nose'), -1)
    const [x, y] = usual.at
    expect(stickerAt(addSticker(ball, clay, 'nose', [x + 0.05, y]), -1).at).toEqual(usual.at)

    // A star goes anywhere, and a tie does not float beside the body.
    const star = stickerAt(addSticker(ball, clay, 'star', [0.2, 0.3]), -1)
    expect(star.at[0]).toBeCloseTo(0.2, 2)
    const [u, v] = settle(clay, 'bow', [1.4, 0.5], 0.3)
    expect(Math.hypot(u, v - 0.5)).toBeLessThan(0.55)
    expect(isOff(clay, usual, [0.1, 0.4])).toBe(false)
    expect(isOff(clay, usual, [1.2, 0.4])).toBe(true)
  })

  it('makes a body for a piece on empty paper', () => {
    const star = createBlank('star', [0.3, 0.1])
    const lump = createBlank('tophat', [0.3, 0.1])
    expect(star.isWhole).toBe(true)
    expect(lump.isWhole).toBe(false)

    for (const { points } of [star, lump]) {
      expect(sculpt(draw({ ...BALL, points })).bounds[3]).toBeGreaterThan(0.6)
    }
  })
})

describe('letters', () => {
  it('make room for each other and never share a color with their neighbor', () => {
    const { doodle, word } = spell(ball, 'HEY')
    const [h, e, y] = [1, 2, 3].map((at) => stickerAt(doodle, at))
    expect(word!.steps).toEqual([1, 2, 3])
    expect(h!.at[0]).toBeLessThan(e!.at[0])
    expect(e!.at[0]).toBeLessThan(y!.at[0])
    expect(Math.abs(h!.at[0] + y!.at[0])).toBeLessThan(0.1)
    expect(new Set([h!.at[1], e!.at[1], y!.at[1]]).size).toBe(1)

    const double = spell(ball, 'OO').doodle
    expect(stickerAt(double, 1).crayon).not.toBe(stickerAt(double, 2).crayon)
  })

  it('move together again when the last one goes', () => {
    const two = spell(ball, 'HI')
    const three = spell(ball, 'HIT')
    const back = removeLetter(three.doodle, clay, three.word)!
    expect(back).toEqual(two)
    const { doodle } = spell(ball, 'A')
    expect(removeLetter(doodle, clay, null)).toEqual({ doodle: ball, word: null })
    expect(removeLetter(ball, clay, null)).toBeNull()
  })
})

describe('findSticker', () => {
  it('counts steps, even with others in between', () => {
    let doodle = addSticker(ball, clay, 'tophat')
    doodle = addPrint(doodle, clay, startPrint(clay, [0.2, 0.2])!)
    doodle = addSticker(doodle, clay, 'star', [-0.2, 0.25])
    doodle = addSticker(doodle, clay, 'eyes')
    const all = sculpt(doodle)
    const star = findMiddle(stickerAt(doodle, 3))
    const eye = all.eyes[0]!
    expect(findSticker(doodle, all, findMiddle(stickerAt(doodle, 1)))).toBe(1)
    expect(findSticker(doodle, all, star)).toBe(3)
    expect(findSticker(doodle, all, [eye.x, eye.y])).toBe(4)
    expect(findSticker(doodle, all, [0, 0.1])).toBe(-1)

    const [left, bottom, right, top] = outlineSticker(doodle, all, 3)!
    expect(left < star[0] && star[0] < right && bottom < star[1] && star[1] < top).toBe(true)
    expect(outlineSticker(doodle, all, 4)![0]).toBeLessThan(eye.x)
    expect(outlineSticker(doodle, all, 2)).toBeNull()
  })
})

describe('changeStep', () => {
  it('changes one sticker and gives it back its own colors', () => {
    const doodle = addSticker(ball, clay, 'star', [0.1, 0.3], 'sky')
    const plain = changeStep(doodle, 1, { crayon: undefined })
    expect('crayon' in stickerAt(plain, 1)).toBe(false)
    expect(changeStep(doodle, 0, { size: 1 })).toEqual(doodle)

    const { size, turn } = stickerAt(doodle, 1)
    expect(stickerAt(scaleSticker(doodle, 1, 1.2), 1).size).toBeCloseTo(size * 1.2)
    expect(stickerAt(scaleSticker(doodle, 1, 1e-3), 1).size).toBe(0.06)
    expect(stickerAt(scaleSticker(doodle, 1, 1e3), 1).size).toBe(1.6)
    expect(stickerAt(turnSticker(turnSticker(doodle, 1, 3), 1, 3), 1).turn).toBeCloseTo(
      turn + 6 - Math.PI * 2,
    )
    expect(removeStep(doodle, 1)).toEqual(ball)
  })
})
