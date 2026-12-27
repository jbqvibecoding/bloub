import { TAU, radiusAtAngle } from '@meowsora/bloub-core/internal'
import { frameFull } from './flat.js'
import type { Figure } from './figure.js'

/** Area that reacts to clicks. It covers the resting body and the antenna. */
interface TouchArea {
  /** Distances from the center of the body to the edge, clockwise from the positive x-axis. */
  radii: readonly number[]
  /** The edge as pairs of x and y, from 0 at the top left of the drawing to 1 at the bottom right. */
  outline: readonly number[]
}

/** Points along the edge. */
const SAMPLES = 72

/** Box around the antenna and its symbols: half of its width, and its height above the head. */
const ANTENNA = { width: 0.4, height: 0.82 } as const

/** Distance beyond the outline at which a finger still reaches the fur. */
const REACH = 0.15

const areas = new WeakMap<Figure, TouchArea>()

/** The same figure always gives the same object. */
function touchArea(figure: Figure): TouchArea {
  const known = areas.get(figure)

  if (known) {
    return known
  }

  const { pile, top, trim, y: center } = figure
  const frame = frameFull(figure)
  const fringe = pile ? pile.length * trim * 0.8 : 0.02
  const outline: number[] = []

  const radii = Array.from({ length: SAMPLES }, (_, i) => {
    const angle = (i / SAMPLES) * TAU
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    let radius = radiusAtAngle(figure.radii, angle) + fringe

    if (sin < 0) {
      // A ray leaves the box around the antenna through its side or its top. Next to the head, only
      // the body counts.
      const side = ANTENNA.width / Math.max(Math.abs(cos), 1e-6)
      const exit = Math.min(side, (center - top + ANTENNA.height) / -sin)

      if (exit * -sin > center - top) {
        radius = Math.max(radius, exit)
      }
    }

    for (const share of [
      (cos * radius - frame.x) / frame.size,
      (sin * radius + center - frame.y) / frame.size,
    ]) {
      outline.push(Math.round(share * 1000) / 1000)
    }

    return radius
  })
  const area = { radii, outline }
  areas.set(figure, area)

  return area
}

/** Whether a point in body units touches the body or the antenna. */
function touches(figure: Figure, x: number, y: number): boolean {
  const down = y - figure.y

  return Math.hypot(x, down) <= radiusAtAngle(touchArea(figure).radii, Math.atan2(down, x))
}

/** Whether a hand at a point in body units can press or ruffle the body. */
function reaches({ radii, y: center }: Figure, x: number, y: number): boolean {
  const down = y - center

  return Math.hypot(x, down) <= radiusAtAngle(radii, Math.atan2(down, x)) + REACH
}

export { reaches, touchArea, touches }
