import {
  r4,
  DOT_PEAK,
  DOT_R,
  DOT_X,
  lerpLook,
  EXPRESSION_BY_ID,
  blinkScale,
  clamp,
  easings,
  lerp,
  TAU,
  dotPulse,
  STATE_BY_ID,
} from '@meowsora/bloub-core/internal'
import { BotEngine } from '@meowsora/bloub-core'
import type { RenderedEye, Look, BotExpression, StateId, GazeScript } from '@meowsora/bloub-core'
import type { PlushPad, PlushState } from './catalogue.js'

interface PadFade {
  from: readonly [PlushPad, PlushPad] | null
  at: number
  start: number
}

interface LidMask {
  x: number
  y: number
  s: number
  bands: {
    w: number
    h: number
    r: number
    alpha: number
  }[]
}

interface DotsTrack {
  phase: number
  at: number
  from: number
  on: boolean
  exit: number
}

interface PlushDot {
  x: number
  y: number
  r: number
  opacity: number
}

interface PlushZ {
  x: number
  y: number
  size: number
  opacity: number
}

function engineState(state: PlushState): StateId {
  return state === 'thinking' || state === 'asleep' || state === 'failed' ? 'idle' : state
}

function morphOf(state: PlushState): number {
  return STATE_BY_ID.get(state === 'asleep' ? 'sleep' : state === 'failed' ? 'idle' : state)!.morph
}

const REST_LOOK: Look = {
  yaw: 0,
  pitch: 0,
  mix: 0,
  spin: 0,
  wander: 0.4,
}

const THINK_LOOK: Look = {
  yaw: 18,
  pitch: 22,
  mix: 1,
  spin: 0,
  wander: 0.4,
}

const ASLEEP_LOOK: Look = {
  yaw: 0,
  pitch: 0,
  mix: 0,
  spin: 0,
  wander: 0.15,
  blink: 0,
}

function lookOf(state: PlushState): Look {
  return state === 'thinking' ? THINK_LOOK : state === 'asleep' ? ASLEEP_LOOK : REST_LOOK
}

function glide(from: Look, to: Look, duration: number): GazeScript {
  return (t) => lerpLook(from, to, easings.easeOutQuint(clamp(t / duration)))
}

const SHAKE_YAW = 12

const SHAKE = 0.8

function shake(t: number): number {
  return t <= 0 || t >= SHAKE
    ? 0
    : SHAKE_YAW * Math.sin((2 * TAU * t) / SHAKE) * Math.sin((Math.PI * t) / SHAKE)
}

function enter(from: Look, state: PlushState): GazeScript {
  const g = glide(from, lookOf(state), morphOf(state))

  if (state !== 'failed') {
    return g
  }

  return (t) => {
    const l = g(t)

    return { ...l, spin: l.spin + shake(t) }
  }
}

const sleepy = EXPRESSION_BY_ID.get('sleepy')!

const CLOSED_LID = {
  w: 0.3,
  h: STATE_BY_ID.get('wink')!.pose(0).eyes[1]!.h,
  open: 1,
  tilt: 0,
}

const ASLEEP_FACE: BotExpression = {
  id: 'plush-asleep',
  gaze: sleepy.gaze,
  split: sleepy.split,
  eyes: [{ ...CLOSED_LID }, { ...CLOSED_LID }],
}

const sad = EXPRESSION_BY_ID.get('sad')!

const FAILED_ASPECT = 1.8

const ROUND_RANGE = [0.6, 1.7] as const

function openEye(face: BotExpression): 0 | 1 {
  return face.eyes[1].w * face.eyes[1].h > face.eyes[0].w * face.eyes[0].h ? 1 : 0
}

const failureFaces = new WeakMap<BotExpression, BotExpression>()

// Reuse the larger eye on both sides to avoid stretching an asymmetric face.
function failedFace(base: BotExpression): BotExpression {
  let face = failureFaces.get(base)

  if (!face) {
    const { w, h: h0 } = base.eyes[openEye(base)]
    const h = w / h0 > ROUND_RANGE[0] && w / h0 < ROUND_RANGE[1] ? w / FAILED_ASPECT : h0

    function activeEye(i: 0 | 1) {
      return {
        ...sad.eyes[i],
        w,
        h,
        open: 1,
      }
    }

    face = {
      id: `${base.id}-failed`,
      gaze: { ...sad.gaze },
      split: base.split,
      eyes: [activeEye(0), activeEye(1)],
    }

    failureFaces.set(base, face)
  }

  return face
}

