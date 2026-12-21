import { afterEach, expect, it, vi } from 'vitest'
import { needsPublish } from './publish.ts'

const archive = {
  name: '@meowsora/bloub',
  version: '3.0.0',
  integrity: 'sha512-test',
  filename: 'bloub.tgz',
}

afterEach(() => {
  vi.unstubAllGlobals()
})

it('publishes missing versions and skips identical archives on retries', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(Response.json({ dist: { integrity: archive.integrity } })),
  )

  expect(await needsPublish(archive)).toBe(true)
  expect(await needsPublish(archive)).toBe(false)
})

it('stops on conflicting versions and registry errors', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(Response.json({ dist: { integrity: 'different' } }))
      .mockResolvedValueOnce(new Response(null, { status: 503 })),
  )

  await expect(needsPublish(archive)).rejects.toThrow('Conflicting archive')
  await expect(needsPublish(archive)).rejects.toThrow('HTTP 503')
})
