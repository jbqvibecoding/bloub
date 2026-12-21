import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite'
import { render } from 'svelte/server'
import { BloubBot } from '@meowsora/bloub-svelte'

const config = defineConfig({
  plugins: [
    svelte(),
    {
      name: 'server-avatar',
      transformIndexHtml: {
        order: 'pre',
        handler(html) {
          if (!html.includes('./src/flat.')) {
            return html
          }

          const { body } = render(BloubBot, { props: { size: 48, frozenAt: 0 } })
          return html.replace('<body>', () => `<body><div id="server">${body}</div>`)
        },
      },
    },
  ],
})

export default config
