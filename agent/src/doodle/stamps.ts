import { PAINTS } from './crayons.js'
import { splitHex } from './ink.js'
import { createSolid } from './sculpt.js'
import { STICKERS } from './stickers.js'
import type { Crayon, Paint } from './crayons.js'
import type { AgentSticker } from './stickers.js'
import type { Work } from './work.js'

/** Half of the way between both pieces of a pair, in sticker units. */
const PAIRS: Partial<Record<AgentSticker, number>> = {
  ears: 0.45,
  shoes: 0.6,
}

/** Rows of pixels between two pauses. */
const ROWS = 6

/** Light from the upper left, with y pointing up. */
const LIGHT = [-0.42, 0.68, 0.6] as const

const { hypot, max, min } = Math

function clamp(value: number) {
  return max(0, min(1, value))
}

/** Color of a crayon or of a part of a sticker as `#rrggbb`. `main` is the color of the avatar. */
function mixPaint(paint: Paint, main: string) {
  return paint === 'main' ? main : PAINTS[paint]
}

/**
 * Draw a sticker the way it looks in clay, with some pauses. `size` is the width and height in pixels, and
 * the picture covers the frame of the sticker.
 */
function* paintStamp(
  sticker: AgentSticker,
  size: number,
  crayon: Crayon | undefined,
  main: string,
): Work<ImageData> {
  const { frame, parts, paint, eyes = [] } = STICKERS[sticker]
  const [middle, width] = frame
  const image = new ImageData(size, size)
  const step = width / size
  const glimpse = { edge: 0, z: 0, nx: 0, ny: 0, nz: 1 }
  const away = PAIRS[sticker]
  const copies =
    away === undefined ? [{ shift: 0, side: 1 }] : [-1, 1].map((side) => ({ shift: side * away, side }))
  const pieces = (parts?.() ?? []).flatMap((part) => {
    const solid = createSolid(part)
    const color = splitHex(mixPaint(part.paint ?? crayon ?? paint, main)).map(
      (value) => value * (part.tone ?? 1),
    )

    return copies.map((copy) => ({ ...copy, solid, color }))
  })
  const dark = splitHex(mixPaint(crayon ?? paint, main))

  for (let row = 0; row < size; row++) {
    const y = middle + (0.5 - (row + 0.5) / size) * width

    if (row % ROWS === 0) {
      yield
    }

    for (let column = 0; column < size; column++) {
      const x = ((column + 0.5) / size - 0.5) * width
      const at = (row * size + column) * 4
      let front = -Infinity
      let cover = 0
      let shade: readonly number[] = [0, 0, 0]

      for (const { shift, side, solid, color } of pieces) {
        const u = (x - shift) * side
        const [left, bottom, right, top] = solid.bounds

        if (u < left || u > right || y < bottom || y > top) {
          continue
        }

        solid.look(u, y, glimpse)
        cover = max(cover, clamp(glimpse.edge / step + 0.5))

        if (glimpse.edge > 0 && glimpse.z > front) {
          const { nx, ny, nz } = glimpse
          const length = hypot(nx, ny, nz) || 1
          const lit = (nx * side * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) / length
          const glow = 0.24 * clamp(lit * 1.1) ** 14
          const light = 0.56 + 0.6 * max(0, lit)
          front = glimpse.z
          shade = color.map((value) => value * light + glow * 255)
        }
      }

      for (const [ex, ey, radius] of eyes) {
        const distance = hypot((x - ex) / 0.72, (y - ey) / 1.08)
        const inside = clamp((radius - distance) / step + 0.5)

        if (inside > 0) {
          const spark = clamp(
            (radius * 0.24 - hypot(x - ex + radius * 0.22, y - ey - radius * 0.42)) / step + 0.5,
          )
          cover = max(cover, inside)
          shade = dark.map((value) => value + (255 - value) * spark * 0.9)
        }
      }

      for (const [i, value] of shade.entries()) {
        image.data[at + i] = value
      }

      image.data[at + 3] = cover * 255
    }
  }

  return image
}

export { mixPaint, paintStamp }
