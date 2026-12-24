import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { rolldown } from 'rolldown'
import type { InputOptions } from 'rolldown'

const root = resolve(import.meta.dirname, '..')
const output = resolve(root, 'dist')

/** Folders of the native packages that ship the embed page. Git ignores the copies. */
const embeds = [
  'native/apple/Sources/AgentAvatar/Resources',
  'native/windows/AgentAvatar/Assets',
  'native/android/src/main/assets',
]

const shared = {
  platform: 'browser',
  resolve: {
    extensionAlias: {
      '.js': ['.ts', '.js'],
    },
  },
} satisfies InputOptions

/** Bundle the library for apps with their own build step and for direct use in a page. */
async function buildModules() {
  const bundle = await rolldown({
    ...shared,
    input: {
      'agent-avatar': resolve(root, 'src/index.ts'),
      define: resolve(root, 'src/define.ts'),
    },
  })

  try {
    await bundle.write({
      dir: output,
      format: 'es',
      minify: true,
      chunkFileNames: 'chunk-[hash].js',
    })
  } finally {
    await bundle.close()
  }
}

/** Inline the embed page into one file that a native app can load without a server. */
async function buildEmbed() {
  const bundle = await rolldown({
    ...shared,
    input: resolve(root, 'embed/main.ts'),
  })

  try {
    const { output: files } = await bundle.generate({
      format: 'iife',
      minify: true,
    })
    const script = files[0].code.trim().replaceAll('</script', '<\\/script')
    const page = readFileSync(resolve(root, 'embed/index.html'), 'utf8')
    const tag = '<script type="module" src="./main.ts"></script>'

    if (!page.includes(tag)) {
      throw new Error(`embed/index.html must contain ${tag}`)
    }

    const html = page.replace(tag, () => `<script>${script}</script>`)

    for (const folder of [output, ...embeds.map((path) => resolve(root, path))]) {
      mkdirSync(folder, {
        recursive: true,
      })
      writeFileSync(resolve(folder, 'agent-avatar.html'), html)
    }
  } finally {
    await bundle.close()
  }
}

rmSync(output, {
  recursive: true,
  force: true,
})
mkdirSync(output, {
  recursive: true,
})
await Promise.all([buildModules(), buildEmbed()])
execFileSync('tsc', ['-p', 'tsconfig.lib.json'], {
  cwd: root,
  stdio: 'inherit',
})
