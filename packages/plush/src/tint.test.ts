import { expect, it } from 'vitest'
import { tintPixels } from './tint'

const levels = Array.from({ length: 256 }, (_, i) => i)

function ballGradient(hex: string) {
  const pixels = new Uint8ClampedArray(levels.flatMap((g) => [g, g, g, g]))
  tintPixels(pixels, hex, 'ball')
  return pixels
}

it('matches the requested color at median gray', () => {
  for (const hex of ['#3b93f0', '#e45206', '#22c377', '#0a0a0c', '#f1efe9']) {
    const rgb = ballGradient(hex).subarray(140 * 4, 140 * 4 + 3)
    expect(Buffer.from(rgb).toString('hex')).toBe(hex.slice(1))
  }
})

it('shades recesses and brightens fibers', () => {
  const pixels = ballGradient('#3b93f0')
  expect([...pixels.subarray(0, 3)]).toEqual([0, 0, 0])

  for (let i = 4; i < pixels.length; i++) {
    expect(pixels[i]).toBeGreaterThanOrEqual(pixels[i - 4]!)
  }
})

it('keeps ball highlights, shadows and alpha across the gradient', () => {
  const pixels = ballGradient('#a074ee')
  expect([...pixels.subarray(32 * 4, 32 * 4 + 3)]).toEqual([70, 49, 108])
  expect([...pixels.subarray(-4)]).toEqual([231, 177, 255, 255])
  expect(Array.from(pixels.filter((_, i) => i % 4 === 3))).toEqual(levels)
})

it('deepens fur midtones and fades only faint edges', () => {
  const alpha = [0, 11, 12, 21, 22, 23, 255]
  const body = new Uint8ClampedArray(alpha.flatMap((a) => [140, 140, 140, a]))
  tintPixels(body, '#3b93f0', 'body')

  expect([...body.subarray(0, 3)]).toEqual([45, 133, 237])
  expect(Array.from(body.filter((_, i) => i % 4 === 3))).toEqual([0, 0, 2, 20, 22, 23, 255])
})
