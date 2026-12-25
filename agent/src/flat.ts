import { clamp, closedPath, lerp, r2, radiusAtAngle } from '@meowsora/bloub-core/internal'
import { blendRamp, toHex } from './ramp.js'
import { WIRE_POINTS, deform } from './pose.js'
import type { Point } from '@meowsora/bloub-core/internal'
import type { Figure } from './figure.js'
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

/** Outline of an eye with its curve and lid applied, in the same way as the felt shader. */
function eyePath(pose: Pose, eye: EyePose, grow = 1): string {
  const ex = (eye.width / 2) * grow
  const ey = (eye.height / 2) * grow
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

  return closedPath(points)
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

function shade(wire: WirePose, tones: readonly Ramp[]): string {
  let color = tones[0]!
  let total = 0

  for (const [i, tone] of tones.entries()) {
    const share = wire.tones[i] ?? 0

    if (share > 0.001) {
      total += share
      color = blendRamp(color, tone, share / total)
    }
  }

  return toHex(color.base)
}

/** Describe a pose as a short list of shapes from back to front. */
function drawFlat(pose: Pose, palette: FlatPalette, options: FlatOptions = {}): FlatShape[] {
  const { mono, detail = false } = options
  const { figure } = pose
  const shapes: FlatShape[] = []

  for (const wire of pose.wires) {
    if (wire.alpha > 0.02 && wire.radius > 0.004) {
      const ball = wire.length < wire.radius * 0.4
      shapes.push({
        d: wirePath(wire),
        color: mono ?? shade(wire, palette.tones),
        alpha: clamp(wire.alpha),
        width: r2(wire.radius * (ball ? 2.35 : 2.05) * UNIT),
      })
    }
  }

  const body = bodyPath(pose, detail)
  const eyes = pose.eyes.map((eye) => eyePath(pose, eye))

  if (mono) {
    shapes.push({
      d: body + eyes.join(''),
      color: mono,
      alpha: 1,
      hollow: true,
    })

    return shapes
  }

  const { coat } = palette
  const light = toHex(blendRamp(coat, { ...coat, base: coat.tip }, 0.34).base)
  const dim = clamp(1.15 - pose.fur.exposure) * 1.2
  const dark = toHex(blendRamp(coat, { ...coat, base: coat.deep }, 0.12 + dim).base)
  const isClear = figure.surface === 'jelly'
  shapes.push({
    d: body,
    color: {
      // Light gathers at the bottom of a clear body.
      colors: isClear ? [dark, light] : [light, dark],
      from: r2((figure.top - 0.12) * UNIT),
      to: 96,
    },
    alpha: 1,
  })

  if (isClear && detail) {
    shapes.push(...drawGloss(pose))
  }

  for (const d of eyes) {
    shapes.push({
      d,
      color: toHex(palette.felt),
      alpha: 1,
    })
  }

  return shapes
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
  context.lineCap = 'round'
  context.lineJoin = 'round'

  for (const { d, color, alpha, width, hollow } of shapes) {
    const path = new Path2D(d)
    let paint: string | CanvasGradient

    if (typeof color === 'string') {
      paint = color
    } else {
      paint = context.createLinearGradient(0, color.from, 0, color.to)
      paint.addColorStop(0, color.colors[0])
      paint.addColorStop(1, color.colors[1])
    }

    context.globalAlpha = alpha

    if (width === undefined) {
      context.fillStyle = paint
      context.fill(path, hollow ? 'evenodd' : 'nonzero')
    } else {
      context.strokeStyle = paint
      context.lineWidth = width
      context.stroke(path)
    }
  }

  context.globalAlpha = 1
  context.setTransform(1, 0, 0, 1, 0, 0)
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

export { FULL, UNIT, drawFlat, flatSvg, framePeek, paintFlat }
export type { FlatOptions, FlatPalette, FlatShape, Framing }
