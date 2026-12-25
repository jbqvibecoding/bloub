import { expect, it } from 'vitest'
import { COATS, createPalette } from './coats.js'
import { createFigure } from './figure.js'
import { FULL, UNIT, drawFlat, flatSvg, framePeek } from './flat.js'
import { MATERIAL_IDS } from './materials.js'
import { Rig } from './rig.js'
import { SHAPE_IDS } from './shapes.js'
import { STATE_IDS } from './states.js'
import type { Figure } from './figure.js'
import type { AgentState } from './states.js'

const palette = createPalette(COATS.blue)

function still(state: AgentState, peek = 0, figure: Figure = createFigure()) {
  return new Rig({
    figure,
    state,
    progress: null,
    level: null,
    look: null,
    press: null,
    reduced: true,
    optics: {
      eyes: 1.3,
      wires: 1.2,
      peek,
    },
  }).pose
}

it.each(STATE_IDS)('draws a complete SVG for %s', (state) => {
  const svg = flatSvg(drawFlat(still(state), palette, { detail: true }), FULL, 64)

  expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="64" height="64"/)
  expect(svg).toMatch(/<\/svg>$/)
  expect(svg).not.toMatch(/NaN|undefined|Infinity/)
})

it('draws every shape in every material', () => {
  const drawings = SHAPE_IDS.flatMap((shape) =>
    MATERIAL_IDS.map((material) => {
      const pose = still('idle', 0, createFigure(shape, material))

      return flatSvg(drawFlat(pose, palette, { detail: true }), FULL, 64)
    }),
  )

  for (const svg of drawings) {
    expect(svg).not.toMatch(/NaN|undefined|Infinity/)
  }

  // Long fur and plush differ in length alone. Velvet and clay both have a smooth edge.
  expect(new Set(drawings).size).toBe(SHAPE_IDS.length * (MATERIAL_IDS.length - 1))
})

it('shows only the outline of a material at small sizes', () => {
  const drawings = MATERIAL_IDS.filter((material) => material !== 'jelly').map((material) =>
    flatSvg(drawFlat(still('idle', 0, createFigure('ghost', material)), palette), FULL, 20),
  )

  expect(new Set(drawings).size).toBe(1)
})

it.each(SHAPE_IDS)('gives every state of %s its own silhouette', (shape) => {
  const figure = createFigure(shape)
  const drawings = STATE_IDS.map((state) =>
    flatSvg(drawFlat(still(state, 1, figure), palette, { mono: '#000' }), framePeek(figure), 18),
  )

  expect(new Set(drawings).size).toBe(STATE_IDS.length)
})

it('fits the head and the eyes of every shape into a menu bar', () => {
  // The menu bar icons of the default body were made for this frame.
  expect(framePeek(createFigure())).toEqual({ x: -1.06, y: -2.03, size: 2.12 })

  for (const shape of SHAPE_IDS) {
    const figure = createFigure(shape)
    const { x, y, size } = framePeek(figure)
    expect(size, shape).toBeLessThan(2.6)

    for (const state of STATE_IDS) {
      const pose = still(state, 1, figure)

      for (const eye of pose.eyes) {
        expect(eye.y + eye.height / 2, `${shape} ${state}`).toBeLessThan(y + size - 0.1)
      }
    }

    for (const point of figure.contour) {
      if (point.y + figure.y < y + size) {
        expect(Math.abs(point.x), shape).toBeLessThan(-x - 0.05)
      }
    }
  }
})

it('puts reflections on jelly alone', () => {
  const count = (material: (typeof MATERIAL_IDS)[number], detail: boolean) =>
    drawFlat(still('idle', 0, createFigure('circle', material)), palette, { detail }).filter(
      ({ color }) => color === '#ffffff',
    ).length

  expect(count('jelly', true)).toBe(2)
  expect(count('jelly', false)).toBe(0)
  expect(count('clay', true)).toBe(0)
  expect(UNIT).toBe(100)
})

it('cuts the eyes out of a one-color drawing', () => {
  const shapes = drawFlat(still('idle'), palette, { mono: '#000000' })

  expect(new Set(shapes.map(({ color }) => color))).toEqual(new Set(['#000000']))
  expect(shapes.at(-1)).toMatchObject({ hollow: true })

  // One outline and two eyes.
  expect(shapes.at(-1)!.d.match(/M/g)).toHaveLength(3)
})
