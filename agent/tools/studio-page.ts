import { COATS, createPalette, pickPalette, resolveCoat } from '../src/coats.js'
import { PAINTS } from '../src/doodle/crayons.js'
import { drawInk, pickWax } from '../src/doodle/ink.js'
import { decodeDoodle } from '../src/doodle/recipe.js'
import { inkSketch } from '../src/doodle/sketches.js'
import { boxOf } from '../src/doodle/strokes.js'
import { createFigure } from '../src/figure.js'
import { UNIT, drawFlat, frameFull, framePeek, paintFlat } from '../src/flat.js'
import { FurRenderer } from '../src/gl/renderer.js'
import { MATERIAL_IDS, isAgentMaterial } from '../src/materials.js'
import { createDoodlePad } from '../src/pad.js'
import { createStylePicker } from '../src/picker.js'
import { createRamp, fit, parseHex, toHex, toLch } from '../src/ramp.js'
import { Rig } from '../src/rig.js'
import { SHAPE_IDS, isAgentShape } from '../src/shapes.js'
import { Drawing, createSheet } from '../src/sheet.js'
import { STATE_IDS } from '../src/states.js'
import { ART_STYLES, ART_STYLE_IDS, isAgentArtStyle } from '../src/styles.js'
import type { Coat } from '../src/coats.js'
import type { SketchId } from '../src/doodle/sketches.js'
import type { Place } from '../src/doodle/strokes.js'
import type { Figure } from '../src/figure.js'
import type { FlatShape, Framing } from '../src/flat.js'
import type { Palette } from '../src/gl/renderer.js'
import type { AgentMaterial } from '../src/materials.js'
import type { Pose } from '../src/pose.js'
import type { Optics } from '../src/rig.js'
import type { AgentShape } from '../src/shapes.js'
import type { AgentState } from '../src/states.js'
import type { AgentArtStyle, ArtStyle } from '../src/styles.js'

/** What the character looks like. */
interface Look {
  /** Defaults to the colors of the art style. */
  coat?: string | Coat | undefined
  shape: AgentShape
  /** A drawing that replaces the shape. */
  doodle?: string | undefined
  material: AgentMaterial
  artStyle: AgentArtStyle
}

/** One still image of the character. */
interface Still extends Look {
  state: AgentState
  framing: Framing
  optics: Optics
  /** Final width and height in pixels. */
  size: number
  /** Draw the material itself, flat colors, or a single color that the system replaces. */
  finish: 'material' | 'flat' | 'mono'
  shadow?: boolean
  /** Colors behind the character from top to bottom. */
  background?: readonly [string, string]
  /** Draw only the eyes, everything except them, or nothing but the background. */
  part?: 'eyes' | 'coat' | 'none' | undefined
  /** Drop the colors for a tinted icon. */
  gray?: boolean
  /** Darken everything except the eyes. */
  dim?: boolean
  /** Cut out a rounded tile. macOS icons also need a margin and a shadow around it. */
  tile?: 'mac' | 'windows'
  /** Return a finished image, or bare pixels for the encoder in `png.ts`. */
  type?: 'image/webp' | 'image/png' | 'pixels'
}

type VectorStill = Pick<
  Still,
  'state' | 'shape' | 'doodle' | 'material' | 'artStyle' | 'framing' | 'optics' | 'size'
>

/** One picture of a sheet with the name below it: the character, or the lines of an example. */
interface Sample {
  name: string
  still: Still
  sketch?: SketchId
}

/** Everything that the icons take from the look of the character. */
interface IconLook {
  look: Look
  /** The whole character with everything around it. */
  full: Framing
  /** The head for menu bars and notification areas. */
  peek: Framing
  /** All of a drawing with some room around it. App icons show it instead of a face. */
  drawn: Framing | null
  /** Color between the fibers at the top and the bottom. */
  backdrop: readonly [string, string]
  /** What changes in the dark icon and in the tinted icon on iOS. */
  night: Partial<Still>
  tinted: Partial<Still>
}

