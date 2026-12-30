import { describe, expect, it } from 'vitest'
import { createFigure, resolveFigure } from '../figure.js'
import { SKIN_STRIDE, createSkin, growFur } from '../body.js'
import { BASE, SHAPE_IDS } from '../shapes.js'
import { touches } from '../touch.js'
import { MOST_STEPS, decodeDoodle, encodeDoodle } from './recipe.js'
import { createDoodleForm } from './form.js'
import { raise } from './raise.js'
import { CELL, RELIEF_SIZE, toCell, toPlace } from './relief.js'
import { sculpt } from './sculpt.js'
import { SKETCH_IDS, drawSketch } from './sketches.js'
import { SAVED_STICKERS, STICKER_IDS } from './stickers.js'
import { isClosed } from './strokes.js'
import type { Crayon } from './crayons.js'
import type { Doodle, Step, StickerStep } from './recipe.js'
import type { Ink } from './raise.js'
import type { AgentSticker } from './stickers.js'
import type { Place } from './strokes.js'

/** A link as the page of claymation makes it, with two creatures. */
const SHARED_LINK =
  'https://example.com/draw/#2LgYADY44LYxYn4cY8oAJEXjo8nOon3HILXOnu3jnaIAHSYcXaIxXu444LYcDFGwYW3HIUXd4WyADfSgAgAgWi2iIQAE9EXSXpHpHHFmIfwdxyOxN_GMUcceOJgAJAQIJXeekW2gFVVgtT0gFTNekT0dEVVccW2dEXeek.table.Hello'

function ink(points: readonly Place[], crayon: Crayon = 'main', width = 1): Ink {
  return { points, crayon, width }
}

/** A circle, or a part of one. */
function ring(x: number, y: number, radius: number, share = 1): Place[] {
  return Array.from({ length: 49 }, (_, i) => {
    const angle = (i / 48) * share * Math.PI * 2

    return [x + Math.sin(angle) * radius, y + Math.cos(angle) * radius]
  })
}

/** A line from place to place, as a steady hand draws it. */
function line(...stops: Place[]): Place[] {
  return stops.flatMap(([x, y], i) => {
    const [u, v] = stops[i + 1] ?? [x, y]

    return Array.from({ length: 10 }, (_, k): Place => [x + ((u - x) * k) / 10, y + ((v - y) * k) / 10])
  })
}

function dot(x: number, y: number, crayon: Crayon = 'liquorice') {
  return ink(ring(x, y, 0.05), crayon)
}

function draw(...lines: Ink[]): Doodle {
  return raise(lines, 7)
}

function drawText(...lines: Ink[]): string {
  return encodeDoodle(draw(...lines))
}

function stick(doodle: Doodle, sticker: AgentSticker, at: Place, size = 0.4): Doodle {
  const step: StickerStep = { kind: 'sticker', sticker, at, size, turn: 0 }

  return { ...doodle, steps: [...doodle.steps, step] }
}

const BALL = ink(ring(0, 0.6, 0.5))

