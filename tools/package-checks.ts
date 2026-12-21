import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, readdirSync, readFileSync, realpathSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import pkg from '../package.json' with { type: 'json' }
import { checkBundledImages, images } from './assets.ts'
import type { Consumer } from './consumers.ts'
import type { Archive } from './publish.ts'

interface Tarball extends Archive {
  files: { path: string }[]
  manifest: {
    license: string
    dependencies?: Record<string, string>
    peerDependencies?: Record<string, string>
  }
}

const root = resolve(import.meta.dirname, '..')

/** Verify the published entry points, dependencies and files before installation. */
function checkArchive(tarballs: Tarball[], id: string, peers: string[] = []) {
  const tarball = tarballs.find((item) => item.name === id)
  assert(tarball, `Missing archive for ${id}`)
  const { filename, manifest, files, version } = tarball
  execFileSync('publint', [filename, '--strict'], { cwd: root, stdio: 'inherit' })
  execFileSync('attw', ['--profile', 'esm-only', filename], { cwd: root, stdio: 'inherit' })

  const core = id === '@meowsora/bloub-core'
  const adapter = !core && id !== '@meowsora/bloub-plush'
  const deps = core ? [] : ['@meowsora/bloub-core']
  if (adapter) {
    deps.push('@meowsora/bloub-plush')
  }

  assert.equal(version, pkg.version)
  assert.equal(manifest.license, core ? 'MIT' : 'MIT AND PolyForm-Noncommercial-1.0.0')
  assert.deepEqual(manifest.dependencies ?? {}, Object.fromEntries(deps.map((dep) => [dep, version])))
  assert.deepEqual(new Set(Object.keys(manifest.peerDependencies ?? {})), new Set(peers))
  const paths = files.map((file) => file.path)
  assert(paths.includes('README.md'), `Missing README for ${id}`)
  assert.deepEqual(
    paths.filter((path) => path.endsWith('.webp')).sort(),
    adapter ? images.map((image) => 'dist/plush/assets/' + image) : [],
  )
  return tarball
}

function checkPackage(installed: string, tarball: Tarball, clientModules: string[] = []) {
  for (const file of ['LICENSE', 'LICENSE-PLUSH.md']) {
    assert.deepEqual(readFileSync(join(installed, file)), readFileSync(join(root, file)), file)
  }

  const clients = tarball.files
    .map((file) => file.path)
    .filter(
      (path) =>
        path.endsWith('.js') && /^['"]use client['"]/.test(readFileSync(join(installed, path), 'utf8')),
    )
    .sort()

  assert.deepEqual(clients, [...clientModules].sort())
}

async function checkInstalledImages(installed: string) {
  const plush = join(installed, 'dist/plush')
  const { ASSET_URLS } = await import(pathToFileURL(join(plush, 'assets.js')).href)
  assert.deepEqual(Object.keys(ASSET_URLS).sort(), images)

  for (const file of images) {
    const expected = pathToFileURL(realpathSync(join(plush, 'assets', file)))
    assert.equal(ASSET_URLS[file], expected.href, `Incorrect installed URL for ${file}`)
  }
}

// Load just the files served by a static host, without npm package resolution.
async function checkBrowserEntries(installed: string, browser: string) {
  cpSync(join(installed, 'dist'), browser, { recursive: true })

  const flat = await import(pathToFileURL(join(browser, 'browser.js')).href)
  assert.equal(typeof flat.createAvatars, 'function')
  assert(flat.BloubBot.renderToString().includes('<mask'))

  const entry = join(browser, 'plush/browser.js')
  const plush = await import(pathToFileURL(entry).href)
  const markup = plush.PlushBot.renderToString({ character: 'nexo', assetBase: '/avatars/' })
  assert(markup.includes('/avatars/nexo-body.webp'))

  const code = readFileSync(entry, 'utf8')
  for (const image of images) {
    assert(code.includes('./assets/' + image), `Missing browser URL for ${image}`)
  }
}

/** Check the adapter and shared packages resolved by the isolated consumer. */
async function checkInstalled(consumer: string, config: Consumer, adapter: Tarball, shared: Tarball[]) {
  const installed = realpathSync(join(consumer, 'node_modules', adapter.name))
  const require = createRequire(join(installed, 'package.json'))

  checkPackage(installed, adapter, config.clientModules)
  for (const dependency of shared) {
    checkPackage(resolve(require.resolve(dependency.name), '../..'), dependency)
  }

  await checkInstalledImages(installed)
  if (config.standaloneBrowser) {
    await checkBrowserEntries(installed, join(dirname(consumer), 'browser'))
  }
}

/** Check the assets included in a single production bundle. */
function checkBundle(consumer: string, entry: 'flat' | 'plush') {
  const folder = join(consumer, 'dist/assets')
  const files = readdirSync(folder)
  const scripts = files.filter((file) => file.endsWith('.js'))
  const bundled = files.filter((file) => file.endsWith('.webp'))
  assert(scripts.length > 0, `No JavaScript emitted for ${entry}`)

  const code = scripts.map((file) => readFileSync(join(folder, file), 'utf8')).join('\n')
  if (entry === 'flat') {
    assert.equal(bundled.length, 0, 'Flat entry pulls in images')
    assert(!/\.webp|plush|data:image/i.test(code), 'Flat entry pulls in plush code or images')
    return
  }

  checkBundledImages(files)
  const urls = Array.from(code.matchAll(/["'`]\/assets\/([^"'`/]+\.webp)["'`]/g), (match) => match[1])
  assert.deepEqual(new Set(urls), new Set(bundled), 'Browser asset URLs must match the emitted WebP files')
}

export { checkArchive, checkInstalled, checkBundle }
export type { Tarball }
