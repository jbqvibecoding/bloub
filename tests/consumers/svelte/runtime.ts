import assert from 'node:assert/strict'
import { render } from 'svelte/server'
import { BloubBot, BotEngine, POSES, STATES } from '@meowsora/bloub-svelte'
import { PlushBot, PLUSH_STATES } from '@meowsora/bloub-svelte/plush'

for (const { id } of STATES) {
  const frozenAt = POSES[id]
  const props = { state: id, frozenAt, ariaLabel: 'Quotes " & <script>' }
  const { body } = render(BloubBot, { props })

  assert(body.includes('<svg'))
  assert(body.includes(new BotEngine(100, id).sample(frozenAt).bodyPath), `Incorrect pose for ${id}`)
  assert(!body.includes('<script>'))
}

for (const state of PLUSH_STATES) {
  const props = { state, character: 'nexo', assetBase: '/img/' } as const
  const { body } = render(PlushBot, { props })
  assert(body.includes('href="/img/nexo-body.webp"'), `Missing texture for ${state}`)
}

const placeholder = render(PlushBot, { props: { character: 'vita' } })
assert(!placeholder.body.includes('file:'))
assert(!placeholder.body.includes('<image'))
