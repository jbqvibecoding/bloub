import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

/** An archive that passed the consumer tests. */
interface Archive {
  name: string
  version: string
  filename: string
  integrity: string
}

/** A retry can skip an existing version only if npm has the same bytes. */
async function needsPublish({ name, version, integrity }: Archive) {
  const url = `https://registry.npmjs.org/${encodeURIComponent(name)}/${version}`
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) })

  if (response.status === 404) {
    return true
  }

  assert(response.ok, `Failed to check ${name}@${version} (HTTP ${response.status})`)
  const published = await response.json()
  assert.equal(published.dist.integrity, integrity, `Conflicting archive for ${name}@${version}`)
  return false
}

if (import.meta.main) {
  const archives: Archive[] = JSON.parse(readFileSync('dist/packages/verified.json', 'utf8'))

  for (const archive of archives) {
    const { name, version, filename, integrity } = archive
    const digest = createHash('sha512').update(readFileSync(filename)).digest('base64')
    assert.equal('sha512-' + digest, integrity, `Archive changed after verification: ${name}`)

    if (await needsPublish(archive)) {
      const tag = version.includes('-') ? 'next' : 'latest'
      execFileSync('npm', ['publish', filename, '--tag', tag, '--access', 'public'], { stdio: 'inherit' })
    } else {
      console.log(`Already published ${name}@${version}`)
    }
  }
}

export { needsPublish }
export type { Archive }
