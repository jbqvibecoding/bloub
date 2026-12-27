import { createRamp, fit, parseHex, toLch } from './ramp.js'
import { TONES } from './states.js'
import type { Ramp, Rgb } from './ramp.js'
import type { FlatPalette } from './flat.js'
import type { Palette } from './gl/renderer.js'
import type { InkName, Look } from './looks.js'
import type { Tone } from './states.js'

/** A color theme for the character. Every color is a six-digit hex value. */
interface Coat {
  /** Main color of the fur. */
  color: string
  /** Lit fiber tips. Derived from `color` when omitted. */
  tips?: string
  /** Felt of the eyes. */
  eyes: string
  /** Pom-pom on the antenna while nothing needs attention. */
  pom: string
}

type CoatId = 'blue' | 'coral' | 'green' | 'violet' | 'honey' | 'cream' | 'charcoal'

const CREAM = '#fff3dc'

const INK = '#2f2a2b'

const COATS: Record<CoatId, Coat> = {
  blue: {
    color: '#4f6bff',
    tips: '#7fe3f5',
    eyes: CREAM,
    pom: '#ffd89b',
  },
  coral: {
    color: '#ff7257',
    tips: '#ffd36b',
    eyes: CREAM,
    pom: '#ffe7b8',
  },
  green: {
    color: '#12a594',
    tips: '#b8f36b',
    eyes: CREAM,
    pom: '#ffd89b',
  },
  violet: {
    color: '#9676f2',
    tips: '#f5bfe6',
    eyes: CREAM,
    pom: '#ffd89b',
  },
  honey: {
    color: '#fbb02d',
    tips: '#fff0a0',
    eyes: INK,
    pom: '#ff8a5c',
  },
  cream: {
    color: '#f6ead8',
    tips: '#ffffff',
    eyes: INK,
    pom: '#ff9a70',
  },
  charcoal: {
    color: '#373a4d',
    tips: '#93a4d6',
    eyes: CREAM,
    pom: '#7fe3f5',
  },
}

/** Preset coats in display order. The first one is the default. */
const COAT_IDS = Object.keys(COATS) as readonly CoatId[]

/** Colors that carry meaning. They stay the same on every coat. */
const ACCENTS: Record<Exclude<Tone, 'coat' | 'pom'>, string> = {
  live: '#1fc8db',
  notify: '#ff6b4a',
  asking: '#ffb020',
  failed: '#f0453a',
  success: '#2fbf71',
}

const HEX = /^#[\da-f]{6}$/i

function isCoatId(value: string): value is CoatId {
  return Object.hasOwn(COATS, value)
}

function normal(x: number, y: number, z: number): [number, number, number] {
  const length = Math.hypot(x, y, z)

  return [x / length, y / length, z / length]
}

/** Light from the upper left, a little in front of the character. */
const LIGHT = normal(-0.45, -0.75, 0.62)

function isCoat(value: Partial<Coat> | null | undefined): value is Coat {
  const colors = [value?.color, value?.eyes, value?.pom, value?.tips ?? '#000000']

  return colors.every((color) => typeof color === 'string' && HEX.test(color))
}

/** Pale coats need dark eyes. An art style can move the lightness from which that is so. */
function isPale(color: string, from = 0.76): boolean {
  return toLch(parseHex(color))[0] > from
}

/** Read a preset, a hex color or a complete coat. Anything else gives `null`. */
function readCoat(color: string | Coat | undefined): Coat | null {
  if (typeof color !== 'string') {
    // Coats can arrive from a native app as JSON.
    return isCoat(color) ? color : null
  }

  if (isCoatId(color)) {
    return COATS[color]
  }

  if (!HEX.test(color)) {
    return null
  }

  const pale = isPale(color)

  return {
    color,
    eyes: pale ? INK : CREAM,
    pom: pale ? COATS.cream.pom : COATS.blue.pom,
  }
}

/** Resolve a coat like `readCoat`. Unknown values fall back to the default. */
function resolveCoat(color?: string | Coat): Coat {
  return readCoat(color) ?? COATS.blue
}

/** Mix the further colors of an art style. Some of them follow a color that the app chose. */
function mixInks({ inks = {}, follow = {} }: Look, coat: Ramp, chosen: boolean) {
  const [, chroma, hue] = toLch(coat.base)
  const colors: Partial<Record<InkName, Rgb>> = {}

  for (const [name, hex] of Object.entries(inks) as [InkName, string][]) {
    const path = chosen ? follow[name] : undefined
    colors[name] = path ? fit([path[0], chroma * path[1], hue]) : parseHex(hex)
  }

  return colors
}

/** Prepare the colors that both renderers draw with. `chosen` tells that the app picked the coat. */
function createPalette(coat: Coat, look: Look | null = null, chosen = false): Palette & FlatPalette {
  const ramp = createRamp(coat.color, coat.tips)
  const shades: Record<Tone, () => Ramp> = {
    coat: () => ramp,
    pom: () => createRamp(coat.pom),
    live: () => createRamp(ACCENTS.live),
    notify: () => createRamp(ACCENTS.notify),
    asking: () => createRamp(ACCENTS.asking),
    failed: () => createRamp(ACCENTS.failed),
    success: () => createRamp(ACCENTS.success),
  }
  const felt = createRamp(coat.eyes)
  const dark = toLch(felt.base)[0] < 0.5

  return {
    coat: ramp,
    tones: TONES.map((tone) => shades[tone]()),
    felt: felt.base,
    feltShade: dark ? felt.deep : [felt.base[0] * 0.6, felt.base[1] * 0.42, felt.base[2] * 0.28],
    light: LIGHT,
    inks: look ? mixInks(look, ramp, chosen) : {},
    chosen,
  }
}

/** Prepare the colors of a figure. Its art style brings a coat while the app names none. */
function pickPalette(look: Look | null, color: string | Coat | undefined): Palette & FlatPalette {
  const chosen = readCoat(color)
  let coat = chosen ?? look?.coat ?? COATS.blue

  // An app that sends a complete coat has picked the eyes as well.
  if (chosen && typeof color === 'string' && look?.darkEyes !== undefined) {
    coat = {
      ...chosen,
      eyes: isPale(chosen.color, look.darkEyes) ? INK : CREAM,
    }
  }

  return createPalette(coat, look, chosen !== null)
}

export { ACCENTS, COATS, COAT_IDS, createPalette, isCoatId, pickPalette, resolveCoat }
export type { Coat, CoatId }