const eyePads = new WeakMap<readonly [PlushPad, PlushPad], readonly [PlushPad, PlushPad]>()

function failedPads(
  pads: readonly [PlushPad, PlushPad],
  base: BotExpression,
): readonly [PlushPad, PlushPad] {
  let out = eyePads.get(pads)

  if (!out) {
    const p = pads[openEye(base)]

    out = [
      { ...p, dx: pads[0].dx, dy: pads[0].dy },
      { ...p, dx: pads[1].dx, dy: pads[1].dy },
    ]

    eyePads.set(pads, out)
  }

  return out
}

const NO_PAD_FADE: PadFade = {
  from: null,
  at: -Infinity,
  start: 1,
}

function padFadeLevel(fade: PadFade, t: number): number {
  return fade.from
    ? fade.start + (1 - fade.start) * easings.easeOutQuint(clamp((t - fade.at) / BotEngine.SHAPE_MORPH))
    : 1
}

function padFadeToggle(fade: PadFade, from: readonly [PlushPad, PlushPad], t: number): PadFade {
  return {
    from,
    at: t,
    start: 1 - padFadeLevel(fade, t),
  }
}

function faceGrowth(
  eyes: readonly { m: readonly number[]; w: number; h: number }[],
  scale: number,
): { x: number; y: number }[] {
  const zero = eyes.map(() => ({ x: 0, y: 0 }))

  if (scale === 1 || !eyes.length) {
    return zero
  }

  let fx = 0
  let fy = 0

  for (const { m } of eyes) {
    fx += (m[4] ?? 0) / eyes.length
    fy += (m[5] ?? 0) / eyes.length
  }

  const d = Math.hypot(fx, fy)

  if (d < 1e-6) {
    return zero
  }

  const ux = fx / d
  const uy = fy / d

  let edge = -Infinity

  for (const { m, w, h } of eyes) {
    const [a = 1, b = 0, c = 0, dd = 1, e = 0, f = 0] = m

    const extent = Math.hypot((w / 2) * (a * ux + b * uy), (h / 2) * (c * ux + dd * uy))
    edge = Math.max(edge, e * ux + f * uy + extent)
  }

  const ax = fx + (edge - d) * ux
  const ay = fy + (edge - d) * uy

  return eyes.map(({ m }) => ({
    x: (scale - 1) * ((m[4] ?? 0) - ax),
    y: (scale - 1) * ((m[5] ?? 0) - ay),
  }))
}

const LID_FRINGE = 30 / 205

const LID_SOFT = 0.1

const LID_BANDS = 4

const LID_MARGIN = 8

const CLOSED_SCALE = blinkScale(0)

// Undo the engine blink scale before drawing textured eyelids.
function unsquash(m: readonly number[], open: number) {
  if (open >= 1) {
    return undefined
  }

  const [a = 1, b = 0, c = 0, d = 1] = m
  const b0 = b / open
  const d0 = d / open
  const det = a * d - b * c

  return [(d * a - c * b0) / det, (a * b0 - b * a) / det, (d * c - c * d0) / det, (a * d0 - b * c) / det]
}

function restCapsule(m: readonly number[], open: number, rest: number, w: number, h: number) {
  if (rest >= 1) {
    return { w, h }
  }

  const [a = 1, b = 0, c = 0, d = 1] = m
  const b0 = b / open
  const d0 = d / open

  return {
    w: (w * Math.hypot(a, b0 * rest)) / Math.hypot(a, b0),
    h: (h * Math.hypot(c, d0 * rest)) / Math.hypot(c, d0),
  }
}

// Slice orientation must match the rounded capsule actually painted by the layer.
function eyeSize(eye: RenderedEye) {
  const capsule = restCapsule(eye.coefficients, eye.open, eye.rest, eye.w, eye.h)
  return { w: r4(capsule.w), h: r4(capsule.h) }
}

