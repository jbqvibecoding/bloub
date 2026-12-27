import { expect, it } from 'vitest'
import { createFigure } from '../figure.js'
import { SHAPE_IDS } from '../shapes.js'
import { BLOCK_STRIDE, FACET_STRIDE, cutFacets, findBlast, findFloor, stackBlocks } from './solids.js'

/** Split numbers into rows. */
function rows(data: Float32Array, stride: number): number[][] {
  return Array.from({ length: data.length / stride }, (_, i) => [
    ...data.subarray(i * stride, (i + 1) * stride),
  ])
}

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

it('blows a hole into the corner of a body and leaves the wall with the eyes whole', () => {
  for (const shape of SHAPE_IDS) {
    const figure = createFigure(shape, 'clay', 'rubble')
    const options = figure.look!.blocks!
    const [x, y] = findBlast(figure)
    const whole = rows(stackBlocks(figure, { ...options, blast: 0 }), BLOCK_STRIDE)
    const broken = rows(stackBlocks(figure, options), BLOCK_STRIDE)
    const body = broken.filter(([, , , , , , , kind]) => kind !== 2)
    const wall = Math.max(...whole.map(([, , z]) => z!))
    const front = (blocks: number[][]) => blocks.filter(([, , z]) => z === wall).length
    const middle = (blocks: number[][]) =>
      blocks.filter(([bx, by, bz]) => bz !== wall && Math.hypot(bx! - x, by! - y) < options.blast! * 0.4)

    expect(front(body), shape).toBe(front(whole))
    expect(middle(body).length, shape).toBeLessThan(middle(whole).length)
    expect(new Set(whole.map((block) => block[7])), shape).toEqual(new Set([0]))
    expect(new Set(broken.map((block) => block[7])), shape).toEqual(new Set([0, 1, 2]))

    // Pieces in the air stay inside the picture.
    expect(Math.max(...broken.map(([bx]) => Math.abs(bx!))), shape).toBeLessThan(1.4)
  }
})

it('breaks a shell open around the eyes', () => {
  for (const shape of SHAPE_IDS) {
    const figure = createFigure(shape, 'clay', 'crystal')
    const facets = rows(cutFacets(figure, figure.look!.facets!), FACET_STRIDE)
    const kinds = new Set(facets.map((facet) => facet[10]))
    expect(kinds, shape).toEqual(new Set([0, 1, 2, 3]))

    for (const facet of facets) {
      const [x, , , , , , , , , , kind, seams] = facet
      expect(Math.abs(x!), shape).toBeLessThan(1.45)

      // Loose pieces have no neighbors.
      expect(seams! === 0 || kind! < 2, shape).toBe(true)
    }

    expect(
      facets.some((facet) => facet[10] === 1 && facet[11]! > 0),
      shape,
    ).toBe(true)
  }
})

it('cuts both halves of an even body alike', () => {
  const figure = createFigure('circle', 'clay', 'alarm')
  const corners = rows(cutFacets(figure, figure.look!.facets!), FACET_STRIDE)
  const names = new Set(corners.map(([x, y]) => `${Math.abs(x!).toFixed(2)} ${y!.toFixed(2)}`))
  const left = corners.filter(([x]) => x! < -0.02).length

  expect(left).toBe(corners.filter(([x]) => x! > 0.02).length)
  expect(names.size).toBeLessThan(corners.length / 4)
})
