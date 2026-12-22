import type { PlushPad } from './catalogue.js'

interface PadPiece {
  src: 'x' | 'y'
  x: number
  y: number
  w: number
  h: number
  viewBox: string
  style?: { clipPath: string }
}

interface PadLayout {
  w: number
  h: number
  pixel: number
  pieces: readonly PadPiece[]
  extent: { x: number; y: number }
}

// Keep only the last geometry for each pad. A moving gaze usually changes
// the outer matrix without changing the crop rectangles or the lid bounds.
const layouts = new WeakMap<PlushPad, PadLayout>()

const STRIP_LENGTH = 0.5

const STRIP_COUNT = 3

// Keep percentage clip edges precise in browsers that quantize CSS lengths
// before applying the nested SVG transform.
const TEXTURE_UNITS = 1024

// Mirror the rounded ends and repeat only the middle strip to preserve the felt texture.
function padPieces(pad: PlushPad, w: number, h: number, bleed = 0): PadPiece[] {
  const shortSide = Math.min(w, h)
  const horizontal = w >= h
  const e = (Math.max(w, h) - shortSide) / 2

  const [Sa, Sb] = horizontal
    ? [pad.kw * shortSide, pad.kh * shortSide]
    : [pad.kh * shortSide, pad.kw * shortSide]

  const L = STRIP_LENGTH * shortSide
  const T = Sa + 2 * L

  // Only the opaque center of the felt can overlap. Double-painting the
  // translucent shadow would leave a dark line outside the eye.
  function shadowClip(start: number, end: number) {
    const a = start / T
    const b = end / T
    const near = 0.5 - (0.44 * shortSide) / Sb
    const far = 1 - near

    function point(u: number, v: number) {
      const x = Math.round(u * 1e6) / 1e4
      const y = Math.round(v * 1e6) / 1e4
      return horizontal ? `${x}% ${y}%` : `${y}% ${x}%`
    }

    const points = [
      point(a, 0),
      point(b, 0),
      point(b, near),
      point(1, near),
      point(1, far),
      point(b, far),
      point(b, 1),
      point(a, 1),
      point(a, far),
      point(0, far),
      point(0, near),
      point(a, near),
    ]

    return { clipPath: `polygon(${points.join(',')}) fill-box` }
  }

  function makePiece(a0: number, a1: number, i0: number, i1: number): PadPiece {
    // Expand only interior clips, sampling the same extra span of the original
    // texture. Independently antialiased SVG viewports can otherwise leave gaps.
    const style = bleed ? { style: shadowClip(i0, i1) } : {}
    const ratio = (i1 - i0) / (a1 - a0)
    const left = i0 > 1e-9 * T ? bleed : 0
    const right = T - i1 > 1e-9 * T ? bleed : 0
    a0 -= left
    a1 += right
    i0 -= left * ratio
    i1 += right * ratio

    const offset = (i0 / T) * TEXTURE_UNITS
    const length = ((i1 - i0) / T) * TEXTURE_UNITS

    return horizontal
      ? {
          ...style,
          src: 'x',
          x: a0,
          y: -Sb / 2,
          w: a1 - a0,
          h: Sb,
          viewBox: `${offset} 0 ${length} ${TEXTURE_UNITS}`,
        }
      : {
          ...style,
          src: 'y',
          x: -Sb / 2,
          y: a0,
          w: Sb,
          h: a1 - a0,
          viewBox: `0 ${offset} ${TEXTURE_UNITS} ${length}`,
        }
  }

  const out: PadPiece[] = []

  function addPair(a0: number, a1: number, i0: number, i1: number) {
    out.push(makePiece(a0, a1, i0, i1))
    out.push(makePiece(-a1, -a0, T - i1, T - i0))
  }

  const P = Math.max(L, e / STRIP_COUNT)

  if (P === L) {
    addPair(-e - Sa / 2, Math.min(-e + L, 0), 0, Sa / 2 + Math.min(e, L))
  } else {
    addPair(-e - Sa / 2, -e, 0, Sa / 2)
  }

  for (let k = P === L ? 1 : 0; k * P < e - 1e-9 * shortSide; k++) {
    const a0 = -e + k * P
    const a1 = Math.min(a0 + P, 0)

    const i0 = Sa / 2 + (k % 2) * L
    addPair(a0, a1, i0, i0 + ((a1 - a0) / P) * L)
  }

  return out
}

function layoutPad(pad: PlushPad, w: number, h: number, pixel: number): PadLayout {
  const previous = layouts.get(pad)

  if (previous && previous.w === w && previous.h === h && previous.pixel === pixel) {
    return previous
  }

  // Aim for just over a pixel of shared coverage. Limit it on tiny eyes
  // so the translucent shadow stays close to its original density.
  const pieces = padPieces(pad, w, h, Math.min(Math.min(w, h) * 0.18, pixel * 0.65))
  const layout = { w, h, pixel, pieces, extent: padExtent(pieces) }
  layouts.set(pad, layout)
  return layout
}

function padExtent(pieces: readonly PadPiece[]): { x: number; y: number } {
  let x = 0
  let y = 0

  for (const m of pieces) {
    x = Math.max(x, Math.abs(m.x), Math.abs(m.x + m.w))
    y = Math.max(y, Math.abs(m.y), Math.abs(m.y + m.h))
  }

  return { x, y }
}

export { STRIP_LENGTH, STRIP_COUNT, TEXTURE_UNITS, padPieces, layoutPad }
export type { PadPiece }
