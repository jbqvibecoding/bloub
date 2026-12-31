import { TAU } from '@meowsora/bloub-core/internal'

/** One simulation step of a damped spring, solved exactly so it stays stable at any stiffness. */
interface Motion {
  /** Share of the distance that remains. */
  readonly xx: number
  /** Distance gained from the current velocity. */
  readonly xv: number
  /** Velocity gained from the current distance. */
  readonly vx: number
  /** Share of the velocity that remains. */
  readonly vv: number
}

/** Seconds per simulation step. Every device advances in the same steps. */
const STEP = 1 / 120

/**
 * Describe a spring by feel.
 *
 * @param response Approximate seconds to reach the target.
 * @param bounce Overshoot from 0, which settles without passing the target, toward 1.
 */
function motion(response: number, bounce = 0): Motion {
  const omega = TAU / response
  const damping = 1 - bounce
  const decay = Math.exp(-damping * omega * STEP)

  if (damping > 0.9999) {
    return {
      xx: decay * (1 + omega * STEP),
      xv: decay * STEP,
      vx: -decay * omega * omega * STEP,
      vv: decay * (1 - omega * STEP),
    }
  }

  const ringing = omega * Math.sqrt(1 - damping * damping)
  const cos = Math.cos(ringing * STEP)
  const sin = Math.sin(ringing * STEP)
  const drag = (damping * omega) / ringing

  return {
    xx: decay * (cos + drag * sin),
    xv: (decay * sin) / ringing,
    vx: (-decay * omega * omega * sin) / ringing,
    vv: decay * (cos - drag * sin),
  }
}

/** A value that chases its target and keeps its speed when the target changes. */
class Spring {
  value: number
  target: number
  velocity = 0
  motion: Motion

  constructor(value: number, kind: Motion) {
    this.value = value
    this.target = value
    this.motion = kind
  }

  step() {
    const { xx, xv, vx, vv } = this.motion
    const distance = this.value - this.target
    this.value = this.target + distance * xx + this.velocity * xv
    this.velocity = distance * vx + this.velocity * vv
  }

  /** Move the value and its target together without affecting the speed. */
  shift(amount: number) {
    this.value += amount
    this.target += amount
  }
}

export { STEP, Spring, motion }
export type { Motion }
