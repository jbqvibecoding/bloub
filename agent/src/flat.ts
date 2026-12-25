import { TAU, clamp, closedPath, lerp, r2 } from '@meowsora/bloub-core/internal'
import { BODY_RADII } from './body.js'
import { blendRamp, toHex } from './ramp.js'
import { WIRE_POINTS, deform } from './pose.js'
import type { Point } from '@meowsora/bloub-core/internal'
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

/** One shape of the flat drawing. Coordinates are in hundredths of a body unit. */
interface FlatShape {
  d: string
  /** CSS color, or a pair of colors from top to bottom. */
  color: string | readonly [string, string]
  alpha: number
  /** Stroke width. Filled shapes have none. */
  width?: number
  /** Fill only the area covered an odd number of times. */
  hollow?: boolean
}

interface FlatOptions {
  /** Draw tufts along the outline. Leave them out below about 40 pixels. */
  tufts?: boolean
  /** Use one color and cut the eyes out, for menu bars and notification areas. */
  mono?: string
}

/** The whole character with room for every symbol above its head. */
const FULL: Framing = { x: -1.5, y: -1.9, size: 3 }

/** The head peeking over the lower edge, for menu bars. Pair it with `optics.peek`. */
const PEEK: Framing = { x: -1.06, y: -2.03, size: 2.12 }

const UNIT = 100

const TUFTS = 38

const EYE_POINTS = 40

/** Top and bottom of the gradient, which spans the resting body. */
const SPAN = [-105, 96] as const

/** Whether a point touches the resting body or the antenna. The native companions repeat this test. */
function touchesBody(x: number, y: number) {
  return Math.hypot(x / 1.1, (y - 0.02) / 1.02) <= 1 || (Math.abs(x) < 0.4 && y > -1.75 && y < 0)
}

function outline(pose: Pose, inset = 1): Point[] {
  return BODY_RADII.map((radius, i) => {
    const angle = (i / BODY_RADII.length) * TAU
    const [x, y] = deform(pose.body, Math.cos(angle) * radius * inset, Math.sin(angle) * radius * inset)

    return {
      x: x * UNIT,
      y: y * UNIT,
    }
  })
}

// Curve from one tuft to the next, with each tip leaning along the coat.
function tuftedPath(pose: Pose): string {
  const { fur } = pose
  const base = outline(pose, 1.02)
  const count = base.length

  function along(t: number) {
    const at = (((t % 1) + 1) % 1) * count
    const i = Math.floor(at)
    const from = base[i % count]!
    const to = base[(i + 1) % count]!

    return {
      x: lerp(from.x, to.x, at - i),
      y: lerp(from.y, to.y, at - i),
    }
  }

  const start = along(0)
  let d = `M${r2(start.x)} ${r2(start.y)}`

  for (let i = 0; i < TUFTS; i++) {
    const from = along(i / TUFTS)
    const to = along((i + 1) / TUFTS)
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
  const { mono, tufts = false } = options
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

  const body = tufts ? tuftedPath(pose) : closedPath(outline(pose, 1.045))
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
  shapes.push({
    d: body,
    color: [
      toHex(blendRamp(coat, { ...coat, base: coat.tip }, 0.34).base),
      toHex(
        blendRamp(coat, { ...coat, base: coat.deep }, 0.12 + clamp(1.15 - pose.fur.exposure) * 1.2).base,
      ),
    ],
    alpha: 1,
  })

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
      paint = context.createLinearGradient(0, SPAN[0], 0, SPAN[1])
      paint.addColorStop(0, color[0])
      paint.addColorStop(1, color[1])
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
    defs.push(
      `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${SPAN[0]}" x2="0" y2="${SPAN[1]}">` +
        `<stop stop-color="${color[0]}"/><stop offset="1" stop-color="${color[1]}"/></linearGradient>`,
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

export { FULL, PEEK, UNIT, drawFlat, flatSvg, paintFlat, touchesBody }
export type { FlatOptions, FlatPalette, FlatShape, Framing }
