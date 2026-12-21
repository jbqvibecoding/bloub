import { arcRender } from './decor.js'
import type { ArcRender, DotRender } from './decor.js'
import { DEFAULT_EXPRESSION, EXPRESSION_BY_ID, blendExpression, blendFace } from './expressions.js'
import type { BotExpression } from './expressions.js'
import { eyeOffset, eyeVisibility, projectEyes } from './eyeFit.js'
import { blinkScale, liveliness } from './face.js'
import { TAU, clamp, easings, lerp, r2, r4 } from './math.js'
import { blend, capsulePath, closedPath, radiusAtAngle, toPoints } from './contour.js'
import type { Point, Silhouette } from './contour.js'
import { DEFAULT_SHAPE, SHAPE_BY_ID } from './shapes.js'
import { rotationAt, STATE_BY_ID } from './states.js'
import type { Pose, StateDef, StateId } from './states.js'

/** An eye projected onto the visible side of the avatar. */
interface RenderedEye {
  /** Original eye index, including when the other eye is hidden. */
  readonly side: 0 | 1
  /** Full-precision SVG matrix coefficients for geometry and texture calculations. */
  readonly coefficients: readonly [number, number, number, number, number, number]
  /** SVG path data for the eye before projection. */
  d: string
  /** SVG transform that positions, rotates and scales the eye. */
  matrix: string
  /** Opacity after fading the eye near the silhouette edge. */
  alpha: number
  /** Untransformed width in SVG units. */
  w: number
  /** Untransformed height in SVG units. */
  h: number
  /** Vertical scale including the current blink. */
  open: number
  /** Vertical scale of the expression before blinking. */
  rest: number
}

/** Drawing instructions for one sample of the animation. Positions and sizes use SVG units. */
interface BotFrame {
  /** SVG path data for the body outline, computed on first access. */
  readonly bodyPath: string
  /** Opacity of the body from 0 to 1. */
  bodyAlpha: number
  /** Visible eyes in drawing order. Eyes facing away from the viewer are omitted. */
  eyes: RenderedEye[]
  /** Visible particles, including any custom paths and color overrides. */
  dots: DotRender[]
  /** Draw particles before the body when true. */
  dotsBehind: boolean
  /** Orbit paths split into back and front segments for layering around the body. */
  arcs: ArcRender[]
  /** Center and radius of the notification badge, or `null` when absent. */
  notif: { x: number; y: number; r: number } | null
  /** Center and radius of the circular cutout around the badge, or `null` when absent. */
  notch: { x: number; y: number; r: number } | null
}

/** Gaze override applied on top of a pose or expression. */
interface Look {
  /** Target horizontal rotation in degrees. */
  yaw: number
  /** Target vertical rotation in degrees. */
  pitch: number
  /** Blend from the pose direction at 0 to the target direction at 1. */
  mix: number
  /** Additional rotation in degrees subtracted from yaw after blending. */
  spin: number
  /** Automatic gaze drift multiplier. Use 0 to disable drift. */
  wander: number
  /** Blink strength from 0 (disabled) to 1 (full). Defaults to 1. */
  blink?: number
}

interface Morph<T> {
  from: T
  to: T
  at: number
  sources: Map<T, number>
}

const EYE_SIDES = [0, 1] as const

const FORCED_BLINK = 0.2
const CIRCLE = SHAPE_BY_ID.get(DEFAULT_SHAPE)!.radii
const NEUTRAL = EXPRESSION_BY_ID.get(DEFAULT_EXPRESSION)!
const VISIBLE = 0.01

const NO_LOOK: Look = {
  yaw: 0,
  pitch: 0,
  mix: 0,
  spin: 0,
  wander: 1,
}

function lerpLook(a: Look, b: Look, t: number): Look {
  // Interpolate each target's contribution to the pose, including its weight.
  const mix = lerp(a.mix, b.mix, t)
  const weight = mix > 0 ? (b.mix * t) / mix : t

  return {
    yaw: lerp(a.yaw, b.yaw, weight),
    pitch: lerp(a.pitch, b.pitch, weight),
    mix,
    spin: lerp(a.spin, b.spin, t),
    wander: lerp(a.wander, b.wander, t),
    ...(a.blink === undefined && b.blink === undefined
      ? {}
      : { blink: lerp(a.blink ?? 1, b.blink ?? 1, t) }),
  }
}

