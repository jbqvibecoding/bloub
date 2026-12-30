import { afterEach, expect, it, vi } from 'vitest'
import { COATS, createPalette, pickPalette } from './coats.js'
import { raise } from './doodle/raise.js'
import { encodeDoodle } from './doodle/recipe.js'
import { inkSketch } from './doodle/sketches.js'
import { createFigure } from './figure.js'
import { FULL, UNIT, drawFlat, flatSvg, frameFull, framePeek, paintPixels } from './flat.js'
import { MATERIAL_IDS } from './materials.js'
import { POM } from './pose.js'
import { difference, parseHex, toLch } from './ramp.js'
import { Rig } from './rig.js'
import { SHAPE_IDS } from './shapes.js'
import { STATES, STATE_IDS } from './states.js'
import { ART_STYLE_IDS } from './styles.js'
import type { Figure } from './figure.js'
import type { FlatShape } from './flat.js'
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

/** Lightness from 0 to 1 halfway down a shape. */
function lightness({ color }: FlatShape) {
  const colors = typeof color === 'string' ? [color, color] : color.colors
  const [from, to] = colors.map((each) => toLch(parseHex(each))[0])

  return (from! + to!) / 2
}

afterEach(() => {
  vi.unstubAllGlobals()
})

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

it('keeps symbols in a menu bar, also above the ears of a drawing', () => {
  const drawings = (['whale', 'rabbit', 'snail'] as const).map((id) => encodeDoodle(raise(inkSketch(id))))

  for (const doodle of [undefined, ...drawings]) {
    const figure = createFigure('round', 'fur', 'original', doodle)
    const { y } = framePeek(figure)

    for (const state of STATE_IDS) {
      for (const { points, radius, alpha } of still(state, 1, figure).wires) {
        const heights = points.filter((_, i) => i % 4 === 1)

        if (alpha > 0.3) {
          expect(Math.min(...heights) - radius, state).toBeGreaterThan(y)
        }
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

it('draws every art style in its own way', () => {
  const drawings = ART_STYLE_IDS.map((artStyle) => {
    const figure = createFigure('round', 'fur', artStyle)
    const shapes = drawFlat(still('asking', 0, figure), pickPalette(figure.look, undefined))

    return flatSvg(shapes, frameFull(figure), 20)
  })

  for (const svg of drawings) {
    expect(svg).not.toMatch(/NaN|undefined|Infinity/)
  }

  expect(new Set(drawings).size).toBe(ART_STYLE_IDS.length)
})

it.each([undefined, '#7c5cff', '#1f2937', '#f4efe6'])('keeps the eyes readable on %s', (color) => {
  for (const artStyle of ART_STYLE_IDS) {
    const figure = createFigure('round', 'fur', artStyle)
    const shapes = drawFlat(still('idle', 0, figure), pickPalette(figure.look, color))
    const [body, eye] = [shapes.at(-3)!, shapes.at(-1)!]

    expect(Math.abs(lightness(body) - lightness(eye)), artStyle).toBeGreaterThan(0.2)
  }
})

it.each(['#ffffff', '#1c1c1e'])('shows every symbol on a page in %s', (page) => {
  for (const artStyle of ART_STYLE_IDS) {
    const figure = createFigure('round', 'fur', artStyle)

    for (const state of STATE_IDS) {
      const pose = still(state, 0, figure)

      // A pom-pom in its own color is an ornament, which may blend in.
      if (STATES[state].pom === 'pom') {
        pose.wires[POM]!.alpha = 0
      }

      const shapes = drawFlat(pose, pickPalette(figure.look, undefined))
      const contrasts = new Map<string, number>()

      // A part of the antenna and its borders share a path. One of their colors has to stand out.
      for (const shape of shapes.filter(({ d, width }) => width && !d.endsWith('Z'))) {
        const contrast = difference(parseHex(shape.color as string), parseHex(page))
        contrasts.set(shape.d, Math.max(contrast, contrasts.get(shape.d) ?? 0))
      }

      expect(contrasts.size).toBeGreaterThan(0)
      expect(Math.min(...contrasts.values()), `${artStyle} ${state}`).toBeGreaterThan(0.2)
    }
  }
})

it.each([
  ['sumi', undefined, 2],
  ['neon', undefined, 1],
  ['comic', undefined, 2],
  ['comic', '#1f2937', 1],
] as const)('keeps the dots of %s apart in %s', (artStyle, color, layers) => {
  const figure = createFigure('round', 'fur', artStyle)
  const shapes = drawFlat(still('thinking', 0, figure), pickPalette(figure.look, color))
  const dots = shapes.filter(({ d }) => d.endsWith('h.01'))

  // A line in the color of the dots would join them.
  expect(dots).toHaveLength(3 * layers)
})

it('shows the land under a miniature completely', () => {
  const figure = createFigure('round', 'fur', 'miniature')
  const { x, y, size } = frameFull(figure)
  const land = drawFlat(still('idle', 0, figure), pickPalette(figure.look, undefined)).slice(0, 3)
  const numbers = land.flatMap(({ d }) => d.match(/-?\d+/g)!.map(Number))

  expect(frameFull(createFigure())).toEqual(FULL)
  expect(Math.max(...numbers)).toBeLessThanOrEqual(Math.min(x + size, y + size) * UNIT)
  expect(Math.min(...numbers)).toBeGreaterThanOrEqual(x * UNIT)
})

it('makes eyes cover whole pixels when they are large', () => {
  const setTransform = vi.fn()
  const context = {
    setTransform,
    clearRect() {},
    fill() {},
    drawImage() {},
    putImageData() {},
    getImageData: () => ({
      data: [],
    }),
  }
  vi.stubGlobal('Path2D', class {})
  vi.stubGlobal('document', {
    createElement: () => ({
      getContext: () => context,
    }),
  })
  const figure = createFigure('round', 'fur', 'farm')
  const eyes = STATE_IDS.flatMap((state) => drawFlat(still(state, 0, figure), palette).slice(-2))

  for (const eye of eyes) {
    setTransform.mockClear()
    paintPixels(context as never, [eye], FULL, 200, 42)
    const [sx, , , sy, x, y] = setTransform.mock.calls[0]!
    const [left, top, right, bottom] = eye.box!

    for (const edge of [left * sx + x, right * sx + x, top * sy + y, bottom * sy + y]) {
      expect(edge).toBeCloseTo(Math.round(edge), 6)
    }

    expect((right - left) * sx).toBeGreaterThan(0.99)
    expect((bottom - top) * sy).toBeGreaterThan(0.99)
  }

  // The far eye of a turned head is a little narrower. A pixel more or less would look like a wink.
  const turned = eyes.slice(STATE_IDS.indexOf('thinking') * 2).slice(0, 2)
  const real = turned.map(({ box }) => (box![2] - box![0]) / (FULL.size * UNIT))

  for (let grid = 30; grid * Math.abs(real[0]! - real[1]!) < 0.75; grid++) {
    setTransform.mockClear()
    paintPixels(context as never, turned, FULL, 400, grid)
    const [first, , second] = setTransform.mock.calls
    const widths = [first, second].map((call, i) => Math.round(real[i]! * FULL.size * UNIT * call![0]))

    expect(widths[0], String(grid)).toBe(widths[1])
  }
})

it('leaves art styles out of a one-color drawing', () => {
  const figures = [createFigure(), createFigure('round', 'fur', 'comic')]
  const [plain, styled] = figures.map((figure) => {
    const shapes = drawFlat(still('working', 1, figure), palette, { mono: '#000000' })

    return flatSvg(shapes, framePeek(figure), 18)
  })

  expect(styled).toBe(plain)
})

it('cuts the eyes out of a one-color drawing', () => {
  const shapes = drawFlat(still('idle'), palette, { mono: '#000000' })

  expect(new Set(shapes.map(({ color }) => color))).toEqual(new Set(['#000000']))
  expect(shapes.at(-1)).toMatchObject({ hollow: true })

  // One outline and two eyes.
  expect(shapes.at(-1)!.d.match(/M/g)).toHaveLength(3)
})