describe('decodeDoodle', () => {
  it('reads what encodeDoodle wrote', () => {
    const doodle: Doodle = {
      seed: 200,
      steps: [
        { kind: 'stroke', points: ring(0, 0.5, 0.5), crayon: 'main', width: 1 },
        { kind: 'stroke', points: line([-0.2, 0.7], [0.2, 0.7]), crayon: 'pink', width: 2.4 },
        { kind: 'limb', points: [[0.4, 0.5] as Place, [0.6, 0.5] as Place, [0.9, 0.9] as Place] },
        {
          kind: 'mark',
          mark: { radius: 0.12, depth: 0.02, path: [{ at: [0.1, 0.3, 0.3], normal: [0.2, -0.3, 0.933] }] },
        },
        { kind: 'sticker', sticker: 'tophat', at: [0, 1], size: 0.6, turn: -0.1 },
        { kind: 'sticker', sticker: 'B', at: [0, 0.3], size: 0.3, turn: 0, crayon: 'sky' },
      ],
    }
    const read = decodeDoodle(encodeDoodle(doodle))!
    expect(read.seed).toBe(200)
    expect(read.steps.map(({ kind }) => kind)).toEqual(doodle.steps.map(({ kind }) => kind))

    for (const [i, step] of read.steps.entries()) {
      const { kind } = doodle.steps[i]!

      if (step.kind === 'stroke' || step.kind === 'limb') {
        const { points } = doodle.steps[i] as Extract<Step, { points: unknown }>

        for (const [k, [x, y]] of step.points.entries()) {
          expect(Math.hypot(x - points[k]![0], y - points[k]![1]), `${kind} ${k}`).toBeLessThan(0.002)
        }
      }
    }

    expect(read.steps[1]).toMatchObject({ crayon: 'pink', width: 2.4 })
    expect(read.steps[4]).toMatchObject({ sticker: 'tophat' })
    expect(read.steps[4]).not.toHaveProperty('crayon')
    expect(read.steps[5]).toMatchObject({ sticker: 'B', crayon: 'sky' })

    // A text that was read once stays the same from then on.
    expect(encodeDoodle(read)).toBe(encodeDoodle(decodeDoodle(encodeDoodle(read))!))
  })

  it('reads the first creature of a claymation link', () => {
    const { seed, steps } = decodeDoodle(SHARED_LINK)!
    expect(seed).toBe(46)
    expect(steps.map(({ kind }) => kind)).toEqual([
      'stroke',
      'stroke',
      'limb',
      'mark',
      'sticker',
      'sticker',
    ])
    expect(steps[0]).toMatchObject({ crayon: 'tomato', width: 1 })
    expect(steps[1]).toMatchObject({ crayon: 'liquorice', width: 2 })
    expect(steps[4]).toMatchObject({ sticker: 'tophat' })
    expect(steps[5]).toMatchObject({ sticker: 'B', crayon: 'sky' })
  })

  it('returns null for anything else', () => {
    const text = drawText(BALL)

    for (const value of [undefined, null, 7, '', 'fur', '#', text.slice(0, 40), `x${text}`, `${text}!`]) {
      expect(decodeDoodle(value), String(value)).toBeNull()
    }
  })

  it('knows every sticker and stops at the largest number of steps', () => {
    const doodle = STICKER_IDS.reduce((all, id) => stick(all, id, [0, 0.5]), draw(BALL))
    const read = decodeDoodle(encodeDoodle(doodle))!
    expect(read.steps.slice(1).map((step) => step.kind === 'sticker' && step.sticker)).toEqual(STICKER_IDS)
    expect(SAVED_STICKERS.filter((id) => id !== null)).toHaveLength(STICKER_IDS.length)

    const crowded = Array.from({ length: 90 }).reduce<Doodle>((all) => stick(all, 'star', [0, 0.5]), doodle)
    expect(decodeDoodle(encodeDoodle(crowded))!.steps).toHaveLength(MOST_STEPS)
  })
})

describe('raise', () => {
  it('closes a circle that stops short', () => {
    const { steps } = draw(ink(ring(0, 0.6, 0.5, 0.9)))
    expect(steps).toHaveLength(1)
    expect(isClosed((steps[0] as Ink & Step & { points: Place[] }).points)).toBe(true)
  })

  it('joins the walls of a house into one body', () => {
    const { steps } = draw(
      ink(line([-0.5, 0], [-0.5, 0.8])),
      ink(line([-0.5, 0.8], [0.5, 0.8])),
      ink(line([0.5, 0.8], [0.5, 0])),
      ink(line([0.5, 0], [-0.5, 0])),
    )
    expect(steps).toHaveLength(1)
  })

  it('reads an outline that was colored in as one shape', () => {
    const hatching = Array.from({ length: 13 }, (_, i): Place[] => {
      const y = 0.18 + i * 0.07
      const half = Math.sqrt(Math.max(0, 0.45 ** 2 - (y - 0.6) ** 2))

      return i % 2 ? [[half, y] as Place, [-half, y] as Place] : [[-half, y] as Place, [half, y] as Place]
    }).flat()
    const { steps } = draw(ink(ring(0, 0.6, 0.5), 'liquorice'), ink(line(...hatching), 'pink'))
    expect(steps).toHaveLength(1)
    expect(steps[0]).toMatchObject({ crayon: 'pink' })
  })

  it('makes the head of a snowman the body, and keeps parts that touch nothing', () => {
    const { steps } = draw(ink(ring(0, 0.4, 0.42)), ink(ring(0, 1.02, 0.3)), ink(ring(1.4, 1, 0.2), 'leaf'))
    expect(steps).toHaveLength(3)
    const [body, ...others] = steps as (Step & { points: Place[]; crayon: Crayon })[]
    expect(Math.min(...body!.points.map(([, y]) => y))).toBeCloseTo(0.72, 1)
    expect(others.map(({ crayon }) => crayon)).toEqual(['main', 'leaf'])

    // The points of all other lines count from the middle of the lowest edge of the body.
    expect(Math.max(...others[0]!.points.map(([, y]) => y))).toBeCloseTo(0.1, 1)
  })

  it('draws a mark in another color than the clay under it', () => {
    const { steps } = draw(BALL, ink(line([-0.2, 0.5], [0.2, 0.5])))
    expect(steps[1]).toMatchObject({ crayon: 'liquorice' })
  })
})

