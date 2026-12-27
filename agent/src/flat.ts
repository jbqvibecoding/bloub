import { clamp, closedPath, lerp, r2, radiusAtAngle } from '@meowsora/bloub-core/internal'
import { countCells } from './cells.js'
import { blendRamp, difference, mixRgb, parseHex, toHex, toLch } from './ramp.js'
import { EXPOSURE, WIRE_POINTS, deform } from './pose.js'
import type { Point } from '@meowsora/bloub-core/internal'
import type { Figure } from './figure.js'
import type { FlatColor, InkName, Opening } from './looks.js'
import type { Ramp, Rgb } from './ramp.js'
import type { EyePose, Pose, WirePose } from './pose.js'

/** Square region to show, in body units. */
interface Framing {
  x: number
  y: number
  size: number
}

/** Colors of the flat drawing. */
interface FlatPalette {
  coat: Ramp
  tones: readonly Ramp[]
  felt: Rgb
  /** Further colors of the art style. */
  inks: Readonly<Partial<Record<InkName, Rgb>>>
}

/** Two CSS colors with the heights at which they are pure. */
interface Gradient {
  colors: readonly [string, string]
  from: number
  to: number
}

/** One shape of the flat drawing. Coordinates are in hundredths of a body unit. */
interface FlatShape {
  d: string
  /** CSS color, or a gradient from top to bottom. */
  color: string | Gradient
  alpha: number
  /** Stroke width. Filled shapes have none. */
  width?: number
  /** Fill only the area covered an odd number of times. */
  hollow?: boolean
  /** Left, top, right and bottom of an eye. It covers whole pixels when they are large. */
  box?: readonly [number, number, number, number]
}

/** Part of the character that can have a border. Lengths are in body units. */
interface Part {
  d: string
  alpha: number
  /** Stroke width. Filled shapes have 0. */
  width: number
  /** Width of the line around it. */
  edge: number
}

interface FlatOptions {
  /** Draw tufts, curls or a highlight. Leave them out below about 40 pixels. */
  detail?: boolean
  /** Use one color and cut the eyes out, for menu bars and notification areas. */
  mono?: string
}

/** The whole character with room for every symbol above its head. */
const FULL: Framing = { x: -1.5, y: -1.9, size: 3 }

const UNIT = 100

/** Tufts and curls around the default body. */
const TUFTS = 38
const CURLS = 27

const EYE_POINTS = 40

/** Corners of an opening around the eyes, as shares of its size. */
const OPENINGS: Readonly<Record<Opening, readonly (readonly [number, number])[]>> = {
  broken: [
    [-0.62, 0.66],
    [-1, -0.36],
    [-0.46, -0.66],
    [0.06, -1],
    [0.6, -0.68],
    [1, 0.12],
    [0.68, 0.4],
    [0.7, 0.98],
    [0.08, 0.66],
  ],
  round: Array.from({ length: 20 }, (_, i) => {
    const angle = (i / 20) * Math.PI * 2
    const x = Math.cos(angle)
    const y = Math.sin(angle)

    return [Math.sign(x) * Math.sqrt(Math.abs(x)), Math.sign(y) * Math.sqrt(Math.abs(y))]
  }),
}

/** Width of the paper that shows around a dark drawing, in body units. */
const SHEET = 0.05

const BLACK: Rgb = [0, 0, 0]

/** Felt that shows on any body: dark on a light one, and light on a dark one. */
const DARK_FELT = parseHex('#2f2a2b')
const LIGHT_FELT = parseHex('#fff3dc')

/** Difference in lightness that eyes need, from 0 to 1. */
const CONTRAST = 0.24

/** Difference between two colors that look the same in a small picture. */
const ALIKE = 0.1

/** Show the whole character with everything that its art style puts around it. */
function frameFull({ look }: Figure): Framing {
  const zoom = look?.zoom ?? 1

  return {
    x: FULL.x / zoom,
    y: FULL.y,
    size: FULL.size / zoom,
  }
}

