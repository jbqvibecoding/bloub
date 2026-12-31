import { createFelt } from '../coats.js'
import { createRamp, difference, fit, toHex, toLch } from '../ramp.js'
import { PAINTS } from './crayons.js'
import type { Figure } from '../figure.js'
import type { FlatPalette } from '../flat.js'
import type { Look } from '../looks.js'
import type { Ramp, Rgb } from '../ramp.js'
import type { AgentArtStyle } from '../styles.js'
import type { Paint } from './crayons.js'
import type { Dye } from './relief.js'

/** Difference that a line needs to show on clay of another color. */
const CLEAR = 0.17

/** Difference in lightness that eyes need, from 0 to 1. */
const CONTRAST = 0.24

/** Styles that paint the eyes, or the place around them, in colors of their own on any body. */
const OWN_EYES: ReadonlySet<AgentArtStyle> = new Set([
  'altar',
  'astrolabe',
  'belfry',
  'boiler',
  'bokeh',
  'brazier',
  'chiaroscuro',
  'claymation',
  'clearline',
  'crypt',
  'fogbound',
  'graffiti',
  'heist',
  'lantern',
  'panels',
  'pencil',
  'ricepaper',
  'rubberhose',
  'scrapyard',
  'silhouette',
  'spirit',
  'starship',
  'sumi',
  'thumbprint',
])

/** How much worse a color of a small palette may fit before two crayons share one. */
const SHARED = 0.22

/** Palettes for drawings. The same palette and figure always give the same object. */
const known = new WeakMap<FlatPalette, WeakMap<Figure, FlatPalette>>()

/** Darken every shade. */
function dim({ deep, base, tip, rim }: Ramp, tone: number): Ramp {
  // Tones count on a screen, and shades are linear light.
  const share = tone ** 2.2
  const scale = ([r, g, b]: Rgb): Rgb => [r * share, g * share, b * share]

  return {
    deep: scale(deep),
    base: scale(base),
    tip: scale(tip),
    rim: scale(rim),
  }
}

/** Keep how light every shade is, as a display with a single hue does. */
function recolor({ deep, base, tip, rim }: Ramp, coat: Ramp): Ramp {
  const [, chroma, hue] = toLch(coat.base)
  const turn = (color: Rgb): Rgb => fit([toLch(color)[0], chroma, hue])

  return {
    deep: turn(deep),
    base: turn(base),
    tip: turn(tip),
    rim: turn(rim),
  }
}

/** Every color that a style with a small palette has. */
function listOffers({ coat, tones, felt, inks }: FlatPalette): Ramp[] {
  return [
    coat,
    ...tones,
    ...[felt, ...Object.values(inks)].map((color) => createRamp(toHex(color), undefined, true)),
  ]
}

/**
 * How badly a color of a small palette stands in for a crayon. Another hue is worse than another
 * lightness, and gray instead of a strong color is worse than the other way around.
 */
function misfit(own: Rgb, offer: Rgb): number {
  const [lightA, chromaA, hueA] = toLch(own)
  const [lightB, chromaB, hueB] = toLch(offer)
  const turn = 2 * Math.sqrt(chromaA * chromaB) * Math.sin(((hueB - hueA) * Math.PI) / 360)
  const loss = chromaA - chromaB

  return Math.hypot((lightA - lightB) * 0.85, loss * (loss > 0 ? 1.4 : 1), turn * 1.3)
}

/** Give each crayon the closest color of a small palette. Two of them share one only if nothing else fits. */
function matchPaints(paints: readonly Paint[], palette: FlatPalette): Map<Paint, Ramp> {
  const offers = listOffers(palette)
  const chosen = new Map<Paint, Ramp>()

  for (const paint of paints) {
    if (paint === 'main') {
      chosen.set(paint, palette.coat)
      continue
    }

    const { base } = createRamp(PAINTS[paint])
    const costs = offers.map((offer) => {
      const isTaken = [...chosen.values()].some((other) => difference(other.base, offer.base) < CLEAR / 2)

      return misfit(base, offer.base) + (isTaken ? SHARED : 0)
    })
    chosen.set(paint, offers[costs.indexOf(Math.min(...costs))]!)
  }

  return chosen
}

/** Mix a crayon with a color of its own, which moves away from the main color if both look alike. */
function mixPaint(paint: Exclude<Paint, 'main'>, coat: Ramp | null): Ramp {
  const ramp = createRamp(PAINTS[paint])

  if (!coat || difference(ramp.base, coat.base) >= CLEAR) {
    return ramp
  }

  const [, chroma, hue] = toLch(ramp.base)
  const [lightness] = toLch(coat.base)
  const other = lightness < 0.5 ? lightness + 0.28 : lightness - 0.24

  return createRamp(toHex(fit([other, chroma, hue])))
}

/** Mix the shades of every dye of a drawing. */
function mixDyes(dyes: readonly Dye[], palette: FlatPalette, look: Look | null): Ramp[] {
  // The main color comes first, and the others give way.
  const paints = [...new Set(dyes.map(({ paint }) => paint))].sort(
    (a, b) => Number(b === 'main') - Number(a === 'main'),
  )
  const ramps = look?.signals
    ? matchPaints(paints, palette)
    : new Map(
        paints.map((paint) => [
          paint,
          paint === 'main' ? palette.coat : mixPaint(paint, paints[0] === 'main' ? palette.coat : null),
        ]),
      )

  return dyes.map(({ paint, tone }) => {
    const ramp = ramps.get(paint)!
    const own = look?.shades && paint !== 'main' ? recolor(ramp, palette.coat) : ramp

    return tone === 1 ? own : dim(own, tone)
  })
}

/** Choose eyes that show on the dye under them. */
function pickEyes({ felt, coat, inks, tones }: FlatPalette, under: Ramp, { artStyle, look }: Figure) {
  const [ground] = toLch(under.base)
  const gap = (color: Rgb) => Math.abs(toLch(color)[0] - ground)

  if (OWN_EYES.has(artStyle) || gap(felt) >= CONTRAST) {
    return {}
  }

  if (look?.signals) {
    const offers = [...Object.values(inks), coat.base, ...tones.map(({ base }) => base)]
    const best = offers.reduce((a, b) => (gap(b) > gap(a) ? b : a), felt)

    return createFelt(toHex(best), true)
  }

  return createFelt(ground > 0.6 ? '#2f2a2b' : '#fff3dc', false)
}

/** Add the colors of a drawing to a palette. Other bodies keep the one they have. */
function dyePalette<P extends FlatPalette>(palette: P, figure: Figure): P {
  const { clay, look } = figure

  if (!clay) {
    return palette
  }

  const figures = known.get(palette) ?? new WeakMap<Figure, FlatPalette>()
  known.set(palette, figures)
  const same = figures.get(figure)

  if (same) {
    return same as P
  }

  const dyes = mixDyes(clay.relief.dyes, palette, look)
  const coat = dyes[clay.head]!
  const mixed = {
    ...palette,
    ...pickEyes(palette, dyes[clay.under]!, figure),
    dyes,

    // Everything that goes with the body takes on the color of the head.
    coat,
    tones: look?.signals?.coat ? palette.tones : [coat, ...palette.tones.slice(1)],
  }
  figures.set(figure, mixed)

  return mixed
}

export { dyePalette }
