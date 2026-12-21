import type { Look } from './engine.js'
import type { BotExpression } from './expressions.js'
import { eyePoses } from './face.js'
import { radiusAtAngle } from './contour.js'
import type { Point } from './contour.js'
import { PITCH, PITCH_MAX, TURN, YAW_MAX } from './gaze.js'
import { clamp, lerp, TAU } from './math.js'
import { STATE_BY_ID } from './states.js'
import type { Pose, StateId } from './states.js'

type FaceGeometry = Pick<Pose, 'gaze' | 'split' | 'eyes'>
type Direction = -1 | 0 | 1

const YAW_DRIFT = 5.5 + 1.6
const PITCH_DRIFT = 4.2 + 1.3

// Fade the far eye out before its projected capsule becomes edge-on.
function eyeVisibility(depth: number) {
  return clamp((depth - 0.02) / 0.1)
}

// Project the eye centers and local axes together for fitting and rendering.
function projectEyes(face: FaceGeometry, sil: Pose['sil'], scale: number) {
  const poses = eyePoses(face.gaze, scale, face.split)
  const step = TAU / sil.radii.length
  let span = 0

  for (const [i, e] of poses.entries()) {
    const cfg = face.eyes[i]!
    const phi = ((cfg.tilt ?? 0) * Math.PI) / 180
    const cp = Math.cos(phi)
    const sp = Math.sin(phi)
    const { a, b, c, d } = e
    e.a = a * cp + c * sp
    e.b = b * cp + d * sp
    e.c = -a * sp + c * cp
    e.d = -b * sp + d * cp

    // Smooth the eye trajectory over sharp corners without changing the body outline.
    const angle = Math.atan2(e.y, e.x) - sil.rot
    const fit =
      (radiusAtAngle(sil.radii, angle - step) +
        2 * radiusAtAngle(sil.radii, angle) +
        radiusAtAngle(sil.radii, angle + step)) /
      4
    e.x *= fit
    e.y *= fit

    // Horizontal support of the projected capsule, including its rounded ends.
    const r = Math.min(cfg.w, cfg.h)
    span += Math.abs(e.a) * (cfg.w - r) + Math.abs(e.c) * (cfg.h - r) + r * Math.hypot(e.a, e.c)
  }

  const [left, right] = poses

  // Ease the spacing correction in as the far eye rotates into view.
  const visibility = eyeVisibility(Math.min(left.depth, right.depth))
  const halfGap = Math.max(0, ((span / 2 + 0.02) * scale - (right.x - left.x)) / 2) * visibility
  left.x -= halfGap
  right.x += halfGap

  return poses
}

// Allow for breathing, rounding and the curvature between consecutive samples.
const PADDING = 0.035
const WIDE_PADDING = 0.12
const ARC_STEPS = 16

function sampleEyes(out: Point[], face: FaceGeometry, sil: Pose['sil'], shift: Point) {
  const poses = projectEyes(face, sil, 1)

  for (const [i, e] of poses.entries()) {
    if (!eyeVisibility(e.depth)) {
      continue
    }

    const { w, h } = face.eyes[i]!
    const r = Math.min(w, h) / 2
    const dx = w / 2 - r
    const dy = h / 2 - r
    const cx = e.x + shift.x
    const cy = e.y + shift.y

    for (let j = 0; j < ARC_STEPS; j++) {
      const t = (TAU * (j + 0.5)) / ARC_STEPS
      const u = Math.cos(t)
      const v = Math.sin(t)
      const x = r * u + Math.sign(u) * dx
      const y = r * v + Math.sign(v) * dy
      out.push({ x: cx + e.a * x + e.c * y, y: cy + e.b * x + e.d * y })
    }
  }
}

// Push the whole face in from each protruding point, across all sampled directions.
// Compute once per shape and face so the correction stays fixed during gaze drift.
function solveOffsets(radii: readonly number[], points: Point[], padding: number): Point {
  let x = 0
  let y = 0

  for (let i = 0; i < 8; i++) {
    let moved = false

    for (const point of points) {
      const px = point.x + x
      const py = point.y + y
      const d = Math.hypot(px, py)
      const limit = Math.max(0, radiusAtAngle(radii, Math.atan2(py, px)) - padding)

      if (d > limit + 1e-5) {
        const excess = (d - limit) / d
        x -= px * excess
        y -= py * excess
        moved = true
      }
    }

    if (!moved) {
      break
    }
  }

  return { x, y }
}

const ZERO_OFFSET = { x: 0, y: 0 }

const offsets = new WeakMap<readonly number[], WeakMap<FaceGeometry, Partial<Record<Direction, Point>>>>()
const presets = new Map(
  [...STATE_BY_ID].filter(([, def]) => def.baseBody).map(([id, def]) => [id, def.pose(0)]),
)

// The tall eyes in the wide state cannot fit the full gaze range with one fixed translation.
// Reduce center travel by 1% of the radius per degree, preserving projection and size.
function wideOffset(base: Point, direction: Direction, yaw: number, pitch: number): Point {
  return {
    x: base.x - clamp(yaw - direction * TURN, -YAW_MAX, YAW_MAX) * 0.01,
    y: base.y + clamp(pitch - PITCH, -PITCH_MAX, PITCH_MAX) * 0.01,
  }
}

function computeOffset(
  face: FaceGeometry,
  radii: readonly number[],
  pose: Pose,
  direction: Direction,
  wide: boolean,
): Point {
  const points: Point[] = []
  const sil = { ...pose.sil, radii }
  const { yaw, pitch, roll } = face.gaze
  const center = direction ? direction * TURN : yaw
  const height = direction ? PITCH : pitch
  const dx = direction ? YAW_MAX : YAW_DRIFT
  const dy = direction ? PITCH_MAX : PITCH_DRIFT

  for (const yaw of [center - dx, center, center + dx]) {
    for (const pitch of [height - dy, height, height + dy]) {
      const shift = wide ? wideOffset(ZERO_OFFSET, direction, yaw, pitch) : ZERO_OFFSET
      sampleEyes(points, { ...face, gaze: { yaw, pitch, roll } }, sil, shift)
    }
  }

  return solveOffsets(radii, points, wide ? WIDE_PADDING : PADDING)
}

function blendPoint(a: Point, b: Point, t: number): Point {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) }
}

// Cache source expressions by identity. Blended and custom faces can reuse a preset ID.
function eyeOffset(radii: readonly number[], state: StateId, expr: BotExpression, look: Look): Point {
  const pose = presets.get(state)

  if (!pose) {
    return ZERO_OFFSET
  }

  const face = STATE_BY_ID.get(state)!.baseFace ? expr : pose
  let byFace = offsets.get(radii)

  if (!byFace) {
    byFace = new WeakMap()
    offsets.set(radii, byFace)
  }

  let cache = byFace.get(face)

  if (!cache) {
    cache = {}
    byFace.set(face, cache)
  }

  const fit = (direction: Direction) => {
    const wide = state === 'wide' && direction !== 0
    const offset = (cache[direction] ??= computeOffset(face, radii, pose, direction, wide))

    return wide ? wideOffset(offset, direction, look.yaw, look.pitch) : offset
  }

  if (look.mix === 0) {
    return fit(0)
  }

  // Pointer targets face left, while a plush thinking pose looks right.
  const t = clamp(0.5 + look.yaw / (2 * (TURN - YAW_MAX)))
  const target = t === 0 ? fit(-1) : t === 1 ? fit(1) : blendPoint(fit(-1), fit(1), t)

  return look.mix === 1 ? target : blendPoint(fit(0), target, look.mix)
}

export { eyeOffset, eyeVisibility, projectEyes }