/**
 * Show the head peeking over the lower edge, for menu bars. Pair it with `optics.peek`. A body with
 * a wider head or a lower face shows more of itself.
 */
function framePeek({ top, face, y: center, contour }: Figure): Framing {
  const y = r2(top - 1.1)
  const chin = face.y - face.height * 0.33 + 0.42
  let size = chin - y

  // Only what the frame shows has to fit, such as the head of an octopus without its feet.
  for (const point of [...contour].sort((a, b) => a.y - b.y)) {
    if (point.y + center < y + size) {
      size = Math.max(size, (Math.abs(point.x) + 0.09) * 2)
    }
  }

  size = r2(size)

  return {
    x: -size / 2,
    y,
    size,
  }
}

function place(pose: Pose, x: number, y: number): Point {
  const [px, py] = deform(pose.body, x, y + pose.figure.y)

  return {
    x: px * UNIT,
    y: py * UNIT,
  }
}

function outline(pose: Pose, inset = 1): Point[] {
  return pose.figure.contour.map(({ x, y }) => place(pose, x * inset, y * inset))
}

/** Return the point at a share of a closed line. */
function follow(points: readonly Point[]) {
  const count = points.length

  return (share: number) => {
    const at = (((share % 1) + 1) % 1) * count
    const i = Math.floor(at)
    const from = points[i % count]!
    const to = points[(i + 1) % count]!

    return {
      x: lerp(from.x, to.x, at - i),
      y: lerp(from.y, to.y, at - i),
    }
  }
}

// Curve from one tuft to the next, with each tip leaning along the coat.
function tuftedPath(pose: Pose): string {
  const { fur, figure } = pose
  const count = Math.round(TUFTS * figure.girth)
  const along = follow(outline(pose, 1.02))
  const start = along(0)
  let d = `M${r2(start.x)} ${r2(start.y)}`

  for (let i = 0; i < count; i++) {
    const from = along(i / count)
    const to = along((i + 1) / count)
    const size = Math.hypot(to.x - from.x, to.y - from.y) || 1
    const nx = (to.y - from.y) / size
    const ny = -(to.x - from.x) / size
    const wave = Math.sin(i * 2.4) * 0.5 + Math.sin(i * 5.1 + 1) * 0.5
    const height = fur.length * UNIT * (0.52 + 0.2 * wave)
    const lean = 0.55 + 0.25 * Math.sin(i * 1.7 + fur.windPhase * 1.6)
    const x = lerp(from.x, to.x, lean) + nx * height + fur.swayX * 6
    const y = lerp(from.y, to.y, lean) + ny * height + fur.swayY * 6
    const floor = Math.min(y, pose.body.y * UNIT + 100)
    d += `Q${r2(from.x + nx * height * 0.55)} ${r2(from.y + ny * height * 0.55)} ${r2(x)} ${r2(floor)}`
    d += `Q${r2(to.x + nx * height * 0.3)} ${r2(Math.min(to.y + ny * height * 0.3, 100))} ${r2(to.x)} ${r2(to.y)}`
  }

  return `${d}Z`
}

// Bulge from one curl to the next.
function curledPath(pose: Pose): string {
  const { figure } = pose
  const count = Math.round(CURLS * figure.girth)
  const along = follow(outline(pose, 0.985))
  const start = along(0)
  let d = `M${r2(start.x)} ${r2(start.y)}`

  for (let i = 0; i < count; i++) {
    const from = along(i / count)
    const to = along((i + 1) / count)
    const dx = to.x - from.x
    const dy = to.y - from.y

    // The handles lean apart, which makes each bulge wider than its base.
    const height = 0.74 + 0.1 * Math.sin(i * 2.4) + 0.08 * Math.sin(i * 5.1 + 1)
    const x1 = from.x + dy * height - dx * 0.2
    const y1 = from.y - dx * height - dy * 0.2
    const x2 = to.x + dy * height + dx * 0.2
    const y2 = to.y - dx * height + dy * 0.2
    d += `C${r2(x1)} ${r2(Math.min(y1, 104))} ${r2(x2)} ${r2(Math.min(y2, 104))} ${r2(to.x)} ${r2(to.y)}`
  }

  return `${d}Z`
}

