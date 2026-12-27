/** Slowdown from which a frame counts as late. A frame on time has a slowdown of 1. */
const LATE = 1.6

/** Share of the fibers that remains one level down. */
const LEVEL = 0.6

const LEAST = 0.2

/** Frames to compare before and after a change. */
const WINDOW = 60

function median(values: readonly number[]) {
  return [...values].sort((a, b) => a - b)[values.length >> 1] ?? 1
}

/**
 * Choose how many fibers a device has time for. The coat gets thinner while frames arrive late, and
 * thicker again after a long smooth stretch.
 */
class DetailControl {
  /** Share of the fibers to draw, up to 1. */
  detail = 1
  #last = -1
  #skipping = false
  #slowdowns: number[] = []
  #late = 0
  #smooth = 0
  #rest = 0
  /** Seconds to wait before drawing more, or before trying less in vain. Doubles with every trial. */
  #patience = 10
  #trial: { detail: number; slowdown: number; seconds: number } | null = null

  /** Leave the next frame out, because something other than an avatar holds it up. */
  skip() {
    this.#skipping = true
  }

  /**
   * Record a frame by its timestamp in milliseconds, the seconds since the previous one and the
   * requested frame rate. Avatars that share a frame count once.
   */
  measure(ms: number, seconds: number, rate: number) {
    if (ms === this.#last) {
      return
    }

    this.#last = ms

    if (this.#skipping) {
      this.#skipping = false

      return
    }

    const slowdown = seconds * rate

    // The whole app may pause for many reasons. A pause weighs no more than one slow frame.
    const time = Math.min(seconds, 0.25)
    this.#slowdowns.push(slowdown)

    if (this.#slowdowns.length > WINDOW) {
      this.#slowdowns.shift()
    }

    if (this.#trial) {
      this.#trial.seconds += time

      if (this.#trial.seconds > 1.5) {
        this.#judge(this.#trial)
      }

      return
    }

    const late = slowdown > LATE
    this.#rest -= time
    this.#late = Math.max(0, this.#late + (late ? time : -time))
    this.#smooth = late ? 0 : this.#smooth + time

    if (this.#late > 1 && this.#rest <= 0 && this.detail > LEAST) {
      this.#trial = {
        detail: this.detail,
        slowdown: median(this.#slowdowns),
        seconds: 0,
      }
      this.#slowdowns = []
      this.#patience *= 2

      // Displays round every frame up to their next refresh, which can hide a small gain.
      this.detail = Math.max(LEAST, this.detail * LEVEL * LEVEL)
    } else if (this.#smooth > this.#patience && this.detail < 1) {
      this.detail = Math.min(1, this.detail / LEVEL)
      this.#smooth = 0
    }
  }

  #judge({ detail, slowdown }: { detail: number; slowdown: number }) {
    // Without a gain, something else sets the pace. Phones halve the frame rate to save power.
    if (median(this.#slowdowns) > slowdown * 0.88) {
      this.detail = detail
      this.#rest = this.#patience
    }

    this.#trial = null
    this.#late = 0
    this.#smooth = 0
  }
}

export { DetailControl }
