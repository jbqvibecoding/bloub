import assert from 'node:assert/strict'
import { BloubBot, BotEngine, defaultCycle } from '@meowsora/bloub'
import type { BloubBotProps } from '@meowsora/bloub'
import { PlushBot, PLUSH_CHARACTERS } from '@meowsora/bloub/plush'
import type { PlushBotProps } from '@meowsora/bloub/plush'

const props: BloubBotProps = {
  state: 'thinking',
  frozenAt: 0.25,
  ariaLabel: 'Quotes " & <script>',
}
const svg = BloubBot.renderToString(props)

assert(svg.includes(new BotEngine(100, 'thinking').sample(0.25).bodyPath))
assert(BloubBot.renderToString({ cycle: defaultCycle().blocks }).includes('<svg'))
assert(svg.includes('Quotes &quot; &amp; &lt;script&gt;'))
assert(!svg.includes('<script>'))

for (const { id, body } of PLUSH_CHARACTERS) {
  const preset: PlushBotProps = { character: id }
  const placeholder = PlushBot.renderToString(preset)
  const hosted = PlushBot.renderToString({ ...preset, assetBase: '/img/' })

  assert(!placeholder.includes('file:'))
  assert(!placeholder.includes('<image'))
  assert(hosted.includes(`href="/img/${body}"`))
  assert(!hosted.includes('onErrorCapture'))
}
