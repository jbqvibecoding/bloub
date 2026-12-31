import { resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { rolldown } from 'rolldown'
import type { AgentArtStyle } from '../src/styles.js'
import type { StudioPage } from './studio-page.js'

/** Bundle the functions of `studio-page.ts` for the browser. */
async function bundlePage() {
  const bundle = await rolldown({
    input: resolve(import.meta.dirname, 'studio-page.ts'),
    platform: 'browser',
    resolve: {
      extensionAlias: {
        '.js': ['.ts', '.js'],
      },
    },
  })
  const { output } = await bundle.generate({
    format: 'iife',
  })
  await bundle.close()

  return output[0].code
}

/** Open a page in Chrome that draws the character. Dispose of the result to close it. */
async function openStudio() {
  const content = await bundlePage()
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--enable-unsafe-swiftshader'],
  })
  const page = await browser.newPage({
    deviceScaleFactor: 2,
  })
  await page.addScriptTag({
    content,
  })

  /** Call one of the functions of the page. */
  function call<K extends keyof StudioPage>(name: K, ...values: Parameters<StudioPage[K]>) {
    return page.evaluate(
      ([method, list]) => {
        const studio = window as never as Record<string, (...input: unknown[]) => unknown>

        return studio[method]!(...list)
      },
      [name, values] as [string, unknown[]],
    ) as Promise<Awaited<ReturnType<StudioPage[K]>>>
  }

  function photograph(id: string) {
    return page.locator(`#${id}`).screenshot({
      type: 'jpeg',
      quality: 86,
    })
  }

  /** Photograph the list of art styles as JPEG. */
  async function photographPicker(artStyle: AgentArtStyle) {
    await call('showPicker', 'picker', artStyle)

    return photograph('picker')
  }

  /** Photograph the drawing pad with a drawing as JPEG. */
  async function photographPad(doodle: string, artStyle: AgentArtStyle) {
    await call('showPad', 'pad', doodle, artStyle)

    return photograph('pad')
  }

  return {
    call,
    photographPicker,
    photographPad,
    [Symbol.asyncDispose]: () => browser.close(),
  }
}

export { openStudio }
