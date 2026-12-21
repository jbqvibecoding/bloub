import type { ReactNode } from 'react'
import { renderToReadableStream } from 'react-dom/server'
import { afterEach, expect, it, vi } from 'vitest'
import { BloubBot } from './BloubBot'
import { PlushBot } from './PlushBot'

async function markup(avatar: ReactNode) {
  const stream = await renderToReadableStream(avatar)

  return new Response(stream).text()
}

afterEach(() => {
  vi.restoreAllMocks()
})

it.each([
  ['burst particles', () => <BloubBot state="burst" frozenAt={0.58} />],
  ['thinking dots', () => <BloubBot state="thinking" frozenAt={0.12} />],
  ['small tinted face', () => <PlushBot size={20} shape="ghost" assetBase="/avatars/" frozenAt={0} />],
  ['blinking eyelids', () => <PlushBot character="nexo" assetBase="/avatars/" frozenAt={1.44} />],
  [
    'scaled eyes',
    () => (
      <PlushBot character="fred" expression="sleepy" eyeScale={1.3} assetBase="/avatars/" frozenAt={0.35} />
    ),
  ],
  [
    'plush dots',
    () => <PlushBot character="vita" state="thinking" assetBase="/avatars/" frozenAt={0.17} />,
  ],
] as const)('keeps %s markup stable across math implementations', async (_, renderAvatar) => {
  const avatar = renderAvatar()
  const html = await markup(avatar)

  // Node and browsers can differ in the last bit of a transcendental function.
  const { sin, cos, hypot } = Math
  vi.spyOn(Math, 'sin').mockImplementation((x) => sin(x) * (1 + Number.EPSILON))
  vi.spyOn(Math, 'cos').mockImplementation((x) => cos(x) * (1 - Number.EPSILON))
  vi.spyOn(Math, 'hypot').mockImplementation((...args) => hypot(...args) * (1 + Number.EPSILON))

  expect(await markup(avatar)).toBe(html)
})
