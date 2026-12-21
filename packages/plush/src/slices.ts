import type { PlushPad } from './catalogue.js'

interface PadPiece {
  src: 'x' | 'y'
  x: number
  y: number
  w: number
  h: number
  viewBox: string
}

const STRIP_LENGTH = 0.5

const STRIP_COUNT = 3

// Mirror the rounded ends and repeat only the middle strip to preserve the felt texture.
function padPieces(pad: PlushPad, w: number, h: number): PadPiece[] {
  const shortSide = Math.min(w, h)
  const horizontal = w >= h
  const e = (Math.max(w, h) - shortSide) / 2

  const [Sa, Sb] = horizontal
    ? [pad.kw * shortSide, pad.kh * shortSide]
    : [pad.kh * shortSide, pad.kw * shortSide]

  const L = STRIP_LENGTH * shortSide
  const T = Sa + 2 * L

  function makePiece(a0: number, a1: number, i0: number, i1: number): PadPiece {
    return horizontal
      ? {
          src: 'x',
          x: a0,
          y: -Sb / 2,
          w: a1 - a0,
          h: Sb,
          viewBox: `${i0 / T} 0 ${(i1 - i0) / T} 1`,
        }
      : {
          src: 'y',
          x: -Sb / 2,
          y: a0,
          w: Sb,
          h: a1 - a0,
          viewBox: `0 ${i0 / T} 1 ${(i1 - i0) / T}`,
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

function padExtent(pieces: readonly PadPiece[]): { x: number; y: number } {
  let x = 0
  let y = 0

  for (const m of pieces) {
    x = Math.max(x, Math.abs(m.x), Math.abs(m.x + m.w))
    y = Math.max(y, Math.abs(m.y), Math.abs(m.y + m.h))
  }

  return { x, y }
}

export { STRIP_LENGTH, STRIP_COUNT, padPieces, padExtent }
export type { PadPiece }
