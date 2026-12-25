import { expect, it } from 'vitest'
import { RecentCache } from './cache.js'

function open() {
  const dropped: number[] = []
  let created = 0

  return {
    cache: new RecentCache<number>((value) => dropped.push(value)),
    dropped,
    create: () => ++created,
  }
}

it('creates each entry once', () => {
  const { cache, create } = open()

  expect(cache.get('a', create, 0)).toBe(1)
  expect(cache.get('b', create, 1)).toBe(2)
  expect(cache.get('a', create, 90_000)).toBe(1)
})

it('drops entries without recent use once there are many', () => {
  const { cache, dropped, create } = open()

  for (let i = 0; i < 8; i++) {
    cache.get(`old ${i}`, create, 0)
  }

  // Everything on screen stays, however many entries that takes.
  for (let i = 0; i < 8; i++) {
    cache.get(`new ${i}`, create, 1000)
  }

  expect(dropped).toEqual([])
  cache.get('old 2', create, 11_500)
  cache.get('last', create, 11_600)
  expect(dropped).toHaveLength(15)
  expect(dropped).not.toContain(3)
  expect(cache.get('old 2', create, 11_700)).toBe(3)
  expect(cache.get('old 0', create, 11_700)).toBe(18)
})
