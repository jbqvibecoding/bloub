import { TAU, clamp, radiusAtAngle } from '@meowsora/bloub-core/internal'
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

/** How far blocks show their right side and their top, because the viewer sees them from there. */
const SIDES = { x: 0.1, y: -0.18 } as const

/**
 * The land under a miniature: its corners at the sides, and the one in front. The points of an
 * outline stand apart, so the sides start a little above their corners.
 */
const LAND = { width: 1.5, y: 0.82, front: 1.87 } as const

const areas = new WeakMap<Figure, TouchArea>()

/** Length of a ray from the center of the body to the far edge of the land, or 0 beside it. */
function crossLand(center: number, cos: number, sin: number): number {
  const across = Math.abs(cos)
  const side = LAND.width / Math.max(across, 1e-6)

  return center + sin * side < LAND.y ? 0 : Math.min(side, (LAND.front - center) / (sin + across / 2))
}

/** The same figure always gives the same object. */
function touchArea(figure: Figure): TouchArea {
  const known = areas.get(figure)

  if (known) {
    return known
  }

  const { look, pile, top, trim, clay, y: center } = figure
  const { crown, ridge } = clay ?? { crown: 0, ridge: 0 }
  const frame = frameFull(figure)
  const fringe = (pile ? pile.length * trim * 0.8 : 0.02) + (look?.margin ?? 0)
  const outline: number[] = []

  const radii = Array.from({ length: SAMPLES }, (_, i) => {
    const angle = (i / SAMPLES) * TAU
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    let radius = radiusAtAngle(figure.radii, angle) + fringe

    if (look?.blocks) {
      radius += Math.max(0, cos * SIDES.x + sin * SIDES.y)
    }

    if (look?.tile) {
      radius = Math.max(radius, crossLand(center, cos, sin))
    }

    if (sin < 0) {
      // A ray leaves the box around the antenna through its side or its top. Next to the head, only
      // the body counts.
      const side = (ANTENNA.width + Math.sign(cos) * crown) / Math.max(Math.abs(cos), 1e-6)
      const exit = Math.min(side, (center - top + ANTENNA.height + ridge) / -sin)
      const passes = !crown || Math.abs(cos * exit - crown) < ANTENNA.width + 1e-6

      if (passes && exit * -sin > center - top) {
        radius = Math.max(radius, exit)
      }
    }

    for (const share of [
      (cos * radius - frame.x) / frame.size,
      (sin * radius + center - frame.y) / frame.size,
    ]) {
      outline.push(clamp(Math.round(share * 1000) / 1000))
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
