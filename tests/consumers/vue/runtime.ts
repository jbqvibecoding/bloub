import assert from 'node:assert/strict'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { BloubBot, BotEngine, defaultCycle } from '@meowsora/bloub-vue'
import type { BloubBotProps } from '@meowsora/bloub-vue'
import { PLUSH_CHARACTERS, PlushBot } from '@meowsora/bloub-vue/plush'
import type { PlushBotProps } from '@meowsora/bloub-vue/plush'

const base = '/nested/images/'
const flat: BloubBotProps = { cycle: defaultCycle().blocks, expression: 'curious', frozenAt: 0 }
const plush: PlushBotProps = { shape: 'ghost', color: 'blue', state: 'thinking' }

const html = await renderToString(
  createSSRApp(() =>
    h('div', [
      h(BloubBot, { state: 'thinking', frozenAt: 1 }),
      h(BloubBot, flat),
      h(PlushBot, plush),
      h(PlushBot, { character: 'nexo' }),
      ...PLUSH_CHARACTERS.map(({ id }) => h(PlushBot, { character: id, assetBase: base, frozenAt: 0 })),
    ]),
  ),
)

assert(html.includes(new BotEngine(100, 'thinking').sample(1).bodyPath), 'Missing thinking pose')
assert(!html.includes('file:'), 'Local file URL in server markup')

for (const { body } of PLUSH_CHARACTERS) {
  assert(html.includes(base + body), `Missing hosted texture ${body}`)
}

const template = await renderToString(
  createSSRApp({
    components: {
      BloubBot,
      PlushBot,
    },
    template: `
    <div>
      <BloubBot :frozen-at="0.5" color="purple">
        <template #layer="{ ink, time }">
          <circle :fill="ink()" :r="time()" />
        </template>
      </BloubBot>
      <PlushBot character="nexo" asset-base="/hosted/" :eye-scale="0" />
    </div>
  `,
  }),
)

assert(template.includes('fill="#8b5cf6"'), 'Missing layer color')
assert(template.includes('r="0.5"'), 'Missing frozen time in the layer slot')
assert(template.includes('/hosted/nexo-body.webp'), 'Missing hosted texture')
assert(!template.includes('nexo-eye'), 'Zero eye scale should hide the eyes')
