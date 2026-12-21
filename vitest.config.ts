import { fileURLToPath } from 'node:url'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vitest/config'

const serverTests = ['tests/integration/rendering.test.ts']

const config = defineConfig({
  plugins: [svelte({ configFile: false })],
  resolve: {
    tsconfigPaths: true,
    // Vite applies tsconfig paths to TypeScript importers, but not to .svelte files.
    alias: {
      '#textures': fileURLToPath(new URL('./packages/plush/src/assets.js', import.meta.url)),
      '@meowsora/bloub-core/dom': fileURLToPath(
        new URL('./packages/core/src/dom/index.ts', import.meta.url),
      ),
      '@meowsora/bloub-core/runtime': fileURLToPath(
        new URL('./packages/core/src/runtime/index.ts', import.meta.url),
      ),
      '@meowsora/bloub-plush/dom': fileURLToPath(new URL('./packages/plush/src/dom.ts', import.meta.url)),
    },
  },
  test: {
    projects: [
      {
        extends: true,
        resolve: {
          alias: {
            '#svg-root': fileURLToPath(
              new URL('./packages/svelte/src/components/root.server.ts', import.meta.url),
            ),
          },
        },
        test: {
          include: serverTests,
        },
      },
      {
        extends: true,
        resolve: {
          conditions: ['browser', 'development', 'module'],
          alias: {
            '#svg-root': fileURLToPath(
              new URL('./packages/svelte/src/components/root.client.ts', import.meta.url),
            ),
          },
        },
        test: {
          exclude: ['**/node_modules/**', ...serverTests],
        },
      },
    ],
    server: {
      deps: {
        inline: ['solid-js', '@solidjs/web', '@solidjs/signals', 'svelte'],
      },
    },
  },
})

export default config
