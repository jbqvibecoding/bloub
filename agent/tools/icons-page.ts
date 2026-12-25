import { COATS, createPalette, resolveCoat } from '../src/coats.js'
import { createFigure } from '../src/figure.js'
import { FULL, UNIT, drawFlat, framePeek, paintFlat } from '../src/flat.js'
import { FurRenderer } from '../src/gl/renderer.js'
import { createRamp, fit, parseHex, toHex, toLch } from '../src/ramp.js'
import { Rig } from '../src/rig.js'
import { STATE_IDS } from '../src/states.js'
import type { Coat } from '../src/coats.js'
import type { Framing } from '../src/flat.js'
import type { Optics } from '../src/rig.js'
import type { AgentState } from '../src/states.js'

/** One still image of the character. */
interface Still {
  state: AgentState
  coat: string | Coat
  framing: Framing
  optics: Optics
  /** Final width and height in pixels. */
  size: number
  finish: 'fur' | 'flat' | 'mono'
  shadow?: boolean
  /** Colors behind the character from top to bottom. */
  background?: readonly [string, string]
  /** Draw only the eyes, or everything except them. */
  part?: 'eyes' | 'coat'
  /** Drop the colors for a tinted icon. */
  gray?: boolean
  /** Cut out a rounded tile. macOS icons also need a margin and a shadow around it. */
  tile?: 'mac' | 'windows'
  /** Return compressed WebP, a PNG with full color, or bare pixels for the smaller encoder. */
  type?: 'image/webp' | 'image/png' | 'pixels'
}

type VectorStill = Pick<Still, 'state' | 'framing' | 'optics' | 'size'>

/** Colors of the app icon. */
interface IconColors {
  coat: Coat
  /** Color between the fibers at the top and the bottom. */
  backdrop: readonly [string, string]
  /** The same coat for the dark icon on iOS. */
  night: Coat
  nightBackdrop: readonly [string, string]
}

/** Functions that `icons.ts` calls in the browser. */
interface IconPage {
  constants: {
    states: readonly AgentState[]
    FULL: Framing
    PEEK: Framing
  }
  /** Derive all colors from a preset coat or a hex color. */
  createColors(coat: string): IconColors
  /** Return the image in Base64. */
  drawStill(still: Still): string
  /** Return an Android vector drawable. */
  drawVector(still: VectorStill): string
}

/** Fur needs several samples per pixel to stay smooth. */
const OVERSAMPLING = 2

/** Scale the lightness and the chroma of a color. */
function shade(color: string, lightness: number, chroma: number) {
  const [l, c, h] = toLch(parseHex(color))

  return toHex(fit([l * lightness, c * chroma, h]))
}

function createColors(name: string): IconColors {
  const coat = resolveCoat(name)
  const { color } = coat

  if (name !== 'blue' && coat === COATS.blue) {
    throw new Error(`${name} is neither a preset coat nor a color such as #4f6bff.`)
  }

  return {
    coat,
    backdrop: [shade(color, 0.92, 1), shade(color, 0.75, 0.93)],
    night: {
      ...coat,
      color: shade(color, 0.79, 0.9),
      tips: shade(coat.tips ?? toHex(createRamp(color).tip), 0.79, 1),
    },
    nightBackdrop: [shade(color, 0.58, 0.69), shade(color, 0.44, 0.53)],
  }
}

function createCanvas(size: number, opaque = false) {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d', {
    alpha: !opaque,
  })!
  context.imageSmoothingQuality = 'high'

  return { canvas, context }
}

/** Shrink in halves, because one large step would skip pixels. */
function shrink(source: HTMLCanvasElement, size: number, opaque: boolean) {
  let current = source

  while (current.width > size) {
    const next = createCanvas(Math.max(size, Math.ceil(current.width / 2)), opaque)
    next.context.drawImage(current, 0, 0, next.canvas.width, next.canvas.width)
    current = next.canvas
  }

  return current
}

/** Rounded square with the continuous corners of Apple's icon template. */
function tilePath(size: number) {
  const path = new Path2D()
  const radius = size * 0.225

  // Points of one corner in radii: distance from the right edge, then from the top edge.
  const corner = [
    [1.52866, 0],
    [1.08849, 0],
    [0.86841, 0],
    [0.63149, 0.07491],
    [0.37282, 0.16906],
    [0.16906, 0.37282],
    [0.07491, 0.63149],
    [0, 0.86841],
    [0, 1.08849],
    [0, 1.52866],
  ] as const

  for (let turn = 0; turn < 4; turn++) {
    const points = corner.map(([right, top]) => {
      let x = size - right * radius
      let y = top * radius

      for (let i = 0; i < turn; i++) {
        ;[x, y] = [size - y, x]
      }

      return [x, y] as const
    })
    path.lineTo(...points[0]!)

    for (let i = 1; i < points.length; i += 3) {
      path.bezierCurveTo(...points[i]!, ...points[i + 1]!, ...points[i + 2]!)
    }
  }

  path.closePath()

  return path
}

function createPose(state: AgentState, optics: Optics) {
  return new Rig({
    state,
    progress: state === 'working' ? 0.7 : null,
    level: null,
    look: null,
    press: null,
    reduced: true,
    optics,
  }).pose
}

let renderer: FurRenderer | null = null

