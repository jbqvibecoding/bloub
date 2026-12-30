import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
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
  'native/flutter/assets',
]

/** Credits and licenses that every copy of the code carries. */
const notices = `/*!\n${readFileSync(resolve(root, 'THIRD_PARTY_NOTICES.md'), 'utf8').trim()}\n*/`

/** Parts of the paths of the code that they are about. */
const credited = ['/doodle/', '/mp4-muxer/']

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
      postBanner: ({ moduleIds }) =>
        moduleIds.some((id) => credited.some((part) => id.includes(part))) ? notices : '',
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

    const html = page.replace(tag, () => `<script>\n${notices}\n${script}</script>`)

    for (const folder of [output, ...embeds.map((path) => resolve(root, path))]) {
      mkdirSync(folder, {
        recursive: true,
      })
      writeFileSync(resolve(folder, 'agent-avatar.html'), html)
    }

    // React Native bundles scripts more reliably than HTML files.
    writeFileSync(
      resolve(root, 'native/react-native/src/page.ts'),
      `const PAGE = ${JSON.stringify(html)}\n\nexport { PAGE }\n`,
    )
  } finally {
    await bundle.close()
  }
}

/** Bundle the companion and the tray icon for the main process of an Electron app. */
async function buildElectron() {
  // The page has a script of its own, and Electron loads sandboxed preload scripts as CommonJS.
  const entries = [
    ['electron.ts', 'electron.js', 'es'],
    ['electron-preload.ts', 'electron-preload.cjs', 'cjs'],
  ] as const

  for (const [source, file, format] of entries) {
    const bundle = await rolldown({
      ...shared,
      platform: 'node',
      input: resolve(root, 'src', source),
      external: ['electron'],
    })

    try {
      await bundle.write({
        file: resolve(output, file),
        format,
      })
    } finally {
      await bundle.close()
    }
  }

  for (const folder of [
    'native/apple/Sources/AgentAvatar/Resources',
    'native/windows/AgentAvatar/Assets',
  ]) {
    cpSync(resolve(root, folder), resolve(output, 'tray'), {
      recursive: true,
      filter: (path) => !path.endsWith('.html'),
    })
  }
}

/** Write the declarations. Apps do not install the bundled core package, so none may import it. */
function buildTypes() {
  execFileSync('tsc', ['-p', 'tsconfig.lib.json'], {
    cwd: root,
    stdio: 'inherit',
  })
  const folder = resolve(output, 'types')

  for (const file of readdirSync(folder, { recursive: true, encoding: 'utf8' })) {
    if (file.endsWith('.d.ts') && readFileSync(resolve(folder, file), 'utf8').includes('@meowsora/')) {
      throw new Error(`dist/types/${file} imports a type that apps cannot resolve.`)
    }
  }
}

rmSync(output, {
  recursive: true,
  force: true,
})
mkdirSync(output, {
  recursive: true,
})
cpSync(resolve(root, 'THIRD_PARTY_NOTICES.md'), resolve(output, 'THIRD_PARTY_NOTICES.md'))
await Promise.all([buildModules(), buildEmbed(), buildElectron()])
buildTypes()