function lidMask(
  m: readonly number[],
  open: number,
  rest: number,
  capsule: { x: number; y: number },
  image: { x: number; y: number },
): LidMask | null {
  if (open >= rest) {
    return null
  }

  const [, , , , e = 0, f = 0] = m
  const l = clamp((open - CLOSED_SCALE) / (rest - CLOSED_SCALE))
  const r = Math.min(capsule.x, capsule.y)

  const fringe = LID_FRINGE * 2 * r
  const full = Math.max(fringe, Math.hypot(image.x - capsule.x + r, image.y - capsule.y + r) - r)
  const margin = fringe + l ** LID_MARGIN * (full - fringe)
  const soft = LID_SOFT * 2 * r
  const bands = []

  for (let j = LID_BANDS - 1; j >= 0; j--) {
    const o = margin + (soft * j) / LID_BANDS

    bands.push({
      w: capsule.x + o,
      h: capsule.y + o,
      r: r + o,
      alpha: 1 / (j + 1),
    })
  }

  return {
    x: e,
    y: f,
    s: l,
    bands,
  }
}

function faceOf(state: PlushState, base: BotExpression): BotExpression | null {
  return state === 'asleep' ? ASLEEP_FACE : state === 'failed' ? failedFace(base) : null
}

const THINK_X = 0.62
const THINK_Y = -1.3
const THINK_SCALE = 0.6

const EMERGE = 0.3

const NO_DOTS: DotsTrack = {
  phase: 0,
  at: -Infinity,
  from: 0,
  on: false,
  exit: 1,
}

function dotsVisibility(track: DotsTrack, t: number): number {
  const k = t - track.at

  if (track.on) {
    return track.from + (1 - track.from) * easings.easeOutCubic(clamp(k / EMERGE))
  }

  return track.from * (1 - easings.easeOutQuint(clamp(k / track.exit)))
}

// Keep pulse phase and visibility continuous when a fade reverses.
function dotsToggle(track: DotsTrack, on: boolean, t: number, next: PlushState): DotsTrack {
  if (on === track.on) {
    return track
  }

  const from = dotsVisibility(track, t)

  return {
    phase: on && from < 1e-3 ? t : track.phase,
    at: t,
    from,
    on,
    exit: morphOf(next),
  }
}

function thinkingDots(track: DotsTrack, t: number): PlushDot[] {
  const v = dotsVisibility(track, t)

  if (v < 1e-3) {
    return []
  }

  return DOT_X.map((x, i) => {
    const k = dotPulse(t - track.phase, i)

    return {
      x: THINK_X + x * THINK_SCALE,
      y: THINK_Y,
      r: DOT_R * THINK_SCALE * (1 + (DOT_PEAK - 1) * k) * (0.5 + 0.5 * v),
      opacity: v * (0.55 + 0.45 * k),
    }
  })
}

const Z_LIFE = 3
const Z_COUNT = 3

const Z_FROM = { x: 0.55, y: -0.74 }
const Z_TO = { x: 1.25, y: -1.38 }

const Z_SIZE = [0.1, 0.2] as const

function sleepZs(track: DotsTrack, t: number): PlushZ[] {
  const v = dotsVisibility(track, t)

  if (v < 1e-3) {
    return []
  }

  const out: PlushZ[] = []

  for (let i = 0; i < Z_COUNT; i++) {
    const u = ((((t - track.phase) / Z_LIFE - i / Z_COUNT) % 1) + 1) % 1

    const alpha = clamp(u / 0.15) * clamp((1 - u) / 0.45)

    if (alpha * v < 1e-3) {
      continue
    }

    out.push({
      x: lerp(Z_FROM.x, Z_TO.x, u) + Math.sin(u * TAU) * 0.04,
      y: lerp(Z_FROM.y, Z_TO.y, u),
      size: lerp(Z_SIZE[0], Z_SIZE[1], u),
      opacity: alpha * v,
    })
  }

  return out
}

export {
  engineState,
  morphOf,
  REST_LOOK,
  THINK_LOOK,
  ASLEEP_LOOK,
  lookOf,
  glide,
  SHAKE_YAW,
  SHAKE,
  shake,
  enter,
  ASLEEP_FACE,
  FAILED_ASPECT,
  openEye,
  failedPads,
  NO_PAD_FADE,
  padFadeLevel,
  padFadeToggle,
  faceGrowth,
  LID_FRINGE,
  LID_SOFT,
  LID_BANDS,
  unsquash,
  restCapsule,
  eyeSize,
  lidMask,
  faceOf,
  EMERGE,
  NO_DOTS,
  dotsVisibility,
  dotsToggle,
  thinkingDots,
  Z_LIFE,
  sleepZs,
}
export type { PadFade, DotsTrack }
