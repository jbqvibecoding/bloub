import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { encodePng } from './png.ts'
import { openStudio } from './studio.ts'
import type { Framing } from '../src/flat.js'
import type { Look, Still, VectorStill } from './studio-page.js'

const root = resolve(import.meta.dirname, '..')

const MENU_BAR = resolve(root, 'native/apple/Sources/AgentAvatar/Resources')

const TRAY = resolve(root, 'native/windows/AgentAvatar/Assets')

const ANDROID = resolve(root, 'native/android/src/main/res')

const APP = resolve(root, 'icons')

/** Large eyes and a thick antenna for images that are only a few millimeters wide. */
const TINY = {
  eyes: 1.4,
  wires: 1.3,
  peek: 1,
}

/** Two eyes and the material around them, which fills the whole icon. Any system mask fits. */
const FACE: Framing = { x: -0.72, y: -0.66, size: 1.44 }

/** The outline lies outside of the picture. This one leaves no gaps in the corners. */
const FACE_SHAPE = 'round'

const FACE_OPTICS = {
  eyes: 1.22,
  wires: 1.2,
}

/** The same face with room for the edges that Android launchers cut off. */
const LAYER: Framing = { x: -1.08, y: -1.02, size: 2.16 }

/** The whole character inside the safe zone of an Android launcher icon. */
const SAFE: Framing = { x: -2.35, y: -2.7, size: 4.7 }

/** The whole character on its own. */
const WHOLE_OPTICS = {
  eyes: 1.1,
  wires: 1.08,
}

// For example `pnpm icons coral --shape ghost --material clay --art-style comic`. The option `--doodle`
// takes the text of a drawing instead of a shape.
const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    shape: {
      type: 'string',
      default: 'round',
    },
    material: {
      type: 'string',
      default: 'fur',
    },
    'art-style': {
      type: 'string',
      default: 'original',
    },
    doodle: {
      type: 'string',
    },
  },
})

function write(path: string, data: string | Uint8Array) {
  mkdirSync(dirname(path), {
    recursive: true,
  })
  writeFileSync(path, data)
}

/** Pack PNG images into a Windows icon. Windows expects them with full color. */
function encodeIco(images: readonly { size: number; png: Buffer }[]) {
  const header = Buffer.alloc(6 + images.length * 16)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(images.length, 4)
  let offset = header.length

  for (const [i, { size, png }] of images.entries()) {
    const entry = 6 + i * 16

    // One byte per side. Zero stands for 256.
    header.writeUInt8(size % 256, entry)
    header.writeUInt8(size % 256, entry + 1)
    header.writeUInt16LE(1, entry + 4)
    header.writeUInt16LE(32, entry + 6)
    header.writeUInt32LE(png.length, entry + 8)
    header.writeUInt32LE(offset, entry + 12)
    offset += png.length
  }

  return Buffer.concat([header, ...images.map(({ png }) => png)])
}

/** Pack PNG images into a macOS icon. Each type names one size and pixel density. */
function encodeIcns(images: readonly { type: string; png: Buffer }[]) {
  const chunks = images.map(({ type, png }) => {
    const head = Buffer.alloc(8)
    head.write(type, 'latin1')
    head.writeUInt32BE(png.length + 8, 4)

    return Buffer.concat([head, png])
  })
  const body = Buffer.concat(chunks)
  const head = Buffer.alloc(8)
  head.write('icns', 'latin1')
  head.writeUInt32BE(body.length + 8, 4)

  return Buffer.concat([head, body])
}

await using studio = await openStudio()
const { states } = await studio.call('getConstants')
const { look, full, peek, drawn, backdrop, night, tinted } = await studio.call(
  'createLook',
  positionals[0],
  values.shape,
  values.material,
  values['art-style'],
  values.doodle,
)

/** App icons show the face up close, or all of a drawing, because people know it by its shape. */
const portrait: Partial<Still> = drawn
  ? { framing: drawn, optics: WHOLE_OPTICS, shadow: true }
  : { shape: FACE_SHAPE, framing: FACE, optics: FACE_OPTICS }

/** Launchers cut off the outer sixth of a layer on each side. */
const layer: Framing | null = drawn && {
  x: drawn.x - drawn.size / 4,
  y: drawn.y - drawn.size / 4,
  size: drawn.size * 1.5,
}

async function draw(options: Omit<Still, keyof Look> & Partial<Look>) {
  const still: Still = { ...look, ...options }
  const data = Buffer.from(await studio.call('drawStill', still), 'base64')

  // Long fur hides that an image has only 256 colors. Smoother looks would show steps.
  const isRough = still.finish !== 'material' || (still.material === 'fur' && still.artStyle === 'original')

  return still.type ? data : encodePng(data, still.size, isRough)
}

function drawVector(still: Omit<VectorStill, keyof Look>) {
  return studio.call('drawVector', { ...look, ...still })
}

// Menu bar images on macOS. The system recolors them and picks the density.
for (const state of states) {
  for (const [suffix, size] of [
    ['', 18],
    ['@2x', 36],
  ] as const) {
    const png = await draw({
      state,
      framing: peek,
      optics: TINY,
      size,
      finish: 'mono',
    })
    write(resolve(MENU_BAR, `menubar-${state}${suffix}.png`), png)
  }
}

