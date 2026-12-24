import { expect, it } from 'vitest'
import { COATS, createPalette } from './coats.js'
import { FULL, PEEK, drawFlat, flatSvg } from './flat.js'
import { Rig } from './rig.js'
import { STATE_IDS } from './states.js'
import type { AgentState } from './states.js'

const palette = createPalette(COATS.blue)

function still(state: AgentState, peek = 0) {
  return new Rig({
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
  const svg = flatSvg(drawFlat(still(state), palette, { tufts: true }), FULL, 64)

  expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="64" height="64"/)
  expect(svg).toMatch(/<\/svg>$/)
  expect(svg).not.toMatch(/NaN|undefined|Infinity/)
})

it('gives every state its own silhouette', () => {
  const drawings = STATE_IDS.map((state) =>
    flatSvg(drawFlat(still(state, 1), palette, { mono: '#000' }), PEEK, 18),
  )

  expect(new Set(drawings).size).toBe(STATE_IDS.length)
})

it('cuts the eyes out of a one-color drawing', () => {
  const shapes = drawFlat(still('idle'), palette, { mono: '#000000' })

  expect(new Set(shapes.map(({ color }) => color))).toEqual(new Set(['#000000']))
  expect(shapes.at(-1)).toMatchObject({ hollow: true })

  // One outline and two eyes.
  expect(shapes.at(-1)!.d.match(/M/g)).toHaveLength(3)
})