function morph<T>(value: T): Morph<T> {
  return {
    from: value,
    to: value,
    at: -Infinity,
    sources: new Map(),
  }
}

function progress(now: number, at: number) {
  return easings.easeOutQuint(clamp((now - at) / BotEngine.SHAPE_MORPH))
}

// Keep source profiles and weights so interrupted morphs can reuse cached eye corrections.
function retarget<T>(track: Morph<T>, to: T, now: number, visible: T) {
  if (track.to === to) {
    return
  }

  const t = progress(now, track.at)

  for (const [source, weight] of track.sources) {
    const remaining = weight * (1 - t)

    if (remaining > 1e-9) {
      track.sources.set(source, remaining)
    } else {
      track.sources.delete(source)
    }
  }

  if (t > 0) {
    track.sources.set(track.to, (track.sources.get(track.to) ?? 0) + t)
  }

  track.from = visible
  track.to = to
  track.at = now
}

function morphOffset<T>(track: Morph<T>, now: number, read: (value: T) => Point): Point {
  const end = read(track.to)

  if (now - track.at >= BotEngine.SHAPE_MORPH) {
    return end
  }

  let x = 0
  let y = 0

  for (const [source, weight] of track.sources) {
    const point = read(source)
    x += point.x * weight
    y += point.y * weight
  }

  const t = progress(now, track.at)

  return { x: lerp(x, end.x, t), y: lerp(y, end.y, t) }
}

function blendPose(a: Pose, b: Pose, t: number, turnOffset: number): Pose {
  const out = 1 - t
  const badge = a.notif ?? b.notif

  return {
    sil: blend(a.sil, b.sil, t, turnOffset),
    offX: lerp(a.offX, b.offX, t),
    offY: lerp(a.offY, b.offY, t),
    ...blendFace(a, b, t),
    eyeAlpha: lerp(a.eyeAlpha, b.eyeAlpha, t),
    bodyAlpha: lerp(a.bodyAlpha, b.bodyAlpha, t),
    dots: [
      ...a.dots.map((d) => ({ ...d, opacity: d.opacity * out })),
      ...b.dots.map((d) => ({ ...d, opacity: d.opacity * t })),
    ],
    arcs: [
      ...a.arcs.map((r, i) => ({ ...r, id: `a${i}`, opacity: r.opacity * out })),
      ...b.arcs.map((r) => ({ ...r, id: `b${r.id}`, opacity: r.opacity * t })),
    ],
    notif: badge
      ? {
          ...badge,
          r: lerp(a.notif?.r ?? 0, b.notif?.r ?? 0, t),
          notch: lerp(a.notif?.notch ?? 0, b.notif?.notch ?? 0, t),
        }
      : null,
    dotsBehind: t < 0.5 ? a.dotsBehind : b.dotsBehind,
  }
}

/**
 * Samples avatar geometry without a DOM or animation loop. Pass times in seconds on the same clock
 * when changing state and sampling frames.
 *
 * @example
 * ```ts
 * import { BotEngine } from '@meowsora/bloub-core'
 *
 * const engine = new BotEngine()
 * engine.setState('wink', 1)
 * const frame = engine.sample(1.5)
 * ```
 */
class BotEngine {
  /** Resting body radius in output units. */
  readonly scale: number

  private cur: StateId
  private prev: StateId | null = null
  private frozenStart: Pose | null = null
  private frozenOffset: { x: number; y: number } | null = null

  private tCur = 0
  private tPrev = 0
  private posePhase = 0
  private previousPosePhase = 0
  private blinkAt = -Infinity
  private turnOffset = 0

  private pts: Point[] = []
  private shape: Morph<readonly number[]>
  private expression: Morph<BotExpression>

  private look: Look = NO_LOOK
  private lookPrev: Look = NO_LOOK
  private lookAt = -10
  private lookMorph = 0.24

