import { onTestFinished, vi } from 'vitest'

function manualClock() {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  let time = 0
  let nextId = 0
  const pending = new Map<number, FrameRequestCallback>()
  const request = vi.fn((callback: FrameRequestCallback) => {
    pending.set(++nextId, callback)
    return nextId
  })

  vi.stubGlobal('requestAnimationFrame', request)
  vi.stubGlobal('cancelAnimationFrame', (id: number) => {
    pending.delete(id)
  })
  onTestFinished(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  function advance(ms: number) {
    time = ms

    // Callbacks requested during this frame run on the next one.
    const frame = Array.from(pending)
    for (const [id, callback] of frame) {
      if (pending.delete(id)) {
        callback(ms)
      }
    }
  }

  function tick(count = 1, step = 20) {
    for (let i = 0; i < count && pending.size; i++) {
      advance(time + step)
    }
  }

  return {
    request,
    advance,
    tick,
    get running() {
      return pending.size > 0
    },
  }
}

export { manualClock }
