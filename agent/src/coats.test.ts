import { describe, expect, it } from 'vitest'
import { COATS, COAT_IDS, createPalette, resolveCoat } from './coats.js'
import { createRamp, parseHex, toHex, toLch } from './ramp.js'
import { TONES } from './states.js'

describe('createRamp', () => {
  it.each(COAT_IDS)('orders the shades of %s from dark to light', (id) => {
    const { color, tips } = COATS[id]
    const { deep, base, tip } = createRamp(color, tips)

    expect(toHex(base)).toBe(color)
    expect(toLch(deep)[0]).toBeLessThan(toLch(base)[0])
    expect(toLch(tip)[0]).toBeGreaterThan(toLch(base)[0])
  })

  it.each(['#000000', '#ffffff', '#00ff00', '#ff0000', '#0000ff'])('keeps %s inside sRGB', (color) => {
    for (const shade of Object.values(createRamp(color))) {
      for (const channel of shade as number[]) {
        expect(channel).toBeGreaterThanOrEqual(0)
        expect(channel).toBeLessThanOrEqual(1)
      }
    }
  })

  it('keeps grays gray', () => {
    const [, chroma] = toLch(createRamp('#808080').tip)

    expect(chroma).toBeLessThan(0.03)
  })
})

describe('resolveCoat', () => {
  it('accepts presets, hex colors and complete coats', () => {
    const custom = { color: '#123456', eyes: '#ffffff', pom: '#ff0000' }

    expect(resolveCoat('coral')).toBe(COATS.coral)
    expect(resolveCoat('#AA3366').color).toBe('#AA3366')
    expect(resolveCoat(custom)).toBe(custom)
  })

  it('falls back to the default for anything else', () => {
    for (const value of [undefined, '', 'plaid', '#fff', 'toString', 'rgb(1, 2, 3)']) {
      expect(resolveCoat(value)).toBe(COATS.blue)
    }

    for (const value of [null, 7, {}, { color: '#123456' }, { ...COATS.coral, tips: 'red' }]) {
      expect(resolveCoat(value as never)).toBe(COATS.blue)
    }
  })

  it('gives pale fur dark eyes', () => {
    expect(toLch(parseHex(resolveCoat('#fff2cc').eyes))[0]).toBeLessThan(0.4)
    expect(toLch(parseHex(resolveCoat('#224488').eyes))[0]).toBeGreaterThan(0.9)
  })
})

it('prepares one ramp for each tone', () => {
  const palette = createPalette(COATS.blue)

  expect(palette.tones).toHaveLength(TONES.length)
  expect(palette.tones[0]).toBe(palette.coat)
  expect(Math.hypot(...palette.light)).toBeCloseTo(1)
})
