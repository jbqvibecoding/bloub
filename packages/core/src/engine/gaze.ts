import type { Look } from './engine.js'
import { clamp, easings } from './math.js'

/** Compute a gaze target from the elapsed seconds since the script started. */
type GazeScript = (t: number) => Look

/** Normalized pointer position and progress through a turn toward it. */
interface Aim {
  /** Horizontal offset in [-1, 1], positive to the right. */
  nx: number
  /** Vertical offset in [-1, 1], positive downward. */
  ny: number
  /** Turn progress from 0 at the starting pose to 1 at the target. */
  turnProgress: number
  /** Set to `true` while tracking a pointer to suppress automatic gaze drift. */
  pointer: boolean
}

const YAW_MAX = 16
const PITCH_MAX = 13

const PITCH = 10
const TURN = 26
const SPIN = 360

/** Duration in seconds of the turn into or out of pointer tracking. */
const TURN_TIME = 1.1

/** Duration of the full turn produced by `spinLook`, in seconds. */
const SPIN_TIME = 1.5

/** Gaze script that makes one full turn over `SPIN_TIME` seconds and settles into the pose. */
const spinLook: GazeScript = (t) => ({
  yaw: 0,
  pitch: 0,
  mix: 0,
  spin: SPIN * (1 - easings.easeInOutCubic(clamp(t / SPIN_TIME))),
  wander: 1,
})

/** Convert normalized pointer offsets and turn progress into a gaze target for `BotEngine.setLook`. */
function lookTarget({ nx, ny, turnProgress, pointer }: Aim): Look {
  return {
    yaw: -TURN + nx * YAW_MAX,
    pitch: PITCH - ny * PITCH_MAX,
    mix: turnProgress,
    spin: SPIN * (1 - turnProgress),
    wander: pointer ? 0 : 1,
  }
}

export { YAW_MAX, PITCH_MAX, PITCH, TURN, SPIN, TURN_TIME, SPIN_TIME, spinLook, lookTarget }
export type { GazeScript, Aim }