/** Outline of the body. Its edge shows what it is made of. */
function bodyPath(pose: Pose, detail: boolean): string {
  const flow = detail ? pose.figure.pile?.flow : undefined

  if (flow === 'fall' || flow === 'wisps') {
    return tuftedPath(pose)
  }

  return flow === 'ringlets' ? curledPath(pose) : closedPath(outline(pose, 1.045))
}

/** Reflections on the brow of a glossy body. */
function drawGloss(pose: Pose): FlatShape[] {
  const { radii } = pose.figure

  return [
    [-2.62, -2.05],
    [-1.8, -1.79],
  ].map(([from, to]) => {
    const points = Array.from({ length: 7 }, (_, i) => {
      const angle = lerp(from!, to!, i / 6)
      const radius = radiusAtAngle(radii, angle) * 0.76
      const { x, y } = place(pose, Math.cos(angle) * radius, Math.sin(angle) * radius)

      return `${r2(x)} ${r2(y)}`
    })

    return {
      d: `M${points.join('L')}`,
      color: '#ffffff',
      alpha: 0.62,
      width: 11,
    }
  })
}

/** Opening around the eyes. It follows them, but not all the way. */
function openingPath({ body, eyes: [left, right], figure: { face } }: Pose, form: Opening): string {
  const x = (left.x + right.x) * 0.3
  const y = lerp(face.y, (left.y + right.y) / 2, 0.6)
  const corners = OPENINGS[form].map(([u, v]) => {
    const [px, py] = deform(body, x + u * face.width * 0.74, y + v * face.eyes * 0.52)

    return `${r2(px * UNIT)} ${r2(py * UNIT)}`
  })

  return `M${corners.join('L')}Z`
}

/** Outline of an eye with its curve and lid applied, in the same way as the felt shader. */
function traceEye(pose: Pose, eye: EyePose): Point[] {
  const ex = eye.width / 2
  const ey = eye.height / 2
  const radius = Math.min(ex, ey)
  const lid = ey * (eye.lid * 2 - 1)
  const sideways = ex > ey
  const straight = Math.abs(ex - ey) * 2
  const arc = Math.PI * radius
  const lap = 2 * (straight + arc)
  const points: Point[] = []

  // Walk the capsule at an even pace, so its straight sides can bend too.
  for (let i = 0; i < EYE_POINTS; i++) {
    const at = ((i + 0.5) / EYE_POINTS) * lap
    const half = at < lap / 2 ? 1 : -1
    const rest = at % (lap / 2)
    const turn = clamp((rest - straight) / arc) * Math.PI
    const long = half * (Math.min(rest, straight) - straight / 2 + Math.sin(turn) * radius)
    const short = half * -Math.cos(turn) * radius
    const u = sideways ? long : -short
    const across = u / Math.max(ex, 0.001)
    let v = (sideways ? short : long) - eye.bend * (0.55 - across * across)

    if (eye.lid > 0.001) {
      v = Math.max(v, lid + eye.slant * u)
    }

    const [x, y] = deform(pose.body, eye.x + eye.ax * u + eye.bx * v, eye.y + eye.ay * u + eye.by * v)
    points.push({
      x: x * UNIT,
      y: y * UNIT,
    })
  }

  return points
}

function wirePath({ points, length, radius }: WirePose): string {
  const x = points[0]! * UNIT
  const y = points[1]! * UNIT

  if (length < radius * 0.4) {
    // A round cap turns a stroke without length into a dot.
    return `M${r2(x)} ${r2(y)}h.01`
  }

  let d = `M${r2(x)} ${r2(y)}`

  for (let i = 1; i < WIRE_POINTS; i++) {
    d += `L${r2(points[i * 4]! * UNIT)} ${r2(points[i * 4 + 1]! * UNIT)}`
  }

  return d
}

