import { onTestFinished, vi } from 'vitest'

function manualClock() {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  let pending: FrameRequestCallback | null = null
  const request = vi.fn((callback: FrameRequestCallback) => {
    pending = callback
    return 1
  })

  vi.stubGlobal('requestAnimationFrame', request)
  vi.stubGlobal('cancelAnimationFrame', () => {
    pending = null
  })
  onTestFinished(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  return {
    request,
    get running() {
      return pending !== null
    },

    advance(ms: number) {
      const callback = pending
      pending = null
      callback?.(ms)
    },
  }
}

export { manualClock }
