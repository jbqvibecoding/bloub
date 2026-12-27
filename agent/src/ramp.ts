import { clamp, lerp } from '@meowsora/bloub-core/internal'

/** Linear RGB channels from 0 to 1. */
type Rgb = readonly [number, number, number]

/** Shades used from the root of a fiber to its backlit tip. */
interface Ramp {
  /** Color between the fibers, where little light arrives. */
  deep: Rgb
  /** The coat color itself. */
  base: Rgb
  /** Lit fiber tips. */
  tip: Rgb
  /** Light passing through the fibers on the upper outline. */
  rim: Rgb
}

type Lch = readonly [number, number, number]

function toLinear(channel: number) {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
}

function fromLinear(channel: number) {
  return channel <= 0.0031308 ? channel * 12.92 : 1.055 * channel ** (1 / 2.4) - 0.055
}

function parseHex(hex: string): Rgb {
  const value = Number.parseInt(hex.slice(1), 16)

  return [
    toLinear(((value >> 16) & 255) / 255),
    toLinear(((value >> 8) & 255) / 255),
    toLinear((value & 255) / 255),
  ]
}

function toHex(rgb: Rgb) {
  return (
    '#' +
    rgb
      .map((channel) =>
        Math.round(fromLinear(clamp(channel)) * 255)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  )
}

function toLch([r, g, b]: Rgb): Lch {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const x = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const y = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s

  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    Math.hypot(x, y),
    (Math.atan2(y, x) * 180) / Math.PI,
  ]
}

/** How different two colors look, as their distance in OKLab. Black and white are 1 apart. */
function difference(a: Rgb, b: Rgb): number {
  const [lightA, chromaA, hueA] = toLch(a)
  const [lightB, chromaB, hueB] = toLch(b)
  const angle = ((hueB - hueA) * Math.PI) / 180

  return Math.hypot(lightA - lightB, chromaA - chromaB * Math.cos(angle), chromaB * Math.sin(angle))
}

function fromLch([lightness, chroma, hue]: Lch): Rgb {
  const angle = (hue * Math.PI) / 180
  const x = Math.cos(angle) * chroma
  const y = Math.sin(angle) * chroma
  const l = (lightness + 0.3963377774 * x + 0.2158037573 * y) ** 3
  const m = (lightness - 0.1055613458 * x - 0.0638541728 * y) ** 3
  const s = (lightness - 0.0894841775 * x - 1.291485548 * y) ** 3

  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
}

// Reduce chroma until the color fits sRGB. Clipping channels would shift the hue.
function fit(color: Lch): Rgb {
  let [lightness, chroma, hue] = color

  for (let i = 0; i < 24; i++) {
    const rgb = fromLch([lightness, chroma, hue])

    if (rgb.every((channel) => channel >= -0.0005 && channel <= 1.0005)) {
      return [clamp(rgb[0]), clamp(rgb[1]), clamp(rgb[2])]
    }

    chroma *= 0.94
  }

  const gray = clamp(lightness) ** 3

  return [gray, gray, gray]
}

// Turn part of the way toward another hue along the shorter arc.
function toward(hue: number, target: number, amount: number) {
  const delta = ((((target - hue) % 360) + 540) % 360) - 180

  return hue + delta * amount
}

function warmth(hue: number) {
  return Math.cos(((hue - 60) * Math.PI) / 180) > 0
}

/**
 * Derive the fiber shades from a coat color and an optional contrasting tip color. `pure` shades keep
 * the hue of their color.
 */
function createRamp(color: string, tips?: string, pure = false): Ramp {
  const base = parseHex(color)
  const [lightness, chroma, hue] = toLch(base)
  const warm = warmth(hue)

  // Shadows sink toward red or violet, and light lifts toward yellow or cyan.
  const shadow = toward(hue, warm ? 22 : 288, pure ? 0 : 0.3)
  const light = toward(hue, warm ? 92 : 205, pure ? 0 : 0.34)
  const tip: Lch = tips
    ? toLch(parseHex(tips))
    : [lerp(lightness, 0.9, 0.36), chroma * lerp(1.02, 0.82, lightness), light]

  return {
    deep: fit([lightness * lerp(0.42, 0.62, clamp(lightness * 2 - 1)), chroma * 0.8 + 0.012, shadow]),
    base,
    tip: fit(tip),
    rim: fit([lerp(tip[0], 0.97, 0.55), tip[1] * 0.72, toward(tip[2], warm ? 95 : 200, pure ? 0 : 0.3)]),
  }
}

/** Blend from `a` at 0 to `b` at 1. */
function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
}

/** Blend every shade from `a` at 0 to `b` at 1. */
function blendRamp(a: Ramp, b: Ramp, t: number): Ramp {
  return {
    deep: mixRgb(a.deep, b.deep, t),
    base: mixRgb(a.base, b.base, t),
    tip: mixRgb(a.tip, b.tip, t),
    rim: mixRgb(a.rim, b.rim, t),
  }
}

export { blendRamp, createRamp, difference, fit, mixRgb, parseHex, toHex, toLch }
export type { Ramp, Rgb }