function shade(wire: WirePose, tones: readonly Ramp[]): Rgb {
  let color = tones[0]!
  let total = 0

  for (const [i, tone] of tones.entries()) {
    const share = wire.tones[i] ?? 0

    if (share > 0.001) {
      total += share
      color = blendRamp(color, tone, share / total)
    }
  }

  return color.base
}

/** Look up a color of an art style. */
function pick(color: FlatColor | undefined, { coat, inks }: FlatPalette): Rgb | undefined {
  if (color === 'coat') {
    return coat.base
  }

  return color === 'tip' ? coat.tip : color && inks[color]
}

/** Choose the color of the eyes. An art style can put them on another color than the one they suit. */
function pickFelt(felt: Rgb, body: Rgb): Rgb {
  const [lightness] = toLch(body)

  if (Math.abs(toLch(felt)[0] - lightness) >= CONTRAST) {
    return felt
  }

  return lightness > 0.6 ? DARK_FELT : LIGHT_FELT
}

/** The piece of land under a miniature: a diamond of turf on two walls of earth. */
function drawTile({ inks }: FlatPalette): FlatShape[] {
  const { accent, glow } = inks

  return [
    { d: 'M-150 95L0 170V187L-150 112Z', color: glow },
    { d: 'M150 95L0 170V187L150 112Z', color: glow && mixRgb(glow, BLACK, 0.55) },
    { d: 'M-150 95L0 20L150 95L0 170Z', color: accent },
  ].map(({ d, color = BLACK }) => ({
    d,
    color: toHex(color),
    alpha: 1,
  }))
}

