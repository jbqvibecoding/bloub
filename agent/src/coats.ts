import { createRamp, parseHex, toLch } from './ramp.js'
import { TONES } from './states.js'
import type { Ramp } from './ramp.js'
import type { FlatPalette } from './flat.js'
import type { Palette } from './gl/renderer.js'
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

function isCoat(value: Partial<Coat> | null): value is Coat {
  const colors = [value?.color, value?.eyes, value?.pom, value?.tips ?? '#000000']

  return colors.every((color) => typeof color === 'string' && HEX.test(color))
}

/** Resolve a preset, a hex color or a complete coat. Unknown values fall back to the default. */
function resolveCoat(color: string | Coat = 'blue'): Coat {
  if (typeof color !== 'string') {
    // Coats can arrive from a native app as JSON.
    return isCoat(color) ? color : COATS.blue
  }

  if (isCoatId(color)) {
    return COATS[color]
  }

  if (!HEX.test(color)) {
    return COATS.blue
  }

  // Pale coats need dark eyes.
  const pale = toLch(parseHex(color))[0] > 0.76

  return {
    color,
    eyes: pale ? INK : CREAM,
    pom: pale ? COATS.cream.pom : COATS.blue.pom,
  }
}

/** Prepare the colors that both renderers draw with. */
function createPalette(coat: Coat): Palette & FlatPalette {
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
  }
}

export { ACCENTS, COATS, COAT_IDS, createPalette, isCoatId, resolveCoat }
export type { Coat, CoatId }
