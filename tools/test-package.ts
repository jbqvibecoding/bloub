import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempDisposableSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { chromium } from 'playwright-core'
import type { Browser } from 'playwright-core'
import pkg from '../package.json' with { type: 'json' }
import { images } from './assets.ts'
import { checkRendering } from './browser.ts'
import { consumers } from './consumers.ts'
import type { Consumer } from './consumers.ts'
import { checkArchive, checkInstalled, checkBundle } from './package-checks.ts'
import type { Tarball } from './package-checks.ts'

const root = resolve(import.meta.dirname, '..')
const target = selectConsumer(process.argv.slice(2))
const minimumReleaseAgeExclude = JSON.parse(
  execFileSync('pnpm', ['config', 'get', 'minimumReleaseAgeExclude', '--json'], { encoding: 'utf8' }) ||
    '[]',
)

function selectConsumer(args: string[]) {
  if (!args.length) {
    return
  }

  const consumer = consumers.find(({ framework }) => framework === args[0])
  if (!consumer || args.length !== 1) {
    const choices = consumers.map(({ framework }) => framework).join('|')
    console.error(`Usage: pnpm test:package [${choices}]`)
    process.exit(1)
  }

  return consumer
}

function run(cwd: string, command: string, ...args: string[]) {
  execFileSync(command, args, {
    cwd,
    stdio: 'inherit',
  })
}

function buildAndPack(target: Consumer | undefined, archives: string): Tarball[] {
  const filter = target ? `${target.packageName}...` : './packages/*'
  const selection = ['--filter', filter, '-r']

  run(root, 'pnpm', ...selection, 'run', 'build')
  rmSync(archives, { recursive: true, force: true })
  mkdirSync(archives, { recursive: true })

  const output = execFileSync(
    'pnpm',
    [...selection, 'pack', '--ignore-scripts', '--json', '--pack-destination', archives],
    { cwd: root, encoding: 'utf8' },
  )

  return JSON.parse(output)
}

function versions(names: string[]) {
  return Object.fromEntries(names.map((name) => [name, installedVersion(name)]))
}

function installedVersion(name: string): string {
  const path = join(root, 'node_modules', name, 'package.json')

  return JSON.parse(readFileSync(path, 'utf8')).version
}

function install(consumer: string, { peers, tools }: Consumer, adapter: Tarball, shared: Tarball[]) {
  const manifest = {
    private: true,
    packageManager: pkg.packageManager,
    type: 'module',
    dependencies: {
      [adapter.name]: `file:${adapter.filename}`,
      ...versions(peers),
    },
    devDependencies: versions(['typescript', 'vite', '@types/node', ...tools]),
  }
  const overrides = Object.fromEntries(shared.map((pkg) => [pkg.name, `file:${pkg.filename}`]))

  writeFileSync(join(consumer, 'package.json'), JSON.stringify(manifest))
  writeFileSync(
    join(consumer, 'pnpm-workspace.yaml'),
    JSON.stringify({ overrides, minimumReleaseAgeExclude }),
  )
  run(consumer, 'pnpm', 'install', '--ignore-scripts')
}

function checkTypesAndSSR(consumer: string, config: Consumer, fixture: string) {
  run(consumer, 'pnpm', 'exec', 'tsc', '--noEmit', 'false', '--outDir', 'compiled')
  run(consumer, 'pnpm', 'exec', 'tsc', '--module', 'Preserve')

  config.checkTypes?.(consumer, fixture)

  run(consumer, 'node', 'compiled/runtime.js')
}

function buildEntry(consumer: string, entry: 'flat' | 'plush', extension: Consumer['entry']) {
  const index = join(consumer, 'index.html')

  if (extension === 'html') {
    cpSync(join(consumer, `${entry}.html`), index)
  } else {
    const template = readFileSync(join(root, 'tests/consumers/index.html'), 'utf8')
    writeFileSync(index, template.replace('{{entry}}', `${entry}.${extension}`))
  }

  run(consumer, 'pnpm', 'exec', 'vite', 'build', '--logLevel', 'warn')
}

async function checkConsumer(config: Consumer, adapter: Tarball, shared: Tarball[], browser?: Browser) {
  const { framework } = config
  const fixture = join(root, 'tests/consumers', framework)
  const consumer = join(workspace.path, framework)

  cpSync(fixture, consumer, {
    recursive: true,
    filter: (path) => !['node_modules', 'dist'].includes(basename(path)),
  })
  install(consumer, config, adapter, shared)
  await checkInstalled(consumer, config, adapter, shared)
  checkTypesAndSSR(consumer, config, fixture)

  for (const entry of ['flat', 'plush'] as const) {
    buildEntry(consumer, entry, config.entry)
    checkBundle(consumer, entry)
    if (browser) {
      await checkRendering(browser, consumer, entry)
    }
  }

  // Vue's DefineComponent type parameters can change between patch releases.
  const vueRange = adapter.manifest.peerDependencies?.vue
  if (vueRange) {
    assert.match(vueRange, /^\^\d+\.\d+\.\d+$/)
    const minimum = vueRange.slice(1)
    console.log(`Checking types and SSR with Vue ${minimum}...`)
    run(consumer, 'pnpm', 'add', '--ignore-scripts', '--save-exact', `vue@${minimum}`)
    checkTypesAndSSR(consumer, config, fixture)
  }

  console.log(`Verified ${framework} entries and ${images.length} WebP images.`)
}

using workspace = mkdtempDisposableSync(join(tmpdir(), 'bloub-consumer-'))
const archives = target ? join(workspace.path, 'packages') : join(root, 'dist/packages')
const tarballs = buildAndPack(target, archives)
const shared = [
  checkArchive(tarballs, '@meowsora/bloub-core'),
  checkArchive(tarballs, '@meowsora/bloub-plush'),
]
const verified = [...shared]
const selected = target ? [target] : consumers
assert.equal(tarballs.length, shared.length + selected.length, 'Unexpected package count')

await using browser = process.env.BLOUB_BROWSER ? await chromium.launch({ channel: 'chrome' }) : undefined

for (const config of selected) {
  console.log(`Checking ${config.framework} consumer...`)
  const adapter = checkArchive(tarballs, config.packageName, config.peers)
  await checkConsumer(config, adapter, shared, browser)
  verified.push(adapter)
}

if (!target) {
  const manifest = verified.map(({ name, version, filename, integrity }) => ({
    name,
    version,
    filename,
    integrity,
  }))
  writeFileSync(join(archives, 'verified.json'), JSON.stringify(manifest))
}
