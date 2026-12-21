type FrameListener = (ms: number) => void

type Cadence = {
  budget: number
  listeners: Set<FrameListener>
  raf: number
  sleeping: boolean
  next: number
}

// Milliseconds, like the requestAnimationFrame timestamp.
const MIN_SLEEP = 12
const WAKE_LEAD = 8
const FRAME_EPSILON = 0.25

// One animation loop per frame rate. Each avatar retains its own clock and phase.
const cadences = new Map<number, Cadence>()

function getCadence(key: number): Cadence {
  let cadence = cadences.get(key)

  if (!cadence) {
    cadence = {
      budget: key > 0 ? 1000 / key : 0,
      listeners: new Set(),
      raf: 0,
      sleeping: false,
      next: -Infinity,
    }

    cadences.set(key, cadence)
  }

  return cadence
}

// Wake just before the requested frame so low rates skip unnecessary callbacks.
function scheduleFrame(cadence: Cadence, wait: number) {
  cadence.sleeping = wait > MIN_SLEEP

  cadence.raf = cadence.sleeping
    ? window.setTimeout(() => wake(cadence), wait - WAKE_LEAD)
    : requestAnimationFrame((ms) => tick(cadence, ms))
}

function wake(cadence: Cadence) {
  if (!cadence.listeners.size) {
    return
  }

  cadence.sleeping = false
  cadence.raf = requestAnimationFrame((ms) => tick(cadence, ms))
}

function tick(cadence: Cadence, ms: number) {
  if (!cadence.listeners.size) {
    return
  }

  const { next, budget } = cadence

  if (next - ms > FRAME_EPSILON) {
    scheduleFrame(cadence, next - ms)
    return
  }

  // Keep fractional frame intervals, but skip missed frames after a stall.
  cadence.next = (ms - next >= budget ? ms : next) + budget
  scheduleFrame(cadence, cadence.next - ms)

  let error: { value: unknown } | null = null

  // New subscriptions should start on the next frame, even during a React commit.
  const listeners = Array.from(cadence.listeners)

  for (const listener of listeners) {
    if (!cadence.listeners.has(listener)) {
      continue
    }

    try {
      listener(ms)
    } catch (value) {
      error ??= { value }
    }
  }

  if (error) {
    throw error.value
  }
}

function stop(cadence: Cadence) {
  if (cadence.sleeping) {
    clearTimeout(cadence.raf)
  } else if (typeof cancelAnimationFrame !== 'undefined') {
    cancelAnimationFrame(cadence.raf)
  }
}

function subscribeFrames(fps: number | undefined, callback: FrameListener): () => void {
  const key = fps !== undefined && Number.isFinite(fps) && fps > 0 ? fps : 0
  const cadence = getCadence(key)
  if (cadence.listeners.size === 0) {
    cadence.raf = requestAnimationFrame((ms) => tick(cadence, ms))
  }

  cadence.listeners.add(callback)

  return () => {
    if (!cadence.listeners.delete(callback) || cadence.listeners.size) {
      return
    }

    stop(cadence)
    cadences.delete(key)
  }
}

export { subscribeFrames }
export type { FrameListener }
