import { resolve } from 'node:path'
import { createContext, runInContext } from 'node:vm'
import { rolldown } from 'rolldown'
import { expect, it } from 'vitest'

/** Bundle the page the way `tools/build.ts` does, so unused code is gone. */
async function bundlePage() {
  const bundle = await rolldown({
    input: resolve(import.meta.dirname, 'main.ts'),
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

it('starts in system web views without Object.hasOwn and Array.prototype.at', async () => {
  const page = createContext({
    document: {
      getElementById() {
        throw new Error('Every module has loaded.')
      },
    },
  })
  runInContext('delete Object.hasOwn; delete Array.prototype.at', page)
  const script = await bundlePage()

  expect(() => runInContext(script, page)).toThrow('Every module has loaded.')
  expect(
    runInContext(
      `[
        Object.hasOwn({ blue: 1 }, 'blue'),
        Object.hasOwn({ blue: 1 }, 'toString'),
        ['a', 'b'].at(-1),
        ['a', 'b'].at(0),
      ].join()`,
      page,
    ),
  ).toBe('true,false,b,a')
})
