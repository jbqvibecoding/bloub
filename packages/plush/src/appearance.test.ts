import { expect, it } from 'vitest'
import { EXPRESSION_BY_ID } from '@meowsora/bloub-core/internal'
import { NEUTRAL, plushExpression } from './appearance'
import { PLUSH_CHARACTERS } from './catalogue'

it('keeps the visible character face unless an expression is supplied', () => {
  const custom = { ...NEUTRAL, split: 19 }
  expect(plushExpression(null, custom, 16)).toBe(custom)

  for (const { face } of PLUSH_CHARACTERS) {
    expect(plushExpression(face, undefined, 16)).toBe(face)
    expect(plushExpression(face, 'attentive', 16)).toBe(EXPRESSION_BY_ID.get('attentive'))
    expect(plushExpression(face, custom)).toBe(custom)
  }
})

it('treats a null expression from JavaScript like an omitted prop', () => {
  for (const face of [null, ...PLUSH_CHARACTERS.map((character) => character.face)]) {
    expect(plushExpression(face, null, 20)).toBe(plushExpression(face, undefined, 20))
  }
})

it('centers the neutral plush gaze without changing the shared expression', () => {
  const face = plushExpression(null)
  expect(face.gaze).toEqual({ yaw: 12, pitch: 9, roll: -9 })
  expect(face.gaze).not.toEqual(NEUTRAL.gaze)
  expect(face.eyes).toBe(NEUTRAL.eyes)
  expect(plushExpression(null, 'neutral', 128)).toBe(face)
  expect(plushExpression(null, NEUTRAL, 16)).toBe(NEUTRAL)
})

it.each([
  [20, 1.34, 1.1122],
  [20.1, 1.22, 1.0726],
  [32, 1.22, 1.0726],
  [32.1, 1.15, 1.0495],
  [70, 1.15, 1.0495],
  [70.1, 1, 1],
])('adjusts only the narrow eye dimensions at %s CSS pixels', (size, width, height) => {
  const source = EXPRESSION_BY_ID.get('curious')!
  const face = plushExpression(null, 'curious', size)
  const eyes = source.eyes.map((eye) => ({
    ...eye,
    w: expect.closeTo(eye.w * width, 6),
    h: expect.closeTo(eye.h * height, 6),
  }))

  expect(face).toEqual({ ...source, eyes })
  expect(face.gaze).toBe(source.gaze)
})

it('shares faces within a size range and skips wide or mixed-width expressions', () => {
  const medium = plushExpression(null, 'attentive', 38)
  expect(plushExpression(null, 'attentive', 24)).not.toBe(medium)
  expect(plushExpression(null, 'attentive', 60)).toBe(medium)
  expect(plushExpression(null, 'surprised', 16)).toBe(EXPRESSION_BY_ID.get('surprised'))
  expect(plushExpression(null, 'confused', 16)).toBe(EXPRESSION_BY_ID.get('confused'))
})
