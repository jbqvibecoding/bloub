import solid from '@solidjs/vite-plugin'
import { defineConfig } from 'vite'
import { createComponent } from 'solid-js'
import { generateHydrationScript, renderToString } from '@solidjs/web'
import { BloubBot } from '@meowsora/bloub-solid'

const config = defineConfig({
  plugins: [
    solid(),
    {
      name: 'server-avatar',
      transformIndexHtml: {
        order: 'pre',
        handler(html) {
          if (!html.includes('./src/flat.')) {
            return html
          }

          const svg = renderToString(() => createComponent(BloubBot, { size: 48, frozenAt: 0 }))
          return html
            .replace('</head>', () => generateHydrationScript() + '</head>')
            .replace('<body>', () => `<body><div id="server">${svg}</div>`)
        },
      },
    },
  ],
})

export default config