// Notification area icons on Windows, at every scale from 100 to 250 percent.
for (const state of states) {
  const images = []

  for (const size of [16, 20, 24, 32, 40]) {
    images.push({
      size,
      png: await draw({
        state,
        framing: peek,
        optics: TINY,
        size,
        finish: 'flat',
        type: 'image/png',
      }),
    })
  }

  write(resolve(TRAY, `tray-${state}.ico`), encodeIco(images))
}

// Status bar icons on Android
for (const state of states) {
  write(
    resolve(ANDROID, `drawable/ic_stat_agent_${state}.xml`),
    await drawVector({ state, framing: peek, optics: TINY, size: 24 }),
  )
}

// Adaptive launcher icon on Android. The launcher can shift the eyes against the coat, or a drawing against
// its background.
for (const name of ['background', 'foreground'] as const) {
  const isBack = name === 'background'
  write(
    resolve(ANDROID, `drawable-nodpi/agent_launcher_${name}.webp`),
    await draw({
      state: 'idle',
      optics: FACE_OPTICS,
      finish: 'material',
      size: 432,
      type: 'image/webp',
      ...portrait,
      framing: layer ?? LAYER,
      part: drawn ? (isBack ? 'none' : undefined) : isBack ? 'coat' : 'eyes',
      ...(isBack && { background: backdrop }),
    }),
  )
}

write(
  resolve(ANDROID, 'drawable/agent_launcher_monochrome.xml'),
  await drawVector({ state: 'idle', framing: layer ?? SAFE, optics: { eyes: 1.4, wires: 1.4 }, size: 108 }),
)
write(
  resolve(ANDROID, 'mipmap-anydpi-v26/agent_launcher.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<!-- Generated by pnpm icons. -->
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
  <background android:drawable="@drawable/agent_launcher_background" />
  <foreground android:drawable="@drawable/agent_launcher_foreground" />
  <monochrome android:drawable="@drawable/agent_launcher_monochrome" />
</adaptive-icon>
`,
)

/** Draw the app icon at one size. The eyes need more room when it is tiny. */
function drawIcon(size: number, options: Partial<Still>) {
  return draw({
    state: 'idle',
    framing: FACE,
    optics: FACE_OPTICS,
    background: backdrop,
    finish: 'material',
    size,
    ...portrait,
    ...(size < 48 && { optics: { eyes: 1.5, wires: 1 } }),
    ...options,
  })
}

// Windows app icon
const windows = []

for (const size of [16, 24, 32, 48, 64, 256]) {
  windows.push({
    size,
    png: await drawIcon(size, { tile: 'windows', type: 'image/png' }),
  })
}

write(resolve(APP, 'AppIcon.ico'), encodeIco(windows))

// macOS app icon, both as one file and for an Xcode asset catalog
const catalog = resolve(APP, 'AppIcon.appiconset')
const mac = new Map<number, Buffer>()

for (const size of [16, 32, 64, 128, 256, 512, 1024]) {
  const png = await drawIcon(size, { tile: 'mac' })
  mac.set(size, png)
  write(resolve(catalog, `mac-${size}.png`), png)
}

const MAC_TYPES = {
  icp4: 16,
  icp5: 32,
  ic11: 32,
  ic12: 64,
  ic07: 128,
  ic13: 256,
  ic14: 512,
  ic10: 1024,
}
write(
  resolve(APP, 'AppIcon.icns'),
  encodeIcns(Object.entries(MAC_TYPES).map(([type, size]) => ({ type, png: mac.get(size)! }))),
)

// iOS app icon. The system rounds the corners and tints the gray version.
write(resolve(catalog, 'ios.png'), await drawIcon(1024, {}))
write(resolve(catalog, 'ios-dark.png'), await drawIcon(1024, night))
write(resolve(catalog, 'ios-tinted.png'), await drawIcon(1024, tinted))

const appearances = ['ios.png', 'ios-dark.png', 'ios-tinted.png'].map((filename, i) => ({
  filename,
  idiom: 'universal',
  platform: 'ios',
  size: '1024x1024',
  ...(i > 0 && { appearances: [{ appearance: 'luminosity', value: ['dark', 'tinted'][i - 1] }] }),
}))
const densities = [16, 32, 128, 256, 512].flatMap((size) =>
  [1, 2].map((scale) => ({
    filename: `mac-${size * scale}.png`,
    idiom: 'mac',
    scale: `${scale}x`,
    size: `${size}x${size}`,
  })),
)
write(
  resolve(catalog, 'Contents.json'),
  JSON.stringify(
    { images: [...appearances, ...densities], info: { author: 'xcode', version: 1 } },
    null,
    2,
  ) + '\n',
)

// Stills for widgets, notifications, Live Activities and long lists
for (const state of states) {
  write(
    resolve(APP, `stills/${state}.png`),
    await draw({
      state,
      framing: full,
      optics: WHOLE_OPTICS,
      finish: 'material',
      size: 256,
      shadow: true,
    }),
  )
}
