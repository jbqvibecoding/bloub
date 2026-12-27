import { describe, expect, it } from 'vitest'
import { COATS, COAT_IDS, createPalette, pickPalette, resolveCoat } from './coats.js'
import { LOOKS } from './looks.js'
import { createRamp, difference, parseHex, toHex, toLch } from './ramp.js'
import { TONES } from './states.js'
import type { Look } from './looks.js'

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

describe('difference', () => {
  it('measures lightness, saturation and hue', () => {
    const [black, white, pink, green] = ['#000000', '#ffffff', '#ff2f92', '#2fbf71'].map(parseHex)

    expect(difference(black!, white!)).toBeCloseTo(1, 2)
    expect(difference(pink!, pink!)).toBe(0)

    // These two are about equally light.
    expect(difference(pink!, green!)).toBeGreaterThan(0.3)
    expect(difference(pink!, green!)).toBeCloseTo(difference(green!, pink!), 10)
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

describe('pickPalette', () => {
  it('uses the colors of an art style until the app chooses some', () => {
    const { comic } = LOOKS
    const own = pickPalette(comic, undefined)
    const chosen = pickPalette(comic, 'coral')

    expect(toHex(own.coat.base)).toBe(comic.coat.color)
    expect(own.chosen).toBe(false)
    expect(toHex(chosen.coat.base)).toBe(COATS.coral.color)
    expect(chosen.chosen).toBe(true)

    // An unknown color is no choice, but the default color by name is one.
    expect(toHex(pickPalette(comic, 'plaid').coat.base)).toBe(comic.coat.color)
    expect(toHex(pickPalette(comic, 'blue').coat.base)).toBe(COATS.blue.color)
    expect(pickPalette(null, undefined)).toEqual(createPalette(COATS.blue))
  })

  it('gives a chosen color eyes that show in the art style', () => {
    const { felt: light } = createPalette(COATS.blue)
    const { felt: dark } = createPalette(COATS.cream)

    // A style without a preference leaves the eyes to the coat.
    expect(pickPalette(LOOKS.comic, 'coral').felt).toEqual(light)
    expect(pickPalette(LOOKS.comic, 'cream').felt).toEqual(dark)

    // An old display lightens the body, and heavy ink darkens it.
    expect(pickPalette(LOOKS.handheld, 'coral').felt).toEqual(dark)
    expect(pickPalette(LOOKS.handheld, '#000000').felt).toEqual(light)
    expect(pickPalette(LOOKS.inked, 'cream').felt).toEqual(light)
    expect(pickPalette(LOOKS.inked, COATS.cream).felt).toEqual(dark)
  })

  it('takes the colors of all states from the palette of a style that has one', () => {
    const { boiler, comic } = LOOKS
    const { tones, coat } = pickPalette(boiler, undefined)
    const chosen = pickPalette(boiler, '#12a594')

    for (const [i, tone] of TONES.entries()) {
      expect(toHex(tones[i]!.base), tone).toBe(tone === 'pom' ? boiler.coat.pom : boiler.signals![tone])

      // A chosen color changes the coat alone.
      expect(chosen.tones[i], tone).toEqual(tones[i])
    }

    expect(toHex(coat.base)).toBe(boiler.coat.color)
    expect(toHex(chosen.coat.base)).toBe('#12a594')
    expect(pickPalette(comic, undefined).tones[TONES.indexOf('success')]).toEqual(
      createPalette(COATS.blue).tones[TONES.indexOf('success')],
    )
  })

  it('gives such a style eyes that show on a chosen color', () => {
    const eyes = (look: Look, color?: string) => toHex(pickPalette(look, color).felt)
    const { puppet, summit, panels, boiler } = LOOKS

    // Light eyes turn dark on a pale coat, and dark ones light on a dark coat.
    expect(eyes(puppet, '#1f2937')).toBe(puppet.coat.eyes)
    expect(eyes(puppet, '#f4efe6')).toBe(COATS.cream.eyes)
    expect(eyes(summit, '#ff7eb6')).toBe(summit.coat.eyes)
    expect(eyes(summit, '#1f2937')).toBe(COATS.blue.eyes)

    // The body stays dark on any coat here, and there the eyes are what carries the color.
    expect(eyes(boiler, '#f4efe6')).toBe(boiler.coat.eyes)
    expect(eyes(panels, '#ff7eb6')).toBe('#ff7eb6')
  })

  it('carries a chosen hue into the inks that follow it', () => {
    const followers = Object.values(LOOKS).filter(({ follow }) => follow)
    expect(followers.length).toBeGreaterThan(0)

    for (const look of followers) {
      const own = pickPalette(look, undefined).inks
      const chosen = pickPalette(look, '#12a594').inks

      for (const [name, [lightness]] of Object.entries(look.follow!)) {
        const ink = name as keyof typeof own
        expect(toHex(own[ink]!)).toBe(look.inks![ink])
        expect(chosen[ink]).not.toEqual(own[ink])
        expect(toLch(chosen[ink]!)[0]).toBeCloseTo(lightness, 1)
      }
    }
  })
})

it('prepares one ramp for each tone', () => {
  const palette = createPalette(COATS.blue)

  expect(palette.tones).toHaveLength(TONES.length)
  expect(palette.tones[0]).toBe(palette.coat)
  expect(Math.hypot(...palette.light)).toBeCloseTo(1)
})
