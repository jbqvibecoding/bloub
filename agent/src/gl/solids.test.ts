import { expect, it } from 'vitest'
import { createFigure } from '../figure.js'
import { SHAPE_IDS } from '../shapes.js'
import { BLOCK_STRIDE, findFloor, stackBlocks } from './solids.js'

it('stacks blocks on the grid that the eyes follow', () => {
  for (const shape of SHAPE_IDS) {
    const figure = createFigure(shape, 'clay', 'bricks')
    const options = figure.look!.blocks!
    const [width, height] = options.cell
    const floor = findFloor(figure)
    const blocks = stackBlocks(figure, options)
    let bottom = -Infinity
    let last = -Infinity

    for (let i = 0; i < blocks.length; i += BLOCK_STRIDE) {
      const [x, y, z] = blocks.subarray(i)
      const column = x! / width
      const row = (floor - y! - height / 2) / height

      expect(Math.abs(column - Math.round(column)), shape).toBeLessThan(1e-4)
      expect(Math.abs(row - Math.round(row)), shape).toBeLessThan(1e-4)
      expect(z, shape).toBeGreaterThanOrEqual(last)
      bottom = Math.max(bottom, y! + height / 2)
      last = z!
    }

    expect(bottom, shape).toBeCloseTo(floor)
  }
})
