import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { openStudio } from './studio.ts'
import type { Framing } from '../src/flat.js'
import type { AgentArtStyle } from '../src/styles.js'
import type { Look } from './studio-page.js'

const FOLDER = resolve(import.meta.dirname, '../docs')

/** The character without the room that symbols need around it. */
const FRAME: Framing = { x: -1.4, y: -1.69, size: 2.8 }

/** A miniature stands on land that is wider than the character. */
const LAND: Framing = { x: -1.9, y: -1.9, size: 3.8 }

await using studio = await openStudio()
const { shapes, materials, artStyles } = await studio.call('getConstants')

/** Look of the pictures that show something else. */
const PLAIN: Look = {
  shape: 'round',
  material: 'fur',
  artStyle: 'original',
}

/** Choose the part of the picture that shows the character and its surroundings. */
async function getFraming(artStyle: AgentArtStyle) {
  if (artStyle === 'miniature') {
    return LAND
  }

  if (artStyles[artStyle].group !== 'more') {
    return FRAME
  }

  // The further styles put things around the character, such as houses or a flag.
  const { full } = await studio.call('createLook', undefined, PLAIN.shape, PLAIN.material, artStyle)
  return full
}

/** Draw one overview for the README. */
async function draw(
  file: string,
  looks: readonly (Partial<Look> & { name: string })[],
  columns = 6,
  size = 256,
) {
  const samples = await Promise.all(
    looks.map(async ({ name, ...look }) => ({
      name,
      still: {
        ...PLAIN,
        ...look,
        state: 'idle' as const,
        framing: await getFraming(look.artStyle ?? PLAIN.artStyle),
        optics: { eyes: 1, wires: 1 },
        size,
        finish: 'material' as const,
        shadow: true,
      },
    })),
  )
  const image = await studio.call('drawSheet', samples, columns)
  writeFileSync(resolve(FOLDER, file), Buffer.from(image, 'base64'))
}

mkdirSync(FOLDER, {
  recursive: true,
})
await draw(
  'shapes.webp',
  shapes.map((shape) => ({ name: shape, shape })),
)
await draw(
  'materials.webp',
  materials.map((material) => ({ name: material, material })),
)

for (const [group, columns] of [
  ['game', 8],
  ['general', 5],
  ['more', 8],
] as const) {
  const ids = (Object.keys(artStyles) as AgentArtStyle[]).filter((id) => artStyles[id].group === group)
  await draw(
    `art-styles-${group}.webp`,
    ids.map((artStyle) => ({ name: artStyle, artStyle })),
    columns,
    200,
  )
}

writeFileSync(resolve(FOLDER, 'style-picker.jpg'), await studio.photographPicker('neon'))
