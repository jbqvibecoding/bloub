import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { openStudio } from './studio.ts'
import type { Framing } from '../src/flat.js'
import type { Look } from './studio-page.js'

const FOLDER = resolve(import.meta.dirname, '../docs')

/** The character without the room that symbols need around it. */
const FRAME: Framing = { x: -1.4, y: -1.69, size: 2.8 }

await using studio = await openStudio()
const { shapes, materials } = await studio.call('getConstants')

/** Draw one overview for the README. */
async function draw(file: string, looks: readonly (Look & { name: string })[]) {
  const samples = looks.map(({ name, ...look }) => ({
    name,
    still: {
      ...look,
      state: 'idle' as const,
      framing: FRAME,
      optics: { eyes: 1, wires: 1 },
      size: 256,
      finish: 'material' as const,
      shadow: true,
    },
  }))
  const image = await studio.call('drawSheet', samples, 6)
  writeFileSync(resolve(FOLDER, file), Buffer.from(image, 'base64'))
}

mkdirSync(FOLDER, {
  recursive: true,
})
await draw(
  'shapes.webp',
  shapes.map((shape) => ({ name: shape, coat: 'blue', shape, material: 'fur' })),
)
await draw(
  'materials.webp',
  materials.map((material) => ({ name: material, coat: 'blue', shape: 'round', material })),
)