  /** Duration of shape and expression transitions in seconds. */
  static readonly SHAPE_MORPH = 0.45

  /** Default duration of a gaze transition in seconds. */
  static readonly LOOK_MORPH = 0.24

  /**
   * Initialize the engine at time zero.
   *
   * @param scale - Resting radius in output units. Defaults to 100.
   * @param initial - Starting state. Defaults to `idle`.
   * @param shape - Sampled radii from a `BotShape`, or `null` for the state silhouette.
   * @param expression - Base face, or `null` for the state face.
   */
  constructor(
    scale = 100,
    initial: StateId = 'idle',
    shape: readonly number[] | null = null,
    expression: BotExpression | null = null,
  ) {
    this.scale = scale
    this.cur = initial
    this.shape = morph(shape ?? CIRCLE)
    this.expression = morph(expression ?? NEUTRAL)
  }

  /** Change the base face at `now` seconds (default 0). Pass `null` to use the state's own face. */
  setExpression(expression: BotExpression | null, now = 0) {
    retarget(this.expression, expression ?? NEUTRAL, now, this.exprAtTime(now))
  }

  private exprAtTime(now: number): BotExpression {
    const { from, to, at } = this.expression

    return now - at >= BotEngine.SHAPE_MORPH ? to : blendExpression(from, to, progress(now, at))
  }

  /**
   * Change the base shape at `now` seconds (default 0). Pass `null` to use the state's own shape.
   * Reuse radius arrays to share eye placement corrections between avatars.
   */
  setShape(radii: readonly number[] | null, now = 0) {
    retarget(this.shape, radii ?? CIRCLE, now, this.shapeAtTime(now))
  }

  private shapeAtTime(now: number): readonly number[] {
    const { from, to, at } = this.shape

    if (now - at >= BotEngine.SHAPE_MORPH) {
      return to
    }

    const t = progress(now, at)

    return to.map((r, i) => lerp(from[i] ?? r, r, t))
  }

  /**
   * Blend toward a gaze target starting at `now` seconds. Pass `null` to restore natural gaze.
   * The optional `morph` duration is in seconds and defaults to `BotEngine.LOOK_MORPH`. Use zero to snap.
   */
  setLook(look: Look | null, now: number, morph = BotEngine.LOOK_MORPH) {
    if (
      look &&
      !Number.isFinite(look.yaw + look.pitch + look.mix + look.spin + look.wander + (look.blink ?? 1))
    ) {
      return
    }

    this.lookPrev = this.lookAtTime(now)
    this.look = look ?? NO_LOOK
    this.lookAt = now
    this.lookMorph = morph
  }

  private lookAtTime(now: number): Look {
    if (this.lookMorph <= 0) {
      return this.look
    }

    const k = (now - this.lookAt) / this.lookMorph

    if (k >= 1) {
      return this.look
    }

    return lerpLook(this.lookPrev, this.look, easings.easeOutQuint(clamp(k)))
  }

  private posed(def: StateDef, t: number, shape: readonly number[], expr: BotExpression): Pose {
    let pose = def.pose(t)

    if (def.baseBody && shape !== CIRCLE) {
      pose = {
        ...pose,
        sil: {
          ...pose.sil,
          radii: shape,
        },
      }
    }

    if (def.baseFace && expr !== NEUTRAL) {
      pose = {
        ...pose,
        gaze: expr.gaze,
        split: expr.split,
        eyes: expr.eyes,
      }
    }

    return pose
  }

  private offsetAtTime(now: number, state: StateId, look: Look): Point {
    return morphOffset(this.shape, now, (radii) =>
      morphOffset(this.expression, now, (expr) => eyeOffset(radii, state, expr, look)),
    )
  }

  /** Current target state, including during a transition. */
  get state(): StateId {
    return this.cur
  }

