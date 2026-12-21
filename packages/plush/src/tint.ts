type TintPart = 'body' | 'ball'

// Median brightness of the neutral body assets.
const GRAY_MIDPOINT = 0.55

const SHADE_GAMMA = 0.6
const SHEEN = 0.08

// Fur calibration from Bloub v0.7.1 (MIT).
const FUR_GAMMA = 1.18
const EDGE_ALPHA = 22

function lin(c: number) {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function srgb(c: number) {
  return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055
}

function parseHex(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16)

  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

// Map each gray level to an sRGB triplet. Apply fur contrast after rounding to bytes.
function tintRamp(hex: string, part: TintPart) {
  const ink = parseHex(hex).map((c) => lin(c / 255))
  const mid = lin(GRAY_MIDPOINT)
  const out = new Uint8ClampedArray(256 * 3)

  for (let g = 0; g < 256; g++) {
    const l = lin(g / 255)
    const k = (l / mid) ** SHADE_GAMMA
    const highlight = SHEEN * Math.max(0, (g / 255 - GRAY_MIDPOINT) / (1 - GRAY_MIDPOINT)) ** 2

    for (let c = 0; c < 3; c++) {
      const v = Math.min(1, ink[c]! * k)
      const byte = Math.round(srgb(v + (1 - v) * highlight) * 255)
      out[g * 3 + c] = part === 'body' ? Math.round(255 * (byte / 255) ** FUR_GAMMA) : byte
    }
  }

  return out
}

function tintPixels(pixels: Uint8ClampedArray, hex: string, part: TintPart) {
  const ramp = tintRamp(hex, part)
  const edge = part === 'body' ? EDGE_ALPHA : 0

  for (let i = 0; i < pixels.length; i += 4) {
    const channel = pixels[i]! * 3
    pixels[i] = ramp[channel]!
    pixels[i + 1] = ramp[channel + 1]!
    pixels[i + 2] = ramp[channel + 2]!

    // Fade the faintest fringe to transparent without clipping opaque fibers.
    const alpha = pixels[i + 3]!
    if (alpha < edge) {
      pixels[i + 3] = Math.max(0, 2 * alpha - edge)
    }
  }
}

export { tintPixels }
export type { TintPart }