/** Describe a pose as a short list of shapes from back to front. */
function drawFlat(pose: Pose, palette: FlatPalette, options: FlatOptions = {}): FlatShape[] {
  const { mono, detail = false } = options
  const { figure } = pose
  const { coat } = palette
  const look = mono ? null : figure.look
  const style = look?.flat ?? {}
  const line = pick(style.line, palette)
  const sheet = pick(style.sheet, palette)
  const shapes: FlatShape[] = look?.lens && look.zoom ? drawTile(palette) : []

  // Thin lines vanish in the smallest pictures.
  const thickness = detail ? 1 : 1.3
  const edge = line ? (style.width ?? 0.05) * thickness : 0
  const plain = pick(style.wire, palette)
  const tones = plain ? [{ ...coat, base: plain }, ...palette.tones.slice(1)] : palette.tones
  const body: Part = {
    d: bodyPath(pose, detail),
    alpha: 1,
    width: 0,
    edge,
  }
  const wires = pose.wires
    .filter(({ alpha, radius }) => alpha > 0.02 && radius > 0.004)
    .map((wire) => {
      const ball = wire.length < wire.radius * 0.4
      const color = shade(wire, tones)

      // A line in the same color would only make dots so thick that they run together.
      const alike = line && difference(line, color) < ALIKE

      return {
        d: wirePath(wire),
        color: mono ?? toHex(color),
        alpha: clamp(wire.alpha),
        width: wire.radius * (ball ? 2.35 : 2.05),
        edge: alike ? 0 : edge,
      }
    })

  /** Draw a border around a part, which covers the inner half itself. */
  function surround({ d, alpha, width }: Part, border: number, color: Rgb | undefined) {
    if (color && border > 0) {
      shapes.push({
        d,
        color: toHex(color),
        alpha,
        width: r2((width + border * 2) * UNIT),
      })
    }
  }

  // The paper lies behind the whole drawing. Otherwise it would cut the antenna off the body.
  for (const part of [...wires, body]) {
    surround(part, part.edge + SHEET * thickness, sheet)
  }

  for (const wire of wires) {
    surround(wire, wire.edge, line)
    shapes.push({
      d: wire.d,
      color: wire.color,
      alpha: wire.alpha,
      width: r2(wire.width * UNIT),
    })
  }

  const eyes = pose.eyes.map((eye) => traceEye(pose, eye))

  if (mono) {
    shapes.push({
      d: body.d + eyes.map((eye) => closedPath(eye)).join(''),
      color: mono,
      alpha: 1,
      hollow: true,
    })

    return shapes
  }

  // The little light of a dark room comes from above.
  const gloom = style.dim ?? 0
  const light = toHex(mixRgb(mixRgb(coat.base, coat.tip, 0.34), BLACK, gloom * 0.7))
  const dim = clamp(EXPOSURE - pose.fur.exposure) * 1.2
  const dark = toHex(mixRgb(mixRgb(coat.base, coat.deep, 0.12 + dim), BLACK, gloom))
  const isClear = figure.surface === 'jelly'
  const fill = pick(style.body, palette)
  surround(body, edge, line)
  shapes.push({
    d: body.d,
    color: fill
      ? toHex(fill)
      : {
          // Light gathers at the bottom of a clear body.
          colors: isClear ? [dark, light] : [light, dark],
          from: r2((figure.top - 0.12) * UNIT),
          to: 96,
        },
    alpha: 1,
  })

  if ((isClear || style.gloss) && detail) {
    shapes.push(...drawGloss(pose))
  }

  const inside = pick(style.opening, palette)

  if (inside) {
    shapes.push({
      d: openingPath(pose, style.form ?? 'broken'),
      color: toHex(inside),
      alpha: 1,
    })
  }

  const ground = inside ?? fill ?? mixRgb(coat.base, BLACK, gloom)
  const felt = look ? pickFelt(palette.felt, ground) : palette.felt

  for (const eye of eyes) {
    const xs = eye.map(({ x }) => x)
    const ys = eye.map(({ y }) => y)
    shapes.push({
      d: closedPath(eye),
      color: toHex(felt),
      alpha: 1,
      box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
    })
  }

  return shapes
}

/** Paint one shape with the transform that the canvas has. */
function paintShape(context: CanvasRenderingContext2D, { d, color, width, hollow }: FlatShape) {
  const path = new Path2D(d)
  let paint: string | CanvasGradient

  if (typeof color === 'string') {
    paint = color
  } else {
    paint = context.createLinearGradient(0, color.from, 0, color.to)
    paint.addColorStop(0, color.colors[0])
    paint.addColorStop(1, color.colors[1])
  }

  if (width === undefined) {
    context.fillStyle = paint
    context.fill(path, hollow ? 'evenodd' : 'nonzero')
  } else {
    context.lineCap = 'round'
    context.lineJoin = 'round'
    context.strokeStyle = paint
    context.lineWidth = width
    context.stroke(path)
  }
}

/** Paint shapes on a canvas that is `size` pixels wide and tall. */
function paintFlat(
  context: CanvasRenderingContext2D,
  shapes: readonly FlatShape[],
  framing: Framing,
  size: number,
) {
  const scale = size / (framing.size * UNIT)
  context.setTransform(scale, 0, 0, scale, -framing.x * UNIT * scale, -framing.y * UNIT * scale)

  for (const shape of shapes) {
    context.globalAlpha = shape.alpha
    paintShape(context, shape)
  }

  context.globalAlpha = 1
  context.setTransform(1, 0, 0, 1, 0, 0)
}

/** Scale and offset that make an eye cover whole cells, so both eyes look alike anywhere. */
function settle(from: number, to: number, start: number, scale: number, count: number): [number, number] {
  const size = Math.max(to - from, 0.01)
  const middle = (from + to) / 2
  const odd = (count % 2) / 2

  return [count / size, Math.round((middle - start * UNIT) * scale - odd) + odd - (middle * count) / size]
}