  /**
   * Check whether state, shape and expression transitions and blinks have settled at `now` seconds.
   * Gaze and custom layer animations can still be running.
   */
  quiet(now: number): boolean {
    const morph = STATE_BY_ID.get(this.cur)!.morph

    if (now - this.tCur < morph) {
      return false
    }

    if (now - this.shape.at < BotEngine.SHAPE_MORPH || now - this.expression.at < BotEngine.SHAPE_MORPH) {
      return false
    }

    if (now - this.blinkAt < FORCED_BLINK) {
      return false
    }

    return this.lookAtTime(now).blink === 0 || liveliness(now).lid >= 1
  }

  /** Restart the given state at `now` seconds without blending from the previous pose. */
  reset(id: StateId, now: number) {
    this.cur = id
    this.prev = null
    this.frozenStart = null
    this.frozenOffset = null
    this.tCur = now
    this.tPrev = now
    this.posePhase = 0
    this.previousPosePhase = 0
    this.blinkAt = -Infinity
  }

  /** Set the current pose's elapsed seconds at `now` without restarting its entry transition. */
  setPoseTime(elapsed: number, now: number) {
    this.posePhase = elapsed - (now - this.tCur)
  }

  private origin(now: number, shape: readonly number[], expr: BotExpression): Pose | null {
    if (this.frozenStart) {
      return this.frozenStart
    }

    if (!this.prev) {
      return null
    }

    const prevDef = STATE_BY_ID.get(this.prev)!

    return this.posed(prevDef, Math.max(0, now - this.tPrev + this.previousPosePhase), shape, expr)
  }

  private blendedPose(now: number): Pose {
    const def = STATE_BY_ID.get(this.cur)!
    const shape = this.shapeAtTime(now)
    const expr = this.exprAtTime(now)
    const pose = this.posed(def, Math.max(0, now - this.tCur + this.posePhase), shape, expr)
    const since = now - this.tCur

    if (since >= def.morph) {
      return pose
    }

    const origin = this.origin(now, shape, expr)

    if (!origin) {
      return pose
    }

    return blendPose(origin, pose, easings.easeOutQuint(clamp(since / def.morph)), this.turnOffset)
  }

  private blendedOffset(now: number, look: Look): { x: number; y: number } {
    const def = STATE_BY_ID.get(this.cur)!
    const offset = this.offsetAtTime(now, this.cur, look)
    const since = now - this.tCur

    if (since >= def.morph || !this.prev) {
      return offset
    }

    const before = this.frozenOffset ?? this.offsetAtTime(now, this.prev, look)
    const ratio = easings.easeOutQuint(clamp(since / def.morph))

    return { x: lerp(before.x, offset.x, ratio), y: lerp(before.y, offset.y, ratio) }
  }

  /**
   * Transition from the visible pose to a new state. Selecting the current state has no effect.
   *
   * @param id - Target state.
   * @param now - Transition start time in seconds.
   * @param posePhase - Offset into the target pose in seconds. Defaults to zero.
   */
  setState(id: StateId, now: number, posePhase = 0) {
    if (id === this.cur) {
      return
    }

    const current = STATE_BY_ID.get(this.cur)!
    const next = STATE_BY_ID.get(id)!
    const interrupted = this.prev !== null && now - this.tCur < current.morph
    this.frozenStart = interrupted ? this.blendedPose(now) : null
    this.frozenOffset = interrupted ? this.blendedOffset(now, this.lookAtTime(now)) : null

    if (this.frozenStart) {
      // Outgoing effects will only fade further during the next transition.
      this.frozenStart.arcs = this.frozenStart.arcs.filter((arc) => arc.opacity > VISIBLE)
      this.frozenStart.dots = this.frozenStart.dots.filter((dot) => dot.opacity > VISIBLE)
    }

    // Choose the shortest arc once. Either endpoint can keep spinning through a half turn.
    const source =
      this.frozenStart?.sil.rot ?? rotationAt(this.cur, Math.max(0, now - this.tCur + this.posePhase))
    const target = rotationAt(id, Math.max(0, posePhase))
    this.turnOffset = TAU * Math.round((source - target) / TAU)

    this.prev = this.cur
    this.tPrev = this.tCur
    this.previousPosePhase = this.posePhase
    this.posePhase = posePhase
    this.cur = id
    this.tCur = now

    if (next.blinkIn && now - this.blinkAt >= FORCED_BLINK) {
      this.blinkAt = now
    }
  }