/** Functions that the tools call in the browser. */
interface StudioPage {
  getConstants(): {
    states: readonly AgentState[]
    shapes: readonly AgentShape[]
    materials: readonly AgentMaterial[]
    artStyles: Readonly<Record<AgentArtStyle, ArtStyle>>
  }
  /** Check the names of a look and derive the colors of its icons. */
  createLook(
    coat: string | undefined,
    shape: string,
    material: string,
    artStyle: string,
    doodle?: string,
  ): IconLook
  /** Make a drawing from an example of the drawing pad. */
  createDoodle(sketch: SketchId): string
  /** Return the image in Base64. */
  drawStill(still: Still): string
  /** Return an Android vector drawable. */
  drawVector(still: VectorStill): string
  /** Arrange stills in rows and return them as WebP in Base64. */
  drawSheet(samples: readonly Sample[], columns: number): string
  /** Show the list of art styles in an element with this id, and wait for its pictures. */
  showPicker(id: string, artStyle: AgentArtStyle): Promise<void>
  /** Show the drawing pad with its stickers in an element with this id, and wait for its pictures. */
  showPad(id: string, doodle: string, artStyle: AgentArtStyle): Promise<void>
}

/** Fur needs several samples per pixel to stay smooth. */
const OVERSAMPLING = 2

/** Height of a line with names in a sheet, relative to the pictures above it. */
const CAPTION = 0.2

/** Height of the antenna on a drawing, in body units. */
const ANTENNA = 0.6

/** Size of an app icon compared with the drawing on it. */
const ROOM = 1.3

/** Scale the lightness and the chroma of a color. */
function shade(color: string, lightness: number, chroma: number) {
  const [l, c, h] = toLch(parseHex(color))

  return toHex(fit([l * lightness, c * chroma, h]))
}

/** Give a lightness and at most a chroma to a color. */
function tint(color: string, lightness: number, most: number) {
  const [, chroma, hue] = toLch(parseHex(color))

  return toHex(fit([lightness, Math.min(chroma, most), hue]))
}

/** Frame a drawing without the room that symbols need above it. */
function frameDrawing({ contour, y: center, top }: Figure): Framing {
  const peak = top - ANTENNA
  const [left, , right, bottom] = boxOf(contour.map(({ x, y }): Place => [x, y + center]))
  const size = Math.max(right - left, bottom - peak) * ROOM

  return {
    x: (left + right - size) / 2,
    y: (peak + bottom - size) / 2,
    size,
  }
}

