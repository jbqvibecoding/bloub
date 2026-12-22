import assert from 'node:assert/strict'
import type { ReactNode } from 'react'
import * as server from 'react-dom/server'
import { BloubBot, BotEngine, EXPRESSIONS, defaultCycle } from '@meowsora/bloub-react'
import { PLUSH_CHARACTERS, PLUSH_SHAPES, PlushBot } from '@meowsora/bloub-react/plush'
import type { PlushState } from '@meowsora/bloub-react/plush'

async function renderAvatar(avatar: ReactNode) {
  // React DOM added Web Streams to the Node entry in 19.2.
  const html =
    typeof server.renderToReadableStream === 'function'
      ? await new Response(await server.renderToReadableStream(avatar)).text()
      : server.renderToString(avatar)

  assert(html.includes('<svg'), 'Missing server avatar')
  assert(html.includes('role="img"'), 'Missing avatar role')
  assert(!html.includes('file:'), 'Local file URL in server markup')

  return html
}

assert(new BotEngine().sample(0).bodyPath, 'The installed engine returned an empty frame')

const cycle = [{ state: 'orbit', duration: 3 }, ...defaultCycle().blocks] as const
const face = { ...EXPRESSIONS[0]!, id: 'my-face' }
const state: PlushState = 'wink'

await renderAvatar(<BloubBot cycle={cycle} expression={face} frozenAt={1} />)
await renderAvatar(<PlushBot shape="ghost" expression="happy" color="blue" size={20} frozenAt={0} />)
await renderAvatar(<PlushBot shape={PLUSH_SHAPES[0]!} color="#3b93f0" state={state} transition="pop" />)

const base = '/nested/images/'
for (const { id, body } of PLUSH_CHARACTERS) {
  await renderAvatar(<PlushBot character={id} frozenAt={1} />)
  const html = await renderAvatar(<PlushBot character={id} size={32} frozenAt={0} assetBase={base} />)
  const urls = Array.from(html.matchAll(/href="([^"]+\.webp)"/g), (match) => match[1])

  assert(urls.includes(base + body), `Missing hosted texture for ${id}`)
  assert(
    urls.every((url) => url.startsWith(base)),
    `Incorrect hosted URLs for ${id}`,
  )
}

const flat = await renderAvatar(<BloubBot shape="hexagon" state="notify" />)
const hosted = await renderAvatar(<PlushBot character="nexo" state="notify" assetBase="/images/" />)

for (const html of [flat, hosted]) {
  assert(html.includes('<circle'), 'Missing notification badge')
  assert.doesNotMatch(html, /c[xy]="-?\d+\.\d{3}/, 'Expected stable notification coordinates for hydration')
}

assert(hosted.includes('/images/nexo-body.webp'), 'Missing public plush URL')