  /** Sample a frame at `now` seconds. Sampling does not advance the clock or change the active state. */
  sample(now: number): BotFrame {
    const R = this.scale
    const pose = this.blendedPose(now)
    const alive = pose.eyeAlpha > VISIBLE
    const look = this.lookAtTime(now)
    const offset = this.blendedOffset(now, look)

    const life = liveliness(now, {
      wander: alive ? look.wander : 0,
      blink: alive,
    })

    const gaze = {
      yaw: lerp(pose.gaze.yaw, look.yaw, look.mix) + life.dYaw - look.spin,
      pitch: lerp(pose.gaze.pitch, look.pitch, look.mix) + life.dPitch,
      roll: pose.gaze.roll + life.dRoll,
    }

    const forced = clamp((now - this.blinkAt) / FORCED_BLINK)
    const forcedLid = forced < 1 ? Math.abs(forced * 2 - 1) : 1
    const closed = Math.min(life.lid, forcedLid)

    const lid = look.blink === undefined || look.blink === 1 ? closed : 1 - (1 - closed) * clamp(look.blink)

    const offX = pose.offX + life.driftX
    const offY = pose.offY + life.driftY

    const sil: Silhouette = {
      ...pose.sil,
      cx: pose.sil.cx + offX,
      cy: pose.sil.cy + offY,
      sy: pose.sil.sy * life.breath,
    }

    const silhouette: Silhouette = { ...sil, radii: sil.radii.slice() }
    let contour: string | undefined

    const tracePath = () => (contour ??= closedPath(toPoints(silhouette, R, this.pts)))

    function bodyRadius(x: number, y: number) {
      return radiusAtAngle(pose.sil.radii, Math.atan2(y, x) - pose.sil.rot)
    }

    const eyes: RenderedEye[] = []

    if (alive) {
      const poses = projectEyes({ gaze, eyes: pose.eyes, split: pose.split }, pose.sil, R)

      for (const i of EYE_SIDES) {
        const e = poses[i]
        const visibility = eyeVisibility(e.depth)

        if (!visibility) {
          continue
        }

        const cfg = pose.eyes[i]
        const k = blinkScale(Math.min(lid, cfg.open))

        const x = e.x + (offX + offset.x) * R
        const y = e.y + (offY + offset.y) * R
        const b = e.b * k
        const d = e.d * k

        eyes.push({
          side: i,
          coefficients: [e.a, b, e.c, d, x, y],
          d: capsulePath(cfg.w * R, cfg.h * R),
          w: cfg.w * R,
          h: cfg.h * R,
          matrix: `matrix(${r4(e.a)},${r4(b)},${r4(e.c)},${r4(d)},${r2(x)},${r2(y)})`,
          open: k,
          rest: blinkScale(cfg.open),
          alpha: pose.eyeAlpha * visibility,
        })
      }
    }

    const dots = pose.dots
      .filter((p) => p.opacity > VISIBLE && p.r > 0.0005)
      .map((p) => ({
        ...p,
        x: (p.x + offX) * R,
        y: (p.y + offY) * R,
        r: p.r * R,
      }))

    const nFit = pose.notif ? bodyRadius(pose.notif.x, pose.notif.y) : 1
    const nx = pose.notif ? (pose.notif.x * nFit + offX) * R : 0
    const ny = pose.notif ? (pose.notif.y * nFit + offY) * R : 0
    const notif = pose.notif ? { x: nx, y: ny, r: pose.notif.r * R } : null
    const notch = pose.notif ? { x: nx, y: ny, r: pose.notif.notch * R } : null

    return {
      get bodyPath() {
        return tracePath()
      },
      bodyAlpha: pose.bodyAlpha,
      eyes,
      dots,
      dotsBehind: pose.dotsBehind,
      arcs: pose.arcs
        .filter((a) => a.opacity > VISIBLE)
        .map((a) => arcRender(a.seed, a.t, R, a.id, a.opacity)),
      notif,
      notch,
    }
  }
}

export { BotEngine, lerpLook }
export type { RenderedEye, BotFrame, Look }
