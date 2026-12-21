import { EYE_H, EYE_SPLIT, EYE_W, REST_GAZE } from './face.js'
import type { HeadGaze } from './face.js'
import { lerp } from './math.js'
import type { EyeCfg } from './states.js'

/** Name of a built-in expression preset. */
type ExpressionId =
  | 'neutral'
  | 'attentive'
  | 'surprised'
  | 'excited'
  | 'happy'
  | 'laughing'
  | 'angry'
  | 'sad'
  | 'scared'
  | 'wary'
  | 'confused'
  | 'curious'
  | 'proud'
  | 'shy'
  | 'unimpressed'
  | 'sleepy'

/** Head orientation, eye spacing and eye shapes for a resting face. */
interface BotExpression {
  /** A name for this face. Custom expressions may use any string. */
  id: string
  /** Resting head orientation in degrees. */
  gaze: HeadGaze
  /** Half the angular separation between the eyes, in degrees. */
  split: number
  /** Left and right eye settings before projection. */
  eyes: readonly [EyeCfg, EyeCfg]
}

type PresetExpression = BotExpression & { id: ExpressionId }
type Face = Omit<BotExpression, 'id'>

function eye(w: number, h: number, tilt = 0, open = 1): EyeCfg {
  return {
    w,
    h,
    tilt,
    open,
  }
}

function pair(w: number, h: number, tilt = 0, open = 1): [EyeCfg, EyeCfg] {
  return [eye(w, h, tilt, open), eye(w, h, -tilt, open)]
}

/** Built-in faces available to both avatar components. */
const EXPRESSIONS: readonly PresetExpression[] = [
  {
    id: 'neutral',
    gaze: { ...REST_GAZE },
    split: EYE_SPLIT,
    eyes: [eye(EYE_W, EYE_H), eye(EYE_W, EYE_H)],
  },
  {
    id: 'attentive',
    gaze: {
      yaw: 4,
      pitch: 5,
      roll: -4,
    },
    split: 16,
    eyes: pair(0.21, 0.44),
  },
  {
    id: 'surprised',
    gaze: {
      yaw: 3,
      pitch: -3,
      roll: 0,
    },
    split: 19,
    eyes: pair(0.45, 0.47),
  },
  {
    id: 'excited',
    gaze: {
      yaw: 6,
      pitch: -14,
      roll: 0,
    },
    split: 19.5,
    eyes: pair(0.4, 0.56, -10),
  },
  {
    id: 'happy',
    gaze: {
      yaw: 5,
      pitch: 9,
      roll: 0,
    },
    split: 17,
    eyes: pair(0.27, 0.17, 14),
  },
  {
    id: 'laughing',
    gaze: {
      yaw: 4,
      pitch: 14,
      roll: 0,
    },
    split: 18,
    eyes: pair(0.34, 0.13, 20),
  },
  {
    id: 'angry',
    gaze: {
      yaw: 3,
      pitch: 7,
      roll: 0,
    },
    split: 17,
    eyes: pair(0.34, 0.15, 30),
  },
  {
    id: 'sad',
    gaze: {
      yaw: 3,
      pitch: -13,
      roll: 0,
    },
    split: 16,
    eyes: pair(0.22, 0.4, -28),
  },
  {
    id: 'scared',
    gaze: {
      yaw: 2,
      pitch: -20,
      roll: 0,
    },
    split: 20.5,
    eyes: pair(0.4, 0.6),
  },
  {
    id: 'wary',
    gaze: {
      yaw: 12,
      pitch: 6,
      roll: -6,
    },
    split: 16,
    eyes: [eye(0.21, 0.4), eye(0.22, 0.15)],
  },
  {
    id: 'confused',
    gaze: {
      yaw: -14,
      pitch: 3,
      roll: 8,
    },
    split: 16.5,
    eyes: [eye(0.2, 0.44, -18), eye(0.28, 0.17, 14)],
  },
  {
    id: 'curious',
    gaze: {
      yaw: 16,
      pitch: -9,
      roll: -15,
    },
    split: 16.5,
    eyes: [eye(0.24, 0.46, -8), eye(0.2, 0.38, -8)],
  },
  {
    id: 'proud',
    gaze: {
      yaw: 5,
      pitch: 17,
      roll: 0,
    },
    split: 17,
    eyes: pair(0.3, 0.15, 18),
  },
  {
    id: 'shy',
    gaze: {
      yaw: -19,
      pitch: -14,
      roll: -7,
    },
    split: 14,
    eyes: pair(0.17, 0.3),
  },
  {
    id: 'unimpressed',
    gaze: {
      yaw: -22,
      pitch: 2,
      roll: 0,
    },
    split: 16,
    eyes: pair(0.3, 0.12),
  },
  {
    id: 'sleepy',
    gaze: {
      yaw: 6,
      pitch: -9,
      roll: -3,
    },
    split: 16,
    eyes: pair(0.2, 0.42, 0, 0.42),
  },
]

/** Look up a face by its expression ID. */
const EXPRESSION_BY_ID = new Map<string, PresetExpression>(EXPRESSIONS.map((e) => [e.id, e]))

/** Default expression when no other face is supplied. */
const DEFAULT_EXPRESSION = 'neutral'

function lerpEyeCfg(a: EyeCfg, b: EyeCfg, t: number): EyeCfg {
  return {
    w: lerp(a.w, b.w, t),
    h: lerp(a.h, b.h, t),
    tilt: lerp(a.tilt ?? 0, b.tilt ?? 0, t),
    open: lerp(a.open, b.open, t),
  }
}

function blendFace(a: Face, b: Face, t: number): Face {
  return {
    gaze: {
      yaw: lerp(a.gaze.yaw, b.gaze.yaw, t),
      pitch: lerp(a.gaze.pitch, b.gaze.pitch, t),
      roll: lerp(a.gaze.roll, b.gaze.roll, t),
    },
    split: lerp(a.split, b.split, t),
    eyes: [lerpEyeCfg(a.eyes[0], b.eyes[0], t), lerpEyeCfg(a.eyes[1], b.eyes[1], t)],
  }
}

/** Blend the face geometry from `a` at 0 to `b` at 1. The result uses the ID of `b`. */
function blendExpression(a: BotExpression, b: BotExpression, t: number): BotExpression {
  return { id: b.id, ...blendFace(a, b, t) }
}

export { blendFace, EXPRESSIONS, EXPRESSION_BY_ID, DEFAULT_EXPRESSION, blendExpression }
export type { ExpressionId, BotExpression }