describe('sculpt', () => {
  it('turns two dots into the eyes and a line into the mouth', () => {
    const { face, eyes, layers } = sculpt(
      draw(BALL, dot(-0.2, 0.75), dot(0.2, 0.75), ink(line([-0.15, 0.5], [0.15, 0.5]), 'tomato')),
    )
    expect(face.eyes).toHaveLength(2)
    expect(eyes.map(({ x }) => Math.round(x * 10) / 10)).toEqual([-0.2, 0.2])
    expect(face.hidden).toHaveLength(2)
    expect(layers.map(({ paint }) => paint)).toEqual(['main', 'tomato'])
  })

  it('finds a place for the face when nobody drew eyes', () => {
    const { face, eyes, top } = sculpt(draw(BALL))
    expect(face.eyes).toHaveLength(0)
    expect(eyes).toHaveLength(2)

    for (const { x, y } of eyes) {
      expect(top(x, y)).toBeGreaterThan(0.1)
    }
  })

  it('gives a head from the side one eye', () => {
    const { eyes } = sculpt(draw(ink(ring(0, 0.5, 0.5)), dot(-0.3, 0.7)))
    expect(eyes).toHaveLength(1)
  })

  it('puts every sticker on the clay', () => {
    for (const id of STICKER_IDS) {
      const clay = sculpt(stick(draw(BALL), id, [0, 0.6]))
      const pieces = clay.layers.slice(1)

      if (id === 'eyes' || id === 'eye') {
        expect(clay.face.eyes, id).toHaveLength(id === 'eye' ? 1 : 2)
      } else {
        expect(pieces.length, id).toBeGreaterThan(0)
      }

      for (const { solid } of pieces) {
        expect(solid.bounds.every(Number.isFinite), id).toBe(true)
      }
    }
  })
})