/** Paint shapes in large pixels. `grid` is the number of pixels across the picture. */
function paintPixels(
  context: CanvasRenderingContext2D,
  shapes: readonly FlatShape[],
  framing: Framing,
  size: number,
  grid: number,
) {
  const canvas = document.createElement('canvas')
  const layer = canvas.getContext('2d', { willReadFrequently: true })

  // With less than two pixels per cell, the picture is as coarse as it can be.
  if (!layer || size < grid * 2) {
    paintFlat(context, shapes, framing, size)

    return
  }

  const scale = grid / (framing.size * UNIT)
  canvas.width = grid
  canvas.height = grid
  context.imageSmoothingEnabled = false

  const eyes = shapes.filter(({ box }) => box)
  const counts = countCells(
    eyes.map(({ box: [left, top, right, bottom] = [0, 0, 0, 0] }) => ({
      x: ((left + right) / 2) * scale,
      width: (right - left) * scale,
      height: (bottom - top) * scale,
    })),
  )

  for (const shape of shapes) {
    const { box } = shape
    const [columns, rows] = counts[eyes.indexOf(shape)] ?? [1, 1]
    const [sx, x] = box
      ? settle(box[0], box[2], framing.x, scale, columns)
      : [scale, -framing.x * UNIT * scale]
    const [sy, y] = box
      ? settle(box[1], box[3], framing.y, scale, rows)
      : [scale, -framing.y * UNIT * scale]

    // A cell belongs to a shape or it does not, so colors never mix along an edge. Eyes keep their
    // corners.
    const least = box ? 96 : 128
    layer.clearRect(0, 0, grid, grid)
    layer.setTransform(sx, 0, 0, sy, x, y)
    paintShape(layer, shape)
    layer.setTransform(1, 0, 0, 1, 0, 0)
    const image = layer.getImageData(0, 0, grid, grid)

    for (let i = 3; i < image.data.length; i += 4) {
      image.data[i] = image.data[i]! < least ? 0 : 255
    }

    layer.putImageData(image, 0, 0)
    context.globalAlpha = shape.alpha
    context.drawImage(canvas, 0, 0, size, size)
  }

  context.globalAlpha = 1
  context.imageSmoothingEnabled = true
}

/** Write shapes as a standalone SVG document. */
function flatSvg(shapes: readonly FlatShape[], framing: Framing, size: number): string {
  const defs: string[] = []

  function paint(color: FlatShape['color']) {
    if (typeof color === 'string') {
      return color
    }

    const id = `g${defs.length}`
    const { colors, from, to } = color
    defs.push(
      `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${from}" x2="0" y2="${to}">` +
        `<stop stop-color="${colors[0]}"/><stop offset="1" stop-color="${colors[1]}"/></linearGradient>`,
    )

    return `url(#${id})`
  }

  const body = shapes
    .map(({ d, color, alpha, width, hollow }) => {
      const opacity = alpha < 0.995 ? ` opacity="${r2(alpha)}"` : ''

      if (width === undefined) {
        return `<path d="${d}" fill="${paint(color)}"${hollow ? ' fill-rule="evenodd"' : ''}${opacity}/>`
      }

      return (
        `<path d="${d}" fill="none" stroke="${paint(color)}" stroke-width="${width}" ` +
        `stroke-linecap="round" stroke-linejoin="round"${opacity}/>`
      )
    })
    .join('')
  const box = [framing.x * UNIT, framing.y * UNIT, framing.size * UNIT, framing.size * UNIT]
    .map(r2)
    .join(' ')

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${box}">` +
    `${defs.length > 0 ? `<defs>${defs.join('')}</defs>` : ''}${body}</svg>`
  )
}

export { FULL, UNIT, drawFlat, flatSvg, frameFull, framePeek, paintFlat, paintPixels }
export type { FlatOptions, FlatPalette, FlatShape, Framing }
