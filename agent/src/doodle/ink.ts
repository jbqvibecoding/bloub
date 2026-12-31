// The grain of the crayon comes from draw.js of claymation by Narinthon Yangngam (MIT).
// See THIRD_PARTY_NOTICES.md.

import { createRng } from '@meowsora/bloub-core/internal'
import { mixRgb, parseHex, toHex, toLch } from '../ramp.js'
import { inkWidth } from './raise.js'
import { isClosed, sizeOf } from './strokes.js'
import type { Rgb } from '../ramp.js'
import type { Ink } from './raise.js'
import type { Place } from './strokes.js'

/** Where the paper lies on a canvas: the pixel of its origin, and pixels per unit. */
interface Sight {
  x: number
  y: number
  scale: number
}

/** Width and height of the pattern that makes a line look like wax, in pixels. */
const GRAIN = 160

/** Opacity that closed lines reach before they become clay. */
const WASH = 0.85

/** Closed lines up to this size are filled at once, because they become dots and eyes. */
const SPOT = 0.4

/** Color that shows on paper. */
const DARK = '#2e2b30'

const grains = new Map<string, HTMLCanvasElement>()

/** Red, green and blue of a color like `#rrggbb`, from 0 to 255. */
function splitHex(color: string): [number, number, number] {
  const value = Number.parseInt(color.slice(1), 16)

  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

/** Draw the pattern of a crayon. Paper shows through where the wax missed it. */
function openGrain(color: string): HTMLCanvasElement {
  const known = grains.get(color)

  if (known) {
    return known
  }

  const canvas = document.createElement('canvas')
  canvas.width = GRAIN
  canvas.height = GRAIN
  const context = canvas.getContext('2d')
  const image = context?.createImageData(GRAIN, GRAIN)

  if (context && image) {
    const random = createRng(0x9a17)
    const channels = splitHex(color)

    for (let at = 0; at < image.data.length; at += 4) {
      image.data.set([...channels, random() < 0.16 ? 90 : 215 + random() * 40], at)
    }

    context.putImageData(image, 0, 0)
  }

  grains.set(color, canvas)

  return canvas
}

/** Follow points with a smooth line. */
function tracePath(context: CanvasRenderingContext2D, points: readonly Place[], { x, y, scale }: Sight) {
  const spots = points.map(([u, v]) => [x + u * scale, y - v * scale] as const)
  const [first, ...rest] = spots
  context.beginPath()

  if (!first) {
    return
  }

  context.moveTo(...first)

  for (const [i, [px, py]] of rest.entries()) {
    const [qx, qy] = rest[i + 1] ?? [px, py]
    context.quadraticCurveTo(px, py, (px + qx) / 2, (py + qy) / 2)
  }
}

/** Color of lines that take on the color of the bot. White would not show on paper. */
function pickWax(coat: Rgb): string {
  return toHex(toLch(coat)[0] > 0.86 ? mixRgb(coat, parseHex(DARK), 0.3) : coat)
}

/**
 * Draw a crayon line with a color like `#rrggbb`. The area inside of a closed one is filled with an
 * opacity of `wash` from 0 to 1. Dots are filled at once, and only `null` leaves them empty.
 */
function drawInk(
  context: CanvasRenderingContext2D,
  { points, width }: Omit<Ink, 'crayon'>,
  color: string,
  sight: Sight,
  wash: number | null = 0,
) {
  const wax = context.createPattern(openGrain(color), 'repeat') ?? color
  const fill = wash !== null && isClosed(points) ? (sizeOf(points) < SPOT ? WASH : wash) : 0
  const { globalAlpha } = context
  context.strokeStyle = wax
  context.fillStyle = wax
  context.lineWidth = sight.scale * inkWidth(width)
  context.lineCap = 'round'
  context.lineJoin = 'round'
  tracePath(context, points, sight)

  if (fill > 0) {
    context.globalAlpha = globalAlpha * fill
    context.fill()
    context.globalAlpha = globalAlpha
  }

  context.stroke()
}

/** Draw a roll of clay that a finger pulls. `radius` is in units of the paper. */
function drawRoll(
  context: CanvasRenderingContext2D,
  points: readonly Place[],
  radius: number,
  color: string,
  sight: Sight,
) {
  const channels = splitHex(color)
  context.lineCap = 'round'
  context.lineJoin = 'round'

  // From the shaded edge to the light on top. Light comes from the upper left.
  for (const [width, light, shift] of [
    [2, 0.72, 0],
    [1.7, 0.94, 0.08],
    [1.1, 1.08, 0.2],
    [0.4, 1.28, 0.34],
  ] as const) {
    const lit = channels.map((value) => Math.min(255, Math.round(value * light)))
    context.strokeStyle = `rgb(${lit.join(', ')})`
    context.lineWidth = radius * width * sight.scale
    tracePath(context, points, {
      ...sight,
      x: sight.x - shift * radius * sight.scale * 0.7,
      y: sight.y - shift * radius * sight.scale,
    })
    context.stroke()
  }
}

export { DARK, WASH, drawInk, drawRoll, pickWax, splitHex }
export type { Sight }
