import { deform } from './pose.js'
import type { Pose } from './pose.js'

/** Middle and size of an eye. Its unit is one cell of a coarse picture. */
interface EyeSpan {
  x: number
  width: number
  height: number
}

/** Difference in cells below which both eyes get the same size. */
const ALIKE = 0.75

/** Step along an axis of an eye that shows how the body stretches it there. */
const STEP = 0.02

/** Measure the eyes as the picture shows them, with this number of cells per unit. */
function measureEyes({ body, eyes }: Pose, scale: number): EyeSpan[] {
  return eyes.map(({ x, y, ax, ay, bx, by, width, height }) => {
    const [fromX, fromY] = deform(body, x, y)
    const [rightX, rightY] = deform(body, x + ax * STEP, y + ay * STEP)
    const [downX, downY] = deform(body, x + bx * STEP, y + by * STEP)

    return {
      x: fromX * scale,
      width: (Math.hypot(rightX - fromX, rightY - fromY) / STEP) * width * scale,
      height: (Math.hypot(downX - fromX, downY - fromY) / STEP) * height * scale,
    }
  })
}

/**
 * Count the whole cells that each eye covers, as its width and its height. Eyes of nearly the same
 * size get the same numbers. Rounded on their own, one would often be a cell larger than the other.
 * At least one cell stays free between them.
 *
 * @param growth - Cells that eyes gain, so small ones stay clear.
 */
function countCells(eyes: readonly EyeSpan[], growth = 0): [number, number][] {
  const [left, right] = eyes
  const widest = left && right ? Math.max(Math.floor(Math.abs(right.x - left.x)) - 1, 1) : Infinity

  return eyes.map((own, i) => {
    const other = eyes[1 - i] ?? own

    function count(side: 'width' | 'height') {
      const isAlike = Math.abs(own[side] - other[side]) < ALIKE
      const size = isAlike ? (own[side] + other[side]) / 2 : own[side]

      return Math.max(Math.round(size + growth), 1)
    }

    return [Math.min(count('width'), widest), count('height')]
  })
}

export { countCells, measureEyes }
export type { EyeSpan }
