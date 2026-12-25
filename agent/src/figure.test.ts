import { describe, expect, it } from 'vitest'
import { TAU } from '@meowsora/bloub-core/internal'
import { createSkin, growFur } from './body.js'
import { createFigure, resolveFigure } from './figure.js'
import { MATERIAL_IDS } from './materials.js'
import { SHAPE_IDS } from './shapes.js'
import { touchArea, touches } from './touch.js'
import type { Figure } from './figure.js'

/** Fibers on the side toward the viewer, counted in sectors of equal area. */
function countSectors(figure: Figure, sectors: number) {
  const { radii, y } = figure
  const { data, count } = growFur(figure, figure.pile!, 6000)
  const area = radii.reduce((sum, radius) => sum + radius * radius, 0)
  const ends: number[] = []
  let covered = 0

  for (const [i, radius] of radii.entries()) {
    covered += radius * radius

    if (covered >= (area * (ends.length + 1)) / sectors - 1e-9) {
      ends.push((i + 1) / radii.length)
    }
  }

  const counts = Array.from({ length: sectors }, () => 0)

  for (let i = 0; i < count; i++) {
    const [x, down, z] = data.subarray(i * 16, i * 16 + 3)

    if (z! > 0) {
      const share = (Math.atan2(down! - y, x!) / TAU + 1) % 1
      counts[
        Math.min(
          sectors - 1,
          ends.findIndex((end) => share <= end),
        )
      ]!++
    }
  }

  return counts
}

describe('createFigure', () => {
  it('gives the same object for the same pair', () => {
    expect(createFigure('ghost', 'clay')).toBe(createFigure('ghost', 'clay'))
    expect(createFigure('ghost', 'clay')).not.toBe(createFigure('ghost', 'jelly'))
    expect(createFigure()).toBe(createFigure('round', 'fur'))
  })

  it('replaces unknown names with the default', () => {
    for (const value of [undefined, null, '', 'pyramid', 'toString', 7]) {
      expect(resolveFigure(value, value)).toBe(createFigure())
    }

    expect(resolveFigure('cloud', 'wool')).toBe(createFigure('cloud', 'fur'))
    expect(resolveFigure('star', 'jelly')).toBe(createFigure('round', 'jelly'))
  })

  it.each(SHAPE_IDS)('stands %s upright on the floor', (shape) => {
    const { contour, radii, top, y } = createFigure(shape)
    const xs = contour.map((point) => point.x)
    const ys = contour.map((point) => point.y + y)

    expect(Math.max(...ys)).toBeCloseTo(0.87, 2)
    expect(Math.abs(Math.max(...xs) + Math.min(...xs))).toBeLessThan(0.03)
    expect(top).toBeCloseTo(-radii[(radii.length * 3) / 4]! + y)

    // Symbols need the room above the head.
    expect(top).toBeGreaterThan(-0.94)
  })

  it('keeps every triangle of a mesh inside its buffer', () => {
    for (const shape of SHAPE_IDS) {
      for (const material of MATERIAL_IDS) {
        const { data, indices } = createSkin(createFigure(shape, material))

        expect(data.every(Number.isFinite)).toBe(true)
        expect(Math.max(...indices)).toBe(data.length / 7 - 1)
      }
    }
  })
})

describe('growFur', () => {
  it.each(SHAPE_IDS.filter((shape) => shape !== 'round'))('covers %s evenly', (shape) => {
    const counts = countSectors(createFigure(shape), 24)
    const mean = counts.reduce((sum, count) => sum + count, 0) / counts.length

    for (const count of counts) {
      expect(Math.abs(count / mean - 1)).toBeLessThan(0.2)
    }
  })

  it('draws farther fibers first and repeats the same coat', () => {
    for (const material of MATERIAL_IDS) {
      const figure = createFigure('cloud', material)

      if (figure.pile) {
        const { data } = growFur(figure, figure.pile, 900)
        expect(data).toEqual(growFur(figure, figure.pile, 900).data)
        expect(data.every(Number.isFinite)).toBe(true)
        expect(data[2]).toBeLessThan(0)
        expect(data.at(-14)).toBeGreaterThan(0)
      }
    }
  })
})

describe('touches', () => {
  it.each(SHAPE_IDS)('covers the body and the antenna of %s', (shape) => {
    for (const material of MATERIAL_IDS) {
      const figure = createFigure(shape, material)
      const { top, face } = figure

      expect(touches(figure, 0, face.y)).toBe(true)
      expect(touches(figure, 0.2, face.y)).toBe(true)
      expect(touches(figure, 0.1, top - 0.6)).toBe(true)
      expect(touches(figure, 0.1, top - 0.9)).toBe(false)
      expect(touches(figure, 0.6, top - 0.4)).toBe(false)
      expect(touches(figure, 1.35, face.y)).toBe(false)
    }
  })

  it('leaves the empty corners of a narrow shape to the window behind', () => {
    const round = createFigure('round', 'clay')
    const triangle = createFigure('triangle', 'clay')

    for (const x of [-0.72, 0.72]) {
      expect(touches(round, x, -0.5)).toBe(true)
      expect(touches(triangle, x, -0.5)).toBe(false)
      expect(touches(triangle, x, 0.6)).toBe(true)
    }

    // The room beside the tip is free too, although the antenna above it reaches as far.
    expect(touches(triangle, 0.46, -0.85)).toBe(false)
    expect(touches(triangle, 0.38, -1.2)).toBe(true)
  })

  it('describes the area as shares of the drawing', () => {
    const { outline } = touchArea(createFigure('capsule'))
    const xs = outline.filter((_, i) => i % 2 === 0)
    const ys = outline.filter((_, i) => i % 2 === 1)

    expect(xs).toHaveLength(72)
    expect(Math.min(...outline)).toBeGreaterThan(0)
    expect(Math.max(...outline)).toBeLessThan(1)

    // The first point is on the right, and the next ones follow below it.
    expect(xs[0]).toBe(Math.max(...xs))
    expect(ys[6]).toBeGreaterThan(ys[0]!)
  })
})