function drawCharacter(still: Still, size: number) {
  const { state, coat, framing, optics, finish, part, shadow = false } = still
  const { canvas, context } = createCanvas(size)
  const palette = createPalette(resolveCoat(coat))
  const pose = createPose(state, optics)

  if (finish !== 'fur') {
    paintFlat(context, drawFlat(pose, palette, finish === 'mono' ? { mono: '#000000' } : {}), framing, size)

    return canvas
  }

  const scale = size / framing.size
  const eyes = drawFlat(pose, palette).slice(-2)

  if (part === 'eyes') {
    // Cut along the outline of the felt.
    const factor = scale / UNIT
    const clip = new Path2D()

    for (const { d } of eyes) {
      clip.addPath(
        new Path2D(d),
        new DOMMatrix([factor, 0, 0, factor, -framing.x * scale, -framing.y * scale]),
      )
    }

    context.clip(clip)
  } else if (part === 'coat') {
    for (const eye of pose.eyes) {
      eye.alpha = 0
    }
  }

  pose.shadow.alpha = shadow ? pose.shadow.alpha : 0
  renderer ??= FurRenderer.create()

  if (!renderer) {
    throw new Error('Icons need WebGL 2.')
  }

  renderer.draw(
    pose,
    palette,
    {
      width: size,
      height: size,
      scale,
      x: -framing.x * scale,
      y: -framing.y * scale,
    },
    1,
  )
  context.drawImage(renderer.canvas, 0, renderer.canvas.height - size, size, size, 0, 0, size, size)

  return canvas
}

/** Draw one image and return it in Base64. */
function drawStill(still: Still) {
  const { size, finish, background, tile, gray = false, type = 'pixels' } = still
  const large = size * (finish === 'fur' ? Math.max(OVERSAMPLING, Math.ceil(128 / size)) : 1)
  const opaque = background !== undefined && !tile
  const { canvas, context } = createCanvas(large, opaque)

  // The macOS grid leaves a margin around the tile for its shadow.
  const inner = tile === 'mac' ? Math.round((large * 824) / 1024) : large

  if (tile) {
    const shape = tilePath(inner)
    context.translate((large - inner) / 2, (large - inner) / 2)

    if (tile === 'mac') {
      context.save()
      context.shadowColor = 'rgb(0 0 0 / 0.32)'
      context.shadowBlur = large * 0.027
      context.shadowOffsetY = large * 0.0117
      context.fill(shape)
      context.restore()
    }

    context.clip(shape)
  }

  if (background) {
    const paint = context.createLinearGradient(0, 0, 0, inner)
    paint.addColorStop(0, background[0])
    paint.addColorStop(1, background[1])
    context.fillStyle = paint
    context.fillRect(0, 0, inner, inner)
  }

  if (gray) {
    context.filter = 'grayscale(1) brightness(1.35)'
  }

  context.drawImage(drawCharacter(still, inner), 0, 0)

  const image = shrink(canvas, size, opaque)

  if (type === 'pixels') {
    const { data } = image.getContext('2d')!.getImageData(0, 0, size, size)

    // Chrome has this method, but the configured type library does not know it yet.
    return (new Uint8Array(data.buffer) as Uint8Array & { toBase64(): string }).toBase64()
  }

  const url = image.toDataURL(type, 0.86)

  return url.slice(url.indexOf(',') + 1)
}

/** Write the character as an Android vector. Android reads only the alpha of notification icons. */
function drawVector({ state, framing, optics, size }: VectorStill) {
  const shapes = drawFlat(createPose(state, optics), createPalette(resolveCoat()), {
    mono: '#FFFFFFFF',
  })
  const paths = shapes.map(({ d, width, hollow, alpha }) => {
    // One unit is about a tenth of a pixel here, so whole numbers are precise enough.
    const data = d.replaceAll(/-?\d*\.\d+|-?\d+/g, (value) => String(Math.round(Number(value))))
    const opacity =
      alpha < 0.995 ? `\n        android:${width ? 'stroke' : 'fill'}Alpha="${alpha.toFixed(2)}"` : ''

    if (width === undefined) {
      return `    <path
        android:fillColor="#FFFFFFFF"${hollow ? '\n        android:fillType="evenOdd"' : ''}${opacity}
        android:pathData="${data}" />`
    }

    // Android skips strokes without length, so give dots a visible one.
    return `    <path
        android:pathData="${data.replace('h0', 'h1')}"
        android:strokeColor="#FFFFFFFF"
        android:strokeWidth="${Math.round(width)}"${opacity}
        android:strokeLineCap="round"
        android:strokeLineJoin="round" />`
  })
  const side = framing.size * UNIT

  return `<?xml version="1.0" encoding="utf-8"?>
<!-- Generated by pnpm icons. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="${size}dp"
    android:height="${size}dp"
    android:viewportWidth="${side}"
    android:viewportHeight="${side}">
  <group
      android:translateX="${Math.round(-framing.x * UNIT)}"
      android:translateY="${Math.round(-framing.y * UNIT)}">
${paths.join('\n')}
  </group>
</vector>
`
}

const page: IconPage = {
  constants: {
    states: STATE_IDS,
    FULL,
    PEEK: framePeek(createFigure()),
  },
  createColors,
  drawStill,
  drawVector,
}
Object.assign(window, page)

export type { IconPage, Still, VectorStill }
