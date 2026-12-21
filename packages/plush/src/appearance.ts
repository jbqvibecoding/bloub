import { DEFAULT_EXPRESSION, EXPRESSIONS, inkColor } from '@meowsora/bloub-core'
import { EXPRESSION_BY_ID, SHAPE_BY_ID } from '@meowsora/bloub-core/internal'
import type { BotExpression, ExpressionId, EyeCfg } from '@meowsora/bloub-core'
import { GENERIC_PAD, PLUSH_CHARACTER_BY_ID, shapeBody } from './catalogue.js'
import type { PlushCharacterId, PlushPad, PlushShapeId, PlushState } from './catalogue.js'
import type { PlushTransition } from './transition.js'

/** Appearance, texture loading and playback controls for `PlushBot`. */
interface PlushProps {
  /** Preset that overrides `shape` and `color` and supplies the default face. */
  character?: PlushCharacterId
  /** Body shape when no character is selected. Defaults to `circle`. */
  shape?: PlushShapeId
  /** Tint for a custom shape as a palette name or `#RRGGBB`. Defaults to `ink`. */
  color?: string
  /** Plush animation to display. Defaults to `idle`. */
  state?: PlushState
  /** Preset ID or custom face for `idle` and `thinking`. Other states supply their own expressions. */
  expression?: ExpressionId | BotExpression
  /** How to switch characters, shapes or colors. Defaults to `flip`. Use `cut` to skip the animation. */
  transition?: PlushTransition
  /** Set eye size and spacing manually. Omit to adapt narrow eyes to size, use 1 for no widening or 0 to hide. */
  eyeScale?: number
  /** Width and height of the SVG in CSS pixels. Defaults to 320. */
  size?: number
  /** Maximum frames per second. Omit or pass zero to use the browser's refresh rate. */
  fps?: number
  /** Suspend playback offscreen or in a hidden tab. Defaults to `true`. */
  autoPause?: boolean
  /** Stop at rest after transitions settle. Active pointer tracking keeps the clock running. */
  paused?: boolean
  /** Sample at a fixed time in seconds. Body changes skip their transition while frozen. */
  frozenAt?: number
  /** Follow a non-touch pointer while `idle`. Other states keep their own gaze. */
  follow?: boolean
  /** Starting offset in seconds, read once on mount and ignored when `frozenAt` is set. */
  initialPhase?: number
  /**
   * Public URL prefix for the WebP files. Include the trailing slash, as in `/images/`.
   * This lets the server render preset character images. Custom colors still require browser tinting.
   */
  assetBase?: string
  /** Accessible name for the SVG. Defaults to "Animated plush Bloub avatar". */
  ariaLabel?: string
}

interface BodySpec {
  url: string | null
  crossOrigin?: 'anonymous'
  radii: readonly number[]
  key: string
  ink: string
  href: (file: string) => string
  shape: PlushShapeId
  pads: readonly [PlushPad, PlushPad]
  face: BotExpression | null
}

const genericPads = [GENERIC_PAD, GENERIC_PAD] as const
const NEUTRAL = EXPRESSION_BY_ID.get(DEFAULT_EXPRESSION)!

function widen(eye: EyeCfg, gain: number): EyeCfg {
  return { ...eye, w: eye.w * (1 + gain), h: eye.h * (1 + gain * 0.33) }
}

// Bloub v0.7.1 (MIT). Share each size across renders so eye offsets stay cached.
function sizesFor(preset: BotExpression) {
  const face = preset === NEUTRAL ? { ...preset, gaze: { yaw: 12, pitch: 9, roll: -9 } } : preset
  const [left, right] = face.eyes
  const narrow = Math.max(left.w, right.w) <= 0.24

  function variant(gain: number): BotExpression {
    return narrow ? { ...face, eyes: [widen(left, gain), widen(right, gain)] } : face
  }

  return { tiny: variant(0.34), small: variant(0.22), medium: variant(0.15), large: face }
}

const faces = new Map(EXPRESSIONS.map((face) => [face.id, sizesFor(face)]))

function plushExpression(
  character: BotExpression | null,
  expression?: ExpressionId | BotExpression | null,
  size?: number,
): BotExpression {
  const requested = expression ?? character ?? DEFAULT_EXPRESSION

  if (typeof requested === 'object') {
    return requested
  }

  if (character) {
    return EXPRESSION_BY_ID.get(requested) ?? NEUTRAL
  }

  const face = faces.get(requested) ?? faces.get(DEFAULT_EXPRESSION)!

  if (size === undefined || size > 70) {
    return face.large
  }

  return size <= 20 ? face.tiny : size <= 32 ? face.small : face.medium
}

function describeBody(props: PlushProps, assets: Readonly<Record<string, string>>) {
  const character = props.character ? PLUSH_CHARACTER_BY_ID.get(props.character) : undefined
  const shape = character?.shape ?? props.shape ?? 'circle'
  const ink = character?.ink ?? inkColor(props.color).toLowerCase()
  const base = props.assetBase
  const href = (file: string) => (base ? `${base}${file}` : (assets[file] ?? ''))
  const source = href(character?.body ?? shapeBody(shape))
  const body: BodySpec = {
    key: `${ink}|${source}`,
    ink,
    href,
    url: character ? source : null,
    shape,
    radii: SHAPE_BY_ID.get(shape)?.radii ?? [],
    pads: character?.pads ?? genericPads,
    face: character?.face ?? null,
  }

  return { body, source, character }
}

export { NEUTRAL, describeBody, plushExpression }
export type { BodySpec, PlushProps }
