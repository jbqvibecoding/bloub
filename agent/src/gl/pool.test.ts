import { expect, it, vi } from 'vitest'
import { RendererPool } from './pool.js'

function createRenderer() {
  return {
    lost: false,
    dispose: vi.fn(),
  }
}

it('shares one renderer until it is released', () => {
  const create = vi.fn(createRenderer)
  const pool = new RendererPool(create)
  const first = pool.get(0)
  expect(pool.get(16)).toBe(first)
  expect(create).toHaveBeenCalledOnce()

  pool.release()
  expect(first!.dispose).toHaveBeenCalledOnce()
  expect(pool.get(32)).not.toBe(first)
})

it('replaces a lost renderer and waits longer every time', () => {
  const create = vi.fn(createRenderer)
  const pool = new RendererPool(create)
  let now = 0

  for (const wait of [1000, 4000, 16_000]) {
    const renderer = pool.get(now)!
    renderer.lost = true
    expect(pool.get(now + 100)).toBeNull()
    expect(pool.delay(now + 100)).toBe(wait)
    expect(renderer.dispose).toHaveBeenCalledOnce()
    expect(pool.get(now + 99 + wait)).toBeNull()
    now += 100 + wait
    expect(pool.get(now)).not.toBeNull()
  }

  // After a long time without trouble, the next loss is a new story.
  pool.get(now)!.lost = true
  now += 700_000
  expect(pool.get(now)).toBeNull()
  expect(pool.get(now + 1000)).not.toBeNull()
})

it('asks a browser that refuses WebGL 2 every half a minute', () => {
  const create = vi.fn((): ReturnType<typeof createRenderer> | null => null)
  const pool = new RendererPool(create)

  for (let now = 0; now < 90_000; now += 100) {
    expect(pool.get(now)).toBeNull()
  }

  expect(create).toHaveBeenCalledTimes(3)
  expect(pool.delay(80_000)).toBe(10_000)

  // Chromium blocks a page for a while after repeated crashes.
  create.mockImplementation(createRenderer)
  expect(pool.get(90_000)).not.toBeNull()
  expect(pool.delay(90_100)).toBe(0)
})
