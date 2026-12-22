import type { BotFrame } from '../engine/engine.js'
import type { GazeScript } from '../engine/gaze.js'
import type { BotExpression, ExpressionId } from '../engine/expressions.js'
import type { ShapeId } from '../engine/shapes.js'
import type { Block } from '../engine/cycles.js'
import type { StateId } from '../engine/states.js'
import type { PlaybackOptions } from './options.js'

/** Common playback lifecycle used by both flat and textured avatars. */
interface Player<Props, Frame> {
  frame(): Frame
  subscribe(notify: () => void): () => void
  update(props: Props): void
  mount(element: SVGSVGElement): () => void
  /** Stop callbacks and disable controls if the avatar unmounts before `mount` returns. */
  disconnect?(): void
  observe(element: SVGSVGElement): () => void
}

/** Imperative controls available through the `BloubBot` ref. Calls after unmount have no effect. */
interface BloubBotRef {
  /** The mounted root SVG element. */
  readonly svg: SVGSVGElement

  /**
   * Select a cycle block for playback. Use `renderAt` to draw a frame while frozen.
   *
   * @param index - Zero-based block index.
   * @param offset - Elapsed seconds within the block. Defaults to zero.
   */
  seek(index: number, offset?: number): void

  /** Draw a frame at the given cycle time in seconds without advancing the playback clock. */
  renderAt(seconds: number): void
}

/** Frame data and timing controls for a custom SVG layer. */
interface BotLayerContext {
  /** Read the frame for the current render. */
  frame: () => BotFrame
  /** Read the sampled time in seconds, including a frozen or manually rendered time. */
  time: () => number
  /** Read the live playback clock in seconds. Manual renders do not advance it. */
  clock: () => number
  /**
   * Delay pausing by this many seconds of playback time so a layer can finish its transition.
   * Zero and negative values have no effect, so a layer can pass its remaining time on every draw.
   */
  hold: (seconds: number) => void
  /** Read the resolved body color as a six-digit hex string. */
  ink: () => string
  /** Instance ID for namespacing SVG masks, gradients and filters. */
  uid: string
}

/** Appearance, playback controls and event handlers for `BloubBot`. */
interface AvatarProps extends PlaybackOptions {
  /** Width and height of the SVG in CSS pixels. Defaults to 320. */
  size?: number
  /** Resting body shape for states that use the base body. Defaults to `circle`. */
  shape?: ShapeId
  /** Body color as a palette name or `#RRGGBB`. Defaults to `ink`. */
  color?: string
  /** Preset ID or custom face for `idle` and `swirl`. Defaults to `neutral`. */
  expression?: ExpressionId | BotExpression
  /** CSS color behind the eye cutouts and distant particles. Defaults to `#f9f9f9`. */
  paper?: string
  /** Accessible name for the SVG. Defaults to "Animated Bloub avatar". */
  ariaLabel?: string
  /** Ordered playback blocks. Defaults to `defaultCycle().blocks`. An empty cycle uses `state` or `idle`. */
  cycle?: readonly Block[]
  /** Track a non-touch pointer in `idle` and `swirl`. Enabling this takes priority over `gaze`. */
  follow?: boolean
  /** Compute a look from seconds since the script started. Pass `null` to clear it. */
  gaze?: GazeScript | null
  /** Zero-based cycle index. Changing it selects the new block from its start. */
  block?: number
  /** Animation to display independently of a cycle. Defaults to `idle` when used on its own. */
  state?: StateId
  /** Advance through the cycle on repeat. Defaults to `false`, which still animates the current state. */
  playing?: boolean
  /** Seconds into the block on mount or when playback resumes. Changing this alone does not seek. */
  elapsed?: number
  /** Reports index changes from seeking, advancing playback or shortening the cycle. */
  onBlockChange?: (value: number) => void
  /** Receives the state on block entry and when `renderAt` first previews a block or changes blocks. */
  onStateChange?: (value: StateId) => void
  /** Receives elapsed seconds on block entry and on each tick while the cycle advances. */
  onElapsedChange?: (value: number) => void
  /** Texture key for an immediate face change. A new key skips the shape and expression morph. */
  cut?: string
}

export type { Player, AvatarProps, BloubBotRef, BotLayerContext }
