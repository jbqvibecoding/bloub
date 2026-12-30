import { fit, mixRgb, parseHex, toLch } from '../ramp.js'
import type { Look } from '../looks.js'
import type { Rgb } from '../ramp.js'
import type { Palette } from './renderer.js'

/** Colors that a coarse palette takes from the seven shades of a coat. */
const SHADES = {
  3: [1, 3, 5],
  4: [1, 2, 3, 5],
  5: [1, 2, 3, 4, 5],
  7: [0, 1, 2, 3, 4, 5, 6],
} as const

/** Lightness of the four shades of an old display in a color that the app chooses. */
const DISPLAY_SHADES = [0.84, 0.68, 0.46, 0.27] as const

/** Style shaders work with colors as a screen shows them, not with linear light. */
function display([r, g, b]: Rgb): Rgb {
  return [r ** (1 / 2.2), g ** (1 / 2.2), b ** (1 / 2.2)]
}

/** Colors that the cells of the body may have. */
function listColors({ tones = 7 }: Look, { coat, felt, feltShade }: Palette): Rgb[] {
  const ramp = [
    mixRgb(coat.deep, [0, 0, 0], 0.45),
    coat.deep,
    mixRgb(coat.deep, coat.base, 0.45),
    coat.base,
    mixRgb(coat.base, coat.tip, 0.5),
    coat.tip,
    coat.rim,
  ]
  const colors = [...SHADES[tones].map((i) => ramp[i]!), felt]

  if (tones > 4) {
    colors.push(feltShade)
  }

  return colors.map(display)
}

/** The four shades of an old display, in the chosen color if there is one. */
function listShades(shades: readonly string[], { coat, chosen }: Palette): Rgb[] {
  if (!chosen) {
    return shades.map((shade) => display(parseHex(shade)))
  }

  const [, chroma, hue] = toLch(coat.base)

  return DISPLAY_SHADES.map((lightness) => {
    const pale = 1 - Math.abs(lightness - 0.6) * 0.7

    return display(fit([lightness, Math.min(chroma, 0.16) * pale, hue]))
  })
}

export { display, listColors, listShades }