describe('createDoodleForm', () => {
  it.each(SKETCH_IDS)('gives %s a body like the other shapes', (id) => {
    const form = createDoodleForm(encodeDoodle(raise(drawSketch(id).map((points) => ink(points)))))!
    const { relief } = form.clay!
    const rows = [...relief.pieces.keys()].filter((at) => relief.pieces[at]).map((at) => at / RELIEF_SIZE)
    const low = toPlace(Math.max(...rows)) + form.y
    const high = toPlace(Math.floor(Math.min(...rows))) + form.y

    // It stands on the floor and is about as large as the others.
    expect(Math.abs(low - BASE)).toBeLessThan(0.05)
    expect(low - high).toBeLessThan(1.86)
    expect(form.top).toBeGreaterThan(high - 0.02)

    // Both eyes lie on clay.
    const { x, left, right } = form.face.drawn!
    expect(Math.abs(x)).toBeLessThan(1)

    for (const side of [left, right]) {
      expect(side.size).toBeGreaterThan(0.4)
      expect(side.size).toBeLessThanOrEqual(1)
    }
  })

  it('knows where the clay ends and where one piece meets the next', () => {
    const form = createDoodleForm(drawText(BALL, ink(ring(0, 0.6, 0.2), 'leaf')))!
    const { form: map, pieces, seams, crossings, loops, dyes, tints } = form.clay!.relief
    expect(dyes.map(({ paint }) => paint)).toEqual(['main', 'leaf'])
    expect(loops).toHaveLength(1)

    for (let at = 0; at < pieces.length; at++) {
      expect(map[at * 4]! < 0.02).toBe(pieces[at]! > 0 || map[at * 4]! < 0.02)

      if (seams[at]! < 0.4) {
        // Where two pieces meet, a neighbor belongs to the other one.
        const around = [at - 1, at + 1, at - RELIEF_SIZE, at + RELIEF_SIZE]
        expect(around.some((beside) => pieces[beside] !== pieces[at])).toBe(true)
      }
    }

    const middle = Math.round(toCell(0)) * RELIEF_SIZE + Math.round(toCell(0))
    expect(tints[middle]).toBe(1)
    expect(crossings.size).toBeGreaterThan(80)

    for (const share of crossings.values()) {
      expect(share).toBeGreaterThanOrEqual(0)
      expect(share).toBeLessThanOrEqual(1)
    }

    // The smaller ring has the size that it was drawn with.
    const width = pieces.slice(middle - 128, middle + 128).filter((piece) => piece === 2).length * CELL
    expect(width).toBeGreaterThan(0.65)
    expect(width).toBeLessThan(0.85)
  })

  it('returns null for a text without a drawing', () => {
    expect(createDoodleForm('')).toBeNull()
    expect(createDoodleForm('round')).toBeNull()
  })
})

describe('createFigure with a drawing', () => {
  const doodle = drawText(BALL, ink(line([0.4, 0.8], [0.9, 1.1])), dot(-0.2, 0.7), dot(0.2, 0.7))

  it('lets the drawing replace the shape', () => {
    const figure = createFigure('cloud', 'fur', 'original', doodle)
    expect(createFigure('cloud', 'fur', 'original', doodle)).toBe(figure)
    expect(figure.outline).toBe(doodle)
    expect(figure.clay).toBeDefined()
    expect(createFigure('cloud', 'fur', 'comic', doodle).clay).toBe(figure.clay)
    expect(createFigure('cloud', 'clay', 'original', doodle).outline).toBe(doodle)
  })

  it('keeps the shape when the text holds no drawing', () => {
    for (const value of [undefined, null, '', 'nonsense', 7]) {
      expect(resolveFigure('cloud', 'fur', 'original', value)).toBe(createFigure('cloud'))
    }

    for (const shape of SHAPE_IDS) {
      expect(createFigure(shape).clay).toBeUndefined()
    }
  })

  it('reacts to touches on the drawing', () => {
    const figure = createFigure('round', 'clay', 'original', doodle)
    expect(touches(figure, 0, figure.y)).toBe(true)
    expect(touches(figure, 0, figure.top - 0.4)).toBe(true)
    expect(touches(figure, -1.45, figure.y - 0.8)).toBe(false)
  })

  it('grows fur and skin on the clay only', () => {
    const figure = createFigure('round', 'fur', 'original', doodle)
    const { pieces } = figure.clay!.relief
    const { data, count, stride } = growFur(figure, figure.pile!, 4000)
    expect(count).toBeGreaterThan(2000)

    for (let i = 0; i < count; i++) {
      const [x, y, z] = data.subarray(i * stride, i * stride + 3)
      expect(Number.isFinite(x! + y! + z!)).toBe(true)

      if (z! > 0.1) {
        const cell = Math.round(toCell(y! - figure.y)) * RELIEF_SIZE + Math.round(toCell(x!))
        const near = [cell, cell + 1, cell - 1, cell + RELIEF_SIZE, cell - RELIEF_SIZE]
        expect(near.some((at) => pieces[at]! > 0)).toBe(true)
      }
    }

    const skin = createSkin(figure)
    expect(skin.stride ?? SKIN_STRIDE).toBeGreaterThan(SKIN_STRIDE)
  })
})
