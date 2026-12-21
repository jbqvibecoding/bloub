import { BotEngine } from '@meowsora/bloub-core'
import { clamp, easings, NOTIF_TIME as POP, popCurve } from '@meowsora/bloub-core/internal'

/** Transition used when the plush body changes. Choose `cut` to switch immediately. */
type PlushTransition = (typeof PLUSH_TRANSITIONS)[number]

interface TransitionFrame {
  body: 'before' | 'after' | 'both'
  blend: number
  sx: number
  sy: number
  switched: boolean
  finished: boolean
}

/** Available transitions for changes to the character, shape or color. */
const PLUSH_TRANSITIONS = ['flip', 'pop', 'warp', 'dissolve', 'cut'] as const

/** Default plush body transition (`flip`). */
const DEFAULT_TRANSITION: PlushTransition = 'flip'

const MORPH = BotEngine.SHAPE_MORPH

const SHRINK_TIME = MORPH / 2

const DURATION: Record<Exclude<PlushTransition, 'cut'>, number> = {
  warp: MORPH,
  dissolve: MORPH,
  flip: MORPH * 2,
  pop: SHRINK_TIME + POP,
}

const INITIAL_FRAME: TransitionFrame = {
  body: 'before',
  blend: 0,
  sx: 1,
  sy: 1,
  switched: false,
  finished: false,
}

const FINAL_FRAME: TransitionFrame = {
  body: 'after',
  blend: 1,
  sx: 1,
  sy: 1,
  switched: true,
  finished: true,
}

// Switch eyes and body together when the visible side changes.
function transitionFrame(transition: PlushTransition, s: number): TransitionFrame {
  if (s < 0) {
    return INITIAL_FRAME
  }

  if (transition === 'cut' || s >= DURATION[transition]) {
    return FINAL_FRAME
  }

  const k = s / DURATION[transition]

  switch (transition) {
    case 'warp':
    case 'dissolve':
      return {
        body: 'both',
        blend: easings.easeOutQuint(k),
        sx: 1,
        sy: 1,
        switched: true,
        finished: false,
      }
    case 'flip': {
      const e = easings.easeInOutCubic(k)
      const after = e >= 0.5

      return {
        body: after ? 'after' : 'before',
        blend: after ? 1 : 0,
        sx: Math.abs(Math.cos(Math.PI * e)),
        sy: 1,
        switched: after,
        finished: false,
      }
    }
    case 'pop': {
      if (s < SHRINK_TIME) {
        const e = 1 - easings.easeInOutCubic(s / SHRINK_TIME)

        return {
          body: 'before',
          blend: 0,
          sx: e,
          sy: e,
          switched: false,
          finished: false,
        }
      }

      const t = s - SHRINK_TIME

      const e = easings.easeOutQuint(clamp(t / POP)) * popCurve(t)

      return {
        body: 'after',
        blend: 1,
        sx: e,
        sy: e,
        switched: true,
        finished: false,
      }
    }
  }
}

export {
  PLUSH_TRANSITIONS,
  DEFAULT_TRANSITION,
  popCurve,
  POP,
  SHRINK_TIME,
  DURATION,
  FINAL_FRAME,
  transitionFrame,
}
export type { PlushTransition, TransitionFrame }
