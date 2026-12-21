import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

/** Public package and build requirements for one isolated consumer. */
interface Consumer {
  framework: string
  packageName: string
  peers: string[]
  tools: string[]
  entry: 'html' | 'ts' | 'tsx'
  clientModules?: string[]
  standaloneBrowser?: boolean
  checkTypes?: (project: string, fixture: string) => void
}

// vue-tsc uses the fixture's TypeScript 6 compiler against the installed package.
function checkVueTypes(project: string, fixture: string) {
  execFileSync('pnpm', ['exec', 'vue-tsc', '-p', join(project, 'src')], {
    cwd: fixture,
    stdio: 'inherit',
  })
}

function checkSvelteTypes(project: string) {
  execFileSync('pnpm', ['exec', 'svelte-check', '--tsconfig', './src/tsconfig.json'], {
    cwd: project,
    stdio: 'inherit',
  })
}

/** Supported targets in package verification order. */
const consumers: Consumer[] = [
  {
    framework: 'vanilla',
    packageName: '@meowsora/bloub',
    peers: [],
    tools: [],
    entry: 'html',
    standaloneBrowser: true,
  },
  {
    framework: 'react',
    packageName: '@meowsora/bloub-react',
    peers: ['react'],
    tools: ['react-dom', '@types/react', '@types/react-dom'],
    entry: 'tsx',
    clientModules: ['dist/components/BloubBot.js', 'dist/components/PlushBot.js'],
  },
  {
    framework: 'vue',
    packageName: '@meowsora/bloub-vue',
    peers: ['vue'],
    tools: ['@vitejs/plugin-vue'],
    entry: 'ts',
    checkTypes: checkVueTypes,
  },
  {
    framework: 'solid',
    packageName: '@meowsora/bloub-solid',
    peers: ['solid-js', '@solidjs/web'],
    tools: ['@solidjs/vite-plugin'],
    entry: 'tsx',
  },
  {
    framework: 'svelte',
    packageName: '@meowsora/bloub-svelte',
    peers: ['svelte'],
    tools: ['@sveltejs/vite-plugin-svelte', '@sveltejs/ts-content-mapper', 'svelte-check'],
    entry: 'ts',
    checkTypes: checkSvelteTypes,
  },
]

export { consumers }
export type { Consumer }
