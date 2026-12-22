import { expect, it, vi } from 'vitest'
import { loadImage } from './image'
import { hasBodyTint, tinted } from './tintImage'

vi.mock('./image', () => ({ loadImage: vi.fn() }))

it('shares up to 32 tints and retries only the failed request', async () => {
  const failures: ((error: Error) => void)[] = []
  vi.mocked(loadImage).mockImplementation(() => new Promise((_, reject) => failures.push(reject)))

  const url = 'body.webp'
  const first = tinted(url, '#ABCDEF', 'body')
  expect(hasBodyTint(url, '#abcdef')).toBe(false)
  expect(tinted(url, '#abcdef', 'body')).toBe(first)
  expect(loadImage).toHaveBeenCalledOnce()
  expect(tinted(url, '#abcdef', 'ball')).not.toBe(first)

  for (let i = 0; i < 30; i++) {
    tinted(url, '#' + i.toString(16).padStart(6, '0'), 'body')
  }

  expect(tinted(url, '#abcdef', 'body')).toBe(first)
  tinted(url, '#ffffff', 'body')
  const second = tinted(url, '#abcdef', 'body')
  expect(second).not.toBe(first)

  failures[0]!(new Error('evicted'))
  await expect(first).rejects.toThrow('evicted')
  expect(tinted(url, '#abcdef', 'body')).toBe(second)

  failures.at(-1)!(new Error('current'))
  await expect(second).rejects.toThrow('current')
  expect(tinted(url, '#abcdef', 'body')).not.toBe(second)
})