function createLook(
  name: string | undefined,
  shape: string,
  material: string,
  artStyle: string,
  doodle?: string,
): IconLook {
  if (name !== undefined && name !== 'blue' && resolveCoat(name) === COATS.blue) {
    throw new Error(`${name} is neither a preset coat nor a color such as #4f6bff.`)
  }

  if (!isAgentShape(shape)) {
    throw new Error(`${shape} is not a shape. Choose ${SHAPE_IDS.join(', ')}.`)
  }

  if (!isAgentMaterial(material)) {
    throw new Error(`${material} is not a material. Choose ${MATERIAL_IDS.join(', ')}.`)
  }

  if (!isAgentArtStyle(artStyle)) {
    throw new Error(`${artStyle} is not an art style. Choose ${ART_STYLE_IDS.join(', ')}.`)
  }

  if (doodle !== undefined && !decodeDoodle(doodle)) {
    throw new Error('This is not a drawing. Pass the text that the drawing pad gives.')
  }

  const figure = createFigure(shape, material, artStyle, doodle)
  const coat = name === undefined && figure.look ? figure.look.coat : resolveCoat(name)
  const { color } = coat
  const look = { coat: name, shape, doodle, material, artStyle }

  if (doodle !== undefined) {
    return {
      look,
      full: frameFull(figure),
      peek: framePeek(figure),
      drawn: figure.look?.zoom ? frameFull(figure) : frameDrawing(figure),
      backdrop: [tint(color, 0.975, 0.02), tint(color, 0.9, 0.05)],
      night: {
        background: [tint(color, 0.38, 0.04), tint(color, 0.25, 0.03)],
      },
      tinted: {
        gray: true,
        background: [tint(color, 0.36, 0), tint(color, 0.22, 0)],
      },
    }
  }

  return {
    look,
    full: frameFull(figure),
    peek: framePeek(figure),
    drawn: null,
    backdrop: [shade(color, 0.92, 1), shade(color, 0.75, 0.93)],
    night: {
      background: [shade(color, 0.58, 0.69), shade(color, 0.44, 0.53)],

      // Art styles have more colors than those of the coat.
      ...(figure.look
        ? { dim: true }
        : {
            coat: {
              ...coat,
              color: shade(color, 0.79, 0.9),
              tips: shade(coat.tips ?? toHex(createRamp(color).tip), 0.79, 1),
            },
          }),
    },
    tinted: {
      gray: true,
      ...(figure.look && {
        dim: true,
        background: [shade(color, 0.58, 0), shade(color, 0.44, 0)] as const,
      }),
    },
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

function createPose({ state, shape, doodle, material, artStyle, optics }: VectorStill) {
  return new Rig({
    state,
    figure: createFigure(shape, material, artStyle, doodle),
    progress: state === 'working' ? 0.7 : null,
    level: null,
    look: null,
    press: null,
    reduced: true,
    optics,
  }).pose
}

let renderer: FurRenderer | null = null

/** Draw a pose with its material and its art style. */
function drawMaterial(pose: Pose, palette: Palette, framing: Framing, size: number) {
  const { canvas, context } = createCanvas(size)
  const scale = size / framing.size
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

  return { canvas, context }
}

/** Cut the eyes out along the outline of the felt. */
function cutEyes(source: HTMLCanvasElement, eyes: readonly FlatShape[], framing: Framing) {
  const { canvas, context } = createCanvas(source.width)
  const scale = source.width / framing.size
  const factor = scale / UNIT
  const clip = new Path2D()

  for (const { d } of eyes) {
    clip.addPath(
      new Path2D(d),
      new DOMMatrix([factor, 0, 0, factor, -framing.x * scale, -framing.y * scale]),
    )
  }

  context.clip(clip)
  context.drawImage(source, 0, 0)

  return canvas
}

/** Keep what differs from the same picture without eyes. That includes their outline and their glow. */
function subtract(picture: CanvasRenderingContext2D, bare: CanvasRenderingContext2D) {
  const { width, height } = picture.canvas
  const image = picture.getImageData(0, 0, width, height)
  const { data } = image
  const rest = bare.getImageData(0, 0, width, height).data

  for (let i = 0; i < data.length; i += 4) {
    const change = Math.max(
      Math.abs(data[i]! - rest[i]!),
      Math.abs(data[i + 1]! - rest[i + 1]!),
      Math.abs(data[i + 2]! - rest[i + 2]!),
    )

    // Small changes fade out, so a glow has no edge.
    data[i + 3] = Math.min(255, change * 8)
  }

  picture.putImageData(image, 0, 0)

  return picture.canvas
}

function drawCharacter(still: Still, size: number) {
  const { coat, framing, finish, part, shadow = false } = still
  const pose = createPose(still)
  const { look } = pose.figure
  const palette = pickPalette(look, coat)

  if (finish !== 'material') {
    const { canvas, context } = createCanvas(size)
    paintFlat(context, drawFlat(pose, palette, finish === 'mono' ? { mono: '#000000' } : {}), framing, size)

    return canvas
  }

  const eyes = drawFlat(pose, palette).slice(-2)
  pose.shadow.alpha = shadow ? pose.shadow.alpha : 0

  if (part === 'eyes' && !look) {
    return cutEyes(drawMaterial(pose, palette, framing, size).canvas, eyes, framing)
  }

  const whole = part === 'eyes' ? drawMaterial(pose, palette, framing, size) : null

  if (part) {
    for (const eye of pose.eyes) {
      eye.alpha = 0
    }
  }

  const { canvas, context } = drawMaterial(pose, palette, framing, size)

  return whole ? subtract(whole.context, context) : canvas
}

/** Draw one image at its final size. */
function paintStill(still: Still) {
  const { size, finish, background, tile, gray = false, dim = false } = still
  const large = size * (finish === 'material' ? Math.max(OVERSAMPLING, Math.ceil(128 / size)) : 1)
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

  if (still.part === 'none') {
    return shrink(canvas, size, opaque)
  }

  if (dim) {
    context.filter = gray ? 'grayscale(1) brightness(0.72)' : 'brightness(0.72)'
    context.drawImage(drawCharacter({ ...still, part: 'coat' }, inner), 0, 0)
    context.filter = gray ? 'grayscale(1)' : 'none'
    context.drawImage(drawCharacter({ ...still, part: 'eyes' }, inner), 0, 0)
  } else {
    context.filter = gray ? 'grayscale(1) brightness(1.35)' : 'none'
    context.drawImage(drawCharacter(still, inner), 0, 0)
  }

  return shrink(canvas, size, opaque)
}

/** Encode a canvas without the prefix of a data URL. */
function encode(canvas: HTMLCanvasElement, type: 'image/webp' | 'image/png') {
  const url = canvas.toDataURL(type, 0.86)

  return url.slice(url.indexOf(',') + 1)
}

function drawStill(still: Still) {
  const { size, type = 'pixels' } = still
  const image = paintStill(still)

  if (type === 'pixels') {
    const { data } = image.getContext('2d')!.getImageData(0, 0, size, size)

    // Chrome has this method, but the configured type library does not know it yet.
    return (new Uint8Array(data.buffer) as Uint8Array & { toBase64(): string }).toBase64()
  }

  return encode(image, type)
}

function createDoodle(sketch: SketchId): string {
  const drawing = new Drawing()
  drawing.change({
    ...createSheet(() => 0.5),
    lines: inkSketch(sketch),
  })

  return drawing.settle()!.text
}

/** Draw the lines of an example, the way they stand on the drawing pad. */
function paintSketch(sketch: SketchId, { coat, size }: Still) {
  const { canvas, context } = createCanvas(size)
  const lines = inkSketch(sketch)
  const [left, bottom, right, top] = boxOf(lines.flatMap(({ points }) => points))
  const scale = (size * 0.72) / Math.max(right - left, top - bottom)
  const wax = pickWax(parseHex(resolveCoat(coat).color))

  for (const { points, crayon, width } of lines) {
    drawInk(context, { points, width }, crayon === 'main' ? wax : PAINTS[crayon], {
      x: size / 2 - ((left + right) / 2) * scale,
      y: size * 0.53 + ((bottom + top) / 2) * scale,
      scale,
    })
  }

  return canvas
}

function drawSheet(samples: readonly Sample[], columns: number) {
  const { size } = samples[0]!.still
  const height = Math.round(size * (1 + CAPTION))
  const canvas = document.createElement('canvas')
  canvas.width = columns * size
  canvas.height = Math.ceil(samples.length / columns) * height
  const context = canvas.getContext('2d')!
  context.textAlign = 'center'
  context.font = `${Math.round(size * 0.11)}px system-ui, sans-serif`

  // This gray is readable on light and dark pages.
  context.fillStyle = '#7b8194'

  for (const [i, { name, still, sketch }] of samples.entries()) {
    const x = (i % columns) * size
    const y = Math.floor(i / columns) * height
    context.drawImage(sketch ? paintSketch(sketch, still) : paintStill(still), x, y)
    context.fillText(name, x + size / 2, y + size * 1.1)
  }

  return encode(canvas, 'image/webp')
}

/** Write the character as an Android vector. Android reads only the alpha of notification icons. */
function drawVector(still: VectorStill) {
  const { framing, size } = still
  const shapes = drawFlat(createPose(still), createPalette(resolveCoat()), {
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

/** Add an element to the page that looks like a part of an app. */
function createPanel(id: string) {
  const panel = document.createElement('div')
  panel.id = id
  panel.style.cssText =
    'width: 420px; height: 640px; padding: 20px; background: #fff; color: #171b38; font: 16px system-ui, sans-serif'
  document.body.append(panel)

  return panel
}

async function showPicker(id: string, artStyle: AgentArtStyle) {
  const { element } = createStylePicker({ target: createPanel(id), artStyle })
  const root = element.shadowRoot!
  const list = root.querySelector('.list')!.getBoundingClientRect()

  function isWaiting(card: Element) {
    const { top, bottom } = card.getBoundingClientRect()

    return bottom > list.top && top < list.bottom && !card.classList.contains('drawn')
  }

  while ([...root.querySelectorAll('.card')].some(isWaiting)) {
    await new Promise(requestAnimationFrame)
  }

  // Let the last picture fade in.
  await Promise.all(root.getAnimations().map(({ finished }) => finished))
}

async function showPad(id: string, doodle: string, artStyle: AgentArtStyle) {
  const { element } = createDoodlePad({
    target: createPanel(id),
    doodle,
    artStyle,
    motion: 'reduced',
  })
  const root = element.shadowRoot!
  const tabs = [...root.querySelectorAll<HTMLElement>('[role=tab]')]
  tabs.find(({ textContent }) => textContent === 'Stickers')!.click()

  // The bot comes first, then the pictures of the stickers.
  while (root.querySelector('[data-id=eye]:not(.drawn)')) {
    await new Promise(requestAnimationFrame)
  }
}

const page: StudioPage = {
  getConstants: () => ({
    states: STATE_IDS,
    shapes: SHAPE_IDS,
    materials: MATERIAL_IDS,
    artStyles: ART_STYLES,
  }),
  createLook,
  createDoodle,
  drawStill,
  drawVector,
  drawSheet,
  showPicker,
  showPad,
}
Object.assign(window, page)

export type { Look, Still, StudioPage, VectorStill }
