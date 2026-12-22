// @vitest-environment happy-dom
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { defaultCycle, makeBlock, spinLook, BotEngine } from '../index.js'
import type { StateId } from '../index.js'
import { EXPRESSION_BY_ID, SHAPE_BY_ID } from '../internal.js'
import { createPlayer } from './player.js'
import type { AvatarProps } from './types.js'
import { manualClock } from '../../../../tests/helpers/clock.js'

function advanceSecond(timer: ReturnType<typeof manualClock>, start = 0) {
  for (let frame = 1; frame <= 60; frame++) {
    vi.advanceTimersByTime(1000 / 60)
    timer.advance(start + Math.round((frame * 10000) / 60) / 10)
  }
}

function player(initial: AvatarProps, timer = manualClock()) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  const playback = createPlayer(initial)

  if (initial.follow) {
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 100))
  }

  const unmount = playback.mount(svg)
  const stop = playback.observe(svg)
  onTestFinished(() => {
    stop()
    unmount()
  })

  return {
    ...playback,
    timer,
    unmount,
    advance: timer.tick,

    renderAt(seconds: number) {
      playback.renderAt(seconds)
      return playback.frame()
    },
  }
}

describe('playback and scheduling', () => {
  it('reports seeks and only announces a preview when it enters a new block', () => {
    const onBlockChange = vi.fn()
    const onStateChange = vi.fn()
    const p = player({ frozenAt: 0, onBlockChange, onStateChange })

    p.seek(1)
    expect(onBlockChange).toHaveBeenCalledExactlyOnceWith(1)
    expect(onStateChange).toHaveBeenCalledExactlyOnceWith('thinking')
    onStateChange.mockClear()

    p.renderAt(0.5)
    expect(onStateChange).toHaveBeenCalledExactlyOnceWith('idle')
    p.renderAt(1)
    expect(onStateChange).toHaveBeenCalledTimes(1)
    p.renderAt(3)
    expect(onStateChange.mock.calls).toEqual([['idle'], ['thinking']])
    expect(onBlockChange).toHaveBeenCalledTimes(1)
  })

  it.each([{}, { frozenAt: 0 }])(
    'keeps seek notifications when a callback appends a block with %o',
    (settings) => {
      const events: (string | number)[] = []
      const cycle = [makeBlock('idle'), makeBlock('thinking')]
      const props = {
        ...settings,
        cycle,
        onBlockChange(index: number) {
          events.push(index)
          playback.update({ ...props, cycle: [...cycle, makeBlock('wink')] })
        },
        onElapsedChange: (elapsed: number) => events.push(elapsed),
        onStateChange: (state: StateId) => events.push(state),
      }
      const playback = player(props)
      events.length = 0

      playback.seek(1, 0.25)
      expect(events).toEqual([1, 0.25, 'thinking'])
    },
  )

  it.each([60, 30, 24, 15])('draws %i fps with rounded 60 Hz timestamps', (fps) => {
    const onElapsedChange = vi.fn()
    const { timer } = player({ playing: true, fps, onElapsedChange })
    timer.advance(0)
    onElapsedChange.mockClear()

    advanceSecond(timer)
    expect(onElapsedChange).toHaveBeenCalledTimes(fps)
  })

  it('switches active frame caps without retaining the previous cadence', () => {
    const onElapsedChange = vi.fn()
    const { timer, update } = player({ playing: true, fps: 60, onElapsedChange })

    for (const [second, fps] of [60, 30, 15, 0].entries()) {
      const start = second * 1000
      update({ playing: true, fps, onElapsedChange })
      timer.advance(start)
      onElapsedChange.mockClear()

      advanceSecond(timer, start)
      expect(onElapsedChange).toHaveBeenCalledTimes(fps || 60)
    }
  })

  it('sleeps between low-rate frames until the cap is removed', () => {
    const { timer, update } = player({ playing: true, fps: 30 })
    timer.advance(16)
    expect(timer.running).toBe(false)
    vi.advanceTimersByTime(30)
    expect(timer.running).toBe(true)

    update({ playing: true })
    timer.advance(48)
    expect(timer.running).toBe(true)
  })

  it('shares a single frame request between bots with the same rate', () => {
    const timer = manualClock()
    const a: number[] = []
    const b: number[] = []
    let time = 16

    const first = player({ playing: true, fps: 30, onElapsedChange: () => a.push(time) }, timer)
    timer.advance(time)
    const second = player({ playing: true, fps: 30, onElapsedChange: () => b.push(time) }, timer)
    expect(timer.request).toHaveBeenCalledOnce()
    a.length = 0
    b.length = 0
    timer.request.mockClear()

    for (time = 50; time <= 186; time += 34) {
      vi.advanceTimersByTime(34)
      timer.advance(time)
    }

    expect(a).toEqual([50, 84, 118, 152, 186])
    expect(b).toEqual(a)
    expect(timer.request).toHaveBeenCalledTimes(a.length)
    first.unmount()
    second.unmount()
    expect(timer.running).toBe(false)
  })

  it('keeps animation time accurate across slow frames', () => {
    const onElapsedChange = vi.fn()
    const { timer } = player({ playing: true, fps: 5, onElapsedChange })

    for (let ms = 0; ms <= 2000; ms += 200) {
      vi.advanceTimersByTime(200)
      timer.advance(ms)
    }

    expect(onElapsedChange.mock.lastCall?.[0]).toBeCloseTo(2)
  })

  it('avoids rewinding or double-counting time after a backward timestamp', () => {
    const onElapsedChange = vi.fn()
    const p = player({
      playing: true,
      cycle: [{ state: 'idle', duration: 0.02 }, makeBlock('thinking')],
      onElapsedChange,
    })
    p.timer.advance(80)
    p.timer.advance(100)
    expect(p.clock()).toBe(0.02)
    onElapsedChange.mockClear()

    // A 0.2 ms step back falls within the scheduler's tolerance just as the new block starts.
    p.timer.advance(99.8)
    expect(onElapsedChange).toHaveBeenCalledExactlyOnceWith(0)
    expect(p.clock()).toBe(0.02)

    p.timer.advance(120)
    expect(onElapsedChange).toHaveBeenLastCalledWith(0.02)
    expect(p.clock()).toBe(0.04)
  })

  it('suspends offscreen avatars and resumes them on entry', () => {
    const timer = manualClock()
    let observed: ((entries: { isIntersecting: boolean }[]) => void) | undefined

    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
          observed = callback
        }

        observe() {}

        disconnect() {}
      },
    )

    player({ playing: true }, timer)
    expect(timer.running).toBe(true)

    observed?.([{ isIntersecting: false }])
    expect(timer.running).toBe(false)

    observed?.([{ isIntersecting: true }])
    expect(timer.running).toBe(true)
  })

  it('starts inside the same transition as a cycle preview without reporting a block change', () => {
    const cycle = defaultCycle().blocks
    const phase = cycle[0]!.duration + 0.05
    const onBlockChange = vi.fn()
    const p = player({ cycle, playing: true, initialPhase: phase, onBlockChange })
    expect(p.frame().eyes).toHaveLength(2)
    expect(p.frame()).toEqual(p.renderAt(phase))
    expect(onBlockChange).not.toHaveBeenCalled()
  })

  it('finishes transitions before pausing and ignores wall time spent paused', () => {
    const p = player({})
    p.advance(30)
    expect(p.timer.running).toBe(true)

    p.update({ paused: true })
    p.advance(250)
    expect(p.timer.running).toBe(false)
    const settled = p.frame()

    p.update({})
    expect(p.timer.running).toBe(true)
    p.advance(1, 5000)
    expect(p.frame()).toEqual(settled)
    p.advance(10)
    expect(p.frame()).not.toEqual(settled)

    p.update({ paused: true })
    p.advance(250)
    expect(p.timer.running).toBe(false)
    p.update({ paused: true, expression: 'surprised' })
    p.advance(Math.ceil(BotEngine.SHAPE_MORPH / 0.02))
    expect(p.timer.running).toBe(true)
    p.advance(250)
    expect(p.timer.running).toBe(false)
  })
})

describe('playback and fixed frames', () => {
  it('samples a cycle independently of seek history and the live clock', () => {
    const p = player({ playing: true })
    const direct = p.renderAt(5.02)
    expect(direct.dots).toHaveLength(2)
    p.renderAt(3)
    expect(p.renderAt(5.02)).toEqual(direct)
    p.renderAt(7)
    expect(p.renderAt(5.02)).toEqual(direct)
    p.advance(150)
    expect(p.frame().eyes).toHaveLength(0)
    p.renderAt(1)
    p.advance(1)
    expect(p.frame().dots).toHaveLength(2)
  })

  it.each(['unmount', 'seek'])('abandons a preview after a synchronous %s in gaze', (action) => {
    const states: StateId[] = []
    let interrupt: (() => void) | undefined
    const p = player({
      frozenAt: 0,
      onStateChange: (state) => states.push(state),
      gaze(time) {
        interrupt?.()
        return spinLook(time)
      },
    })

    interrupt = action === 'unmount' ? p.unmount : () => p.seek(2, 0.1)
    p.renderAt(3)
    expect(states).toEqual(action === 'unmount' ? [] : ['wink'])
    expect(p.time()).toBe(0)
  })

  it.each([
    ['live', 'preview'],
    ['frozen', 'preview'],
    ['live', 'freeze'],
    ['frozen', 'freeze'],
    ['preview', 'freeze'],
  ])('keeps the newer frame when gaze interrupts a %s frame with a %s', (mode, action) => {
    let interrupt: (() => void) | undefined
    const options = {
      gaze(time: number) {
        const run = interrupt
        interrupt = undefined
        run?.()
        return spinLook(time)
      },
    }
    const p = player(options)
    interrupt = action === 'preview' ? () => p.renderAt(3) : () => p.update({ frozenAt: 3 })

    if (mode === 'live') {
      p.advance(1)
    } else if (mode === 'preview') {
      p.renderAt(1)
    } else {
      p.update({ ...options, frozenAt: 0.5 })
    }

    expect(p.time()).toBe(3)
  })

  it('uses current props at zero and samples scripts on the first frozen frame', () => {
    const p = player({ frozenAt: 0.75, gaze: spinLook })
    expect(p.frame().eyes).toHaveLength(0)
    p.update({ frozenAt: 0.75 })
    expect(p.frame().eyes).toHaveLength(2)
    p.update({ frozenAt: 0, state: 'thinking' })
    expect(p.frame()).toEqual(new BotEngine(100, 'thinking').sample(0))
    p.update({ frozenAt: 0, shape: 'triangle', expression: 'happy' })
    expect(p.frame()).toEqual(
      new BotEngine(100, 'idle', SHAPE_BY_ID.get('triangle')!.radii, EXPRESSION_BY_ID.get('happy')!).sample(
        0,
      ),
    )
    p.update({})
    p.advance(150)
    p.update({ frozenAt: 1.1, state: 'thinking' })
    expect(p.frame()).toEqual(new BotEngine(100, 'thinking').sample(1.1))
  })

  it('starts the cycle when unfreezing and ignores invalid seeks', () => {
    const moved = vi.fn()
    const props = { playing: true, onBlockChange: moved }
    const p = player({ ...props, frozenAt: 0 })
    p.update(props)
    p.seek(-1)
    p.seek(100)
    p.advance(151)
    expect(moved.mock.calls).toEqual([[1]])
    expect(p.frame().dots).toHaveLength(2)
  })

  it('uses the initial and requested elapsed seconds for pose geometry', () => {
    const p = player({ cycle: [makeBlock('burst')], playing: true, elapsed: 1.9 })
    p.advance(26)
    expect(p.frame().bodyPath).toMatch(/^M(?:99|100)\./)
    p.seek(0, 0.3)
    p.advance(10)
    expect(p.frame().dots).toHaveLength(3)
    expect(p.frame().bodyPath).toMatch(/^M1[67]\./)
  })

  it('restarts a repeated state and carries fractional time through block boundaries', () => {
    const moved = vi.fn()
    const p = player({ cycle: [makeBlock('swirl')], playing: true })
    p.advance(25)
    expect(p.frame().arcs).toHaveLength(3)
    p.advance(65)
    expect(p.frame().arcs).toHaveLength(3)
    p.update({
      cycle: [
        { state: 'idle', duration: 1 },
        { state: 'wink', duration: 1 },
      ],
      playing: true,
      onBlockChange: moved,
    })
    p.advance(1200, 50)
    expect(moved).toHaveBeenCalledTimes(60)
  })

  it('counts elapsed time from a first animation frame timestamp of zero', () => {
    const onElapsedChange = vi.fn()
    const p = player({ playing: true, onElapsedChange })
    p.timer.advance(0)
    p.timer.advance(20)
    expect(onElapsedChange).toHaveBeenLastCalledWith(0.02)
  })

  it('starts a standalone animation at its own phase', () => {
    const p = player({ state: 'orbit', initialPhase: 2.5 })
    expect(p.frame()).toEqual(new BotEngine(100, 'orbit').sample(2.5))
  })

  it('starts the gaze script at the cycle phase and continues from there', () => {
    const p = player({ playing: true, initialPhase: 0.5, gaze: spinLook })
    expect(p.frame()).toEqual(p.renderAt(0.5))
    p.advance(2)
    expect(p.frame()).toEqual(p.renderAt(0.52))
  })

  it('switches from a custom cycle to the requested standalone state', () => {
    const p = player({ cycle: [makeBlock('thinking')], playing: true })
    p.update({ state: 'notify' })
    p.advance(17, 62.5)
    expect(p.frame()).toEqual(new BotEngine(100, 'notify').sample(1))
  })

  it('reports zero progress when mounted with an empty cycle', () => {
    const onElapsedChange = vi.fn()
    player({ cycle: [], elapsed: 2, playing: true, onElapsedChange })
    expect(onElapsedChange).toHaveBeenCalledExactlyOnceWith(0)
  })

  it.each([{}, { block: 1 }])('restarts a refilled cycle at the selected block (%o)', (selection) => {
    const onElapsedChange = vi.fn()
    const onStateChange = vi.fn()
    const props = { playing: true, ...selection, onElapsedChange, onStateChange }
    const cycle = [makeBlock('idle'), makeBlock('thinking')]
    const p = player({ ...props, cycle: selection.block === undefined ? [makeBlock('thinking')] : cycle })
    p.advance(10)
    p.update({ ...props, cycle: [] })
    p.advance(150)
    expect(p.frame().eyes).toHaveLength(2)
    expect(onElapsedChange).toHaveBeenLastCalledWith(0)

    p.update({ ...props, cycle })
    p.advance(1)
    expect(onElapsedChange.mock.lastCall?.[0]).toBeCloseTo(0.02)
    expect(onStateChange).toHaveBeenLastCalledWith(cycle[selection.block ?? 0]!.state)
  })

  it('aligns the pose with the block offset when playback starts after a delay', () => {
    const props = { cycle: [makeBlock('burst')], elapsed: 0, onElapsedChange: vi.fn() }
    const p = player(props)
    p.advance(151)
    p.update({ ...props, playing: true })
    p.advance(25)
    expect(props.onElapsedChange.mock.lastCall?.[0]).toBeCloseTo(0.5)
    expect(p.frame().dots).toHaveLength(3)
  })

  it('holds cycle progress during settling and resumes from the same offset', () => {
    const moved = vi.fn()
    const cycle = (['wide', 'notify'] as const).map((state) => ({ state, duration: 0.15 }))
    const props = { playing: true, cycle, onBlockChange: moved }
    const p = player(props)
    p.advance(6)
    p.update({ ...props, paused: true })
    p.advance(100)
    expect(p.timer.running).toBe(false)
    expect(moved).not.toHaveBeenCalled()
    p.update(props)
    p.advance(3)
    expect(moved).not.toHaveBeenCalled()
    p.advance(1)
    expect(moved).toHaveBeenCalledExactlyOnceWith(1)
  })

  it.each([{ playing: false }, { paused: true }])(
    'preserves an in-progress transition across %o',
    (pause) => {
      const cycle = (['idle', 'thinking'] as const).map((state) => ({ state, duration: 2 }))
      const onStateChange = vi.fn()
      const props = { playing: true, cycle, onStateChange }
      const p = player(props)
      p.advance(103)
      onStateChange.mockClear()
      p.update({ ...props, ...pause })
      p.advance(2)
      const before = p.frame().eyes[0]!.alpha
      p.update(props)
      p.advance(1, 1)
      expect(p.frame().eyes[0]!.alpha).toBeCloseTo(before, 1)
      expect(onStateChange).not.toHaveBeenCalled()
    },
  )

  it.each([{}, { elapsed: 0.3 }])('resumes the pose and progress together with %o', (offset) => {
    const onElapsedChange = vi.fn()
    const props = { cycle: [makeBlock('burst')], playing: true, onElapsedChange }
    const p = player(props)
    p.advance(3)
    p.update({ ...props, paused: true })
    p.advance(70)
    p.update({ ...props, ...offset })
    p.advance(4)
    const time = (offset.elapsed ?? 0.04) + 0.06
    expect(onElapsedChange.mock.lastCall?.[0]).toBeCloseTo(time)
    expect(p.frame().dots).toHaveLength(p.renderAt(time).dots.length)
  })

  it('restores the settled paused frame after leaving a frozen preview', () => {
    const props = { paused: true, state: 'thinking' as const }
    const p = player(props)
    p.advance(80)
    const settled = p.frame()
    p.update({ ...props, frozenAt: 5 })
    expect(p.frame()).not.toEqual(settled)
    p.update(props)
    p.advance(1)
    expect(p.frame()).toEqual(settled)
  })

  it('keeps a frozen preview when a parent renders before echoing its state', () => {
    const onStateChange = vi.fn()
    const props = { state: 'idle', frozenAt: 0, onStateChange } as const
    const p = player(props)
    const preview = p.renderAt(3)
    expect(onStateChange).toHaveBeenCalledExactlyOnceWith('thinking')

    p.update(props)
    p.update({ ...props, state: 'thinking' })
    expect(p.time()).toBe(3)
    expect(p.frame()).toBe(preview)
  })

  it('applies an explicit state change after a preview without a listener', () => {
    const p = player({ state: 'idle', frozenAt: 0 })
    p.renderAt(3)
    p.update({ state: 'idle', frozenAt: 0, size: 96 })
    p.update({ state: 'thinking', frozenAt: 0, size: 96 })
    expect(p.time()).toBe(0)
    expect(p.frame()).toEqual(new BotEngine(100, 'thinking').sample(0))

    p.update({ state: 'thinking' })
    p.advance(60)
    expect(p.frame().dots).toHaveLength(2)
  })

  it.each([
    { initial: {}, next: {} },
    { initial: { frozenAt: 0 }, next: { frozenAt: 1 } },
  ])('accepts state changes after a manual preview with $initial', ({ initial, next }) => {
    const onStateChange = vi.fn()
    const p = player({ state: 'idle', onStateChange, ...initial })
    p.renderAt(3)
    p.advance(30)
    p.update({ state: 'thinking', onStateChange, ...next })
    p.advance(60)
    expect(p.frame().dots).toHaveLength(2)
  })

  it('measures tracking avatars before drawing any of them and remeasures on each frame', () => {
    const timer = manualClock()
    const events: string[] = []

    for (const name of ['a', 'b']) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      const playback = createPlayer({ follow: true })
      vi.spyOn(svg, 'getBoundingClientRect').mockImplementation(() => {
        events.push('read ' + name)
        return new DOMRect(10, 10, 100, 100)
      })
      onTestFinished(playback.mount(svg))
      onTestFinished(playback.subscribe(() => events.push('draw ' + name)))
    }

    events.length = 0
    timer.tick(2)
    const frame = ['read a', 'read b', 'draw a', 'draw b']
    expect(events).toEqual([...frame, ...frame])
  })

  it('batches tracking reads per cadence when slow and fast avatars share a page', () => {
    const timer = manualClock()
    const events = new Map<number, string[]>()

    for (const rate of [15, 30, 60]) {
      const group: string[] = []
      events.set(rate, group)

      for (const name of ['a', 'b']) {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
        const playback = createPlayer({ follow: true, fps: rate })
        vi.spyOn(svg, 'getBoundingClientRect').mockImplementation(() => {
          group.push('read ' + name)
          return new DOMRect(0, 0, 100, 100)
        })
        onTestFinished(playback.mount(svg))
        onTestFinished(playback.subscribe(() => group.push('draw ' + name)))
      }
    }

    advanceSecond(timer)
    for (const [rate, group] of events) {
      expect(group).toEqual(Array(rate).fill(['read a', 'read b', 'draw a', 'draw b']).flat())
    }
  })

  it('turns forward into pointer tracking without first spinning backwards', () => {
    const p = player({ follow: true })

    const start = p.frame().eyes[0]!.coefficients[4]
    p.advance(3, 1000 / 60)
    expect(p.frame().eyes[0]?.coefficients[4]).toBeGreaterThan(start)

    p.advance(64, 1000 / 60)
    expect(p.frame().eyes).toHaveLength(2)
    expect(p.frame().eyes[0]!.coefficients[4]).toBeLessThan(0)
  })

  it('resumes tracking during release without snapping back to the resting pose', () => {
    const p = player({ follow: true })

    p.advance(70)
    p.update({ follow: false })
    p.advance(1)
    const x = p.frame().eyes[0]!.coefficients[4]
    p.update({ follow: true })
    p.advance(1)
    expect(Math.abs(p.frame().eyes[0]!.coefficients[4] - x)).toBeLessThan(12)
  })

  it('blends from the pointer back to a scripted gaze', () => {
    const gaze = () => ({ yaw: 40, pitch: 0, mix: 1, spin: 0, wander: 0 })
    const p = player({ follow: true, gaze })
    window.dispatchEvent(
      new PointerEvent('pointermove', { clientX: -500, clientY: 50, pointerType: 'mouse' }),
    )
    p.advance(100)
    const before = p.frame().eyes[0]!.coefficients[4]
    expect(before).toBeLessThan(0)
    p.update({ gaze })
    p.advance(1)
    expect(Math.abs(p.frame().eyes[0]!.coefficients[4] - before)).toBeLessThan(12)
    p.advance(60)
    expect(p.frame().eyes[0]!.coefficients[4]).toBeGreaterThan(0)
  })

  it('keeps intermediate transitions on a tick spanning two boundaries', () => {
    const cycle = (['idle', 'thinking', 'wink'] as const).map((state) => ({
      state,
      duration: state === 'wink' ? 1 : 0.02,
    }))
    const p = player({ cycle, playing: true })
    p.advance(2, 60)
    const live = p.frame()
    expect(live).toEqual(p.renderAt(0.06))
  })

  it('keeps transitions across multiple laps but only reports the visible block', () => {
    const moved = vi.fn()
    const cycle = (['idle', 'thinking'] as const).map((state) => ({ state, duration: 0.04 }))
    const p = player({ cycle, playing: true, fps: 5, onBlockChange: moved })
    p.timer.advance(0)
    vi.advanceTimersByTime(200)
    p.timer.advance(200)

    const reference = new BotEngine()

    for (let i = 1; i <= 5; i++) {
      reference.setState(cycle[i % 2]!.state, i * 0.04)
    }

    expect(p.frame().dots).toEqual(reference.sample(0.2).dots)
    expect(moved).toHaveBeenCalledExactlyOnceWith(1)
  })
})

describe('cycle edits during playback', () => {
  it('clears a paused preview when a retimed block selects the original live state', () => {
    const idle = makeBlock('idle')
    const notify = makeBlock('notify')
    const options = {
      paused: true,
      elapsed: 0.65,
      onStateChange: vi.fn(),
      onElapsedChange: vi.fn(),
    }
    const p = player({
      ...options,
      cycle: [idle, notify],
    })
    p.advance(90)
    expect(p.timer.running).toBe(false)
    expect(p.renderAt(idle.duration + 1).notif).not.toBeNull()

    p.update({
      ...options,
      state: 'idle',
      cycle: [
        {
          state: 'thinking',
          duration: 0.2,
        },
        notify,
      ],
    })
    p.advance(90)
    expect(options.onElapsedChange.mock.lastCall?.[0]).toBeCloseTo(0.05)
    expect(options.onStateChange).toHaveBeenLastCalledWith('idle')
    expect(p.frame().notif).toBeNull()
    expect(p.timer.running).toBe(false)
  })

  it.each([{}, { frozenAt: 0.5 }])(
    'honors a new explicit state when the active block is retimed with %o',
    (settings) => {
      const onElapsedChange = vi.fn()
      const onStateChange = vi.fn()
      const options = {
        playing: false,
        elapsed: 0.65,
        onElapsedChange,
        onStateChange,
      }

      const p = player({
        ...options,
        ...settings,
        state: 'thinking',
        cycle: [makeBlock('idle'), makeBlock('wide')],
      })
      onElapsedChange.mockClear()
      onStateChange.mockClear()

      const next: AvatarProps = {
        ...options,
        state: 'notify',
        cycle: [
          {
            state: 'thinking',
            duration: 0.2,
          },
          makeBlock('wide'),
        ],
      }

      p.update({ ...next, ...settings })
      expect(onElapsedChange.mock.lastCall?.[0]).toBeCloseTo(0.05)
      expect(onStateChange).toHaveBeenCalledExactlyOnceWith('notify')

      if ('frozenAt' in settings) {
        expect(p.frame().notif).not.toBeNull()
        p.update(next)
      }

      p.advance(50)
      expect(p.frame().notif).not.toBeNull()
      expect(onStateChange).not.toHaveBeenCalledWith('thinking')
    },
  )

  it('carries excess time into the next block when only the duration changes on resume', () => {
    const onBlockChange = vi.fn()
    const onElapsedChange = vi.fn()
    const options = {
      cycle: [makeBlock('idle'), makeBlock('wide')],
      playing: false,
      onBlockChange,
      onElapsedChange,
    }
    const p = player(options)
    p.advance(1)
    p.seek(0, 0.65)

    p.update({
      ...options,
      cycle: [
        {
          state: 'idle',
          duration: 0.2,
        },
        makeBlock('wide'),
      ],
      playing: true,
    })
    p.advance(1)
    expect(onBlockChange).toHaveBeenCalledExactlyOnceWith(1)
    expect(onElapsedChange.mock.lastCall?.[0]).toBeCloseTo(0.47)
  })

  it('keeps the selected state when only a future block changes', () => {
    const onStateChange = vi.fn()
    const cycle = [makeBlock('idle'), makeBlock('thinking')]
    const props = {
      state: 'thinking',
      playing: false,
      onStateChange,
    } as const
    const p = player({ ...props, cycle })
    p.advance(60)
    expect(p.frame().eyes).toHaveLength(0)
    onStateChange.mockClear()

    p.update({ ...props, cycle: [...cycle, makeBlock('notify')] })
    p.advance(60)
    expect(onStateChange).not.toHaveBeenCalled()
    expect(p.frame().eyes).toHaveLength(0)
  })

  it.each([
    { offset: 0.25, duration: 1.6, expected: 0.25 },
    { offset: 0.25, duration: 0.2, expected: 0.05 },
    { offset: 0.6, duration: 0.2, expected: 0 },
  ])(
    'wraps a seek to $offset seconds when the new state lasts $duration seconds',
    ({ offset, duration, expected }) => {
      const onElapsedChange = vi.fn()
      const onStateChange = vi.fn()
      const props = {
        playing: true,
        initialPhase: 1.2,
        onElapsedChange,
        onStateChange,
      }
      const cycle = [makeBlock('idle'), makeBlock('thinking')]
      const p = player({ ...props, cycle })
      p.seek(1, offset)
      expect(onElapsedChange).toHaveBeenLastCalledWith(offset)

      p.update({
        ...props,
        cycle: [cycle[0]!, { state: 'wink', duration }],
      })
      expect(onStateChange).toHaveBeenLastCalledWith('wink')
      expect(onElapsedChange.mock.lastCall?.[0]).toBeCloseTo(expected)
      p.advance(2)
      expect(onElapsedChange.mock.lastCall?.[0]).toBeCloseTo(expected + 0.02)
    },
  )
})

describe('simultaneous updates to playback', () => {
  it.each(['resume', 'matching state'])('wraps an edited block during %s', (mode) => {
    const onElapsedChange = vi.fn()
    const onBlockChange = vi.fn()
    const cycle = [makeBlock('idle'), makeBlock('notify')]
    const initial = {
      cycle,
      playing: mode !== 'resume',
      onElapsedChange,
      onBlockChange,
    }
    const p = player(initial)
    p.advance(1)
    p.seek(0, 0.65)
    const options = mode === 'resume' ? initial : { ...initial, state: 'thinking' as const }

    if (mode === 'matching state') {
      p.update(options)
    }

    p.update({
      ...options,
      cycle: [{ state: 'thinking', duration: 0.2 }, cycle[1]!],
      playing: true,
    })
    expect(onElapsedChange.mock.lastCall?.[0]).toBeCloseTo(0.05)
    p.advance(1)
    expect(onBlockChange).not.toHaveBeenCalled()
    expect(onElapsedChange.mock.lastCall?.[0]).toBeCloseTo(0.07)
  })

  it.each([{ playing: false }, { playing: true, paused: true }])(
    'uses the explicit resume offset when editing a block from %o',
    (stopped) => {
      const onElapsedChange = vi.fn()
      const onBlockChange = vi.fn()
      const cycle = [makeBlock('idle'), makeBlock('notify')]
      const p = player({ ...stopped, cycle, onElapsedChange, onBlockChange })
      p.seek(0, 0.65)

      p.update({
        cycle: [{ state: 'thinking', duration: 0.2 }, cycle[1]!],
        playing: true,
        elapsed: 0.3,
        onElapsedChange,
        onBlockChange,
      })
      expect(onElapsedChange.mock.lastCall?.[0]).toBeCloseTo(0.1)
      p.advance(2)
      expect(onBlockChange).not.toHaveBeenCalled()
      expect(onElapsedChange.mock.lastCall?.[0]).toBeCloseTo(0.12)
    },
  )

  it.each(['echo', 'freeze', 'redirect'])(
    'keeps only valid seek notifications during a synchronous %s',
    (action) => {
      const events: (string | number)[] = []
      const props: AvatarProps = {
        block: 0,
        state: 'idle',
        onBlockChange(index) {
          events.push(index)

          if (action === 'freeze') {
            p.update({ ...props, frozenAt: 0 })
          } else {
            p.update({ ...props, block: index, state: action === 'echo' ? 'thinking' : 'notify' })
          }
        },
        onElapsedChange: (elapsed) => events.push(elapsed),
        onStateChange: (state) => events.push(state),
      }
      const p = player(props)
      events.length = 0
      p.seek(1, 0.25)
      expect(events).toEqual(action === 'redirect' ? [1] : [1, 0.25, 'thinking'])
    },
  )
})

describe('playback snapshots and pointer tracking', () => {
  it('freezes the playing block even when the initial state prop is still present', () => {
    const props = {
      state: 'idle',
      cycle: [{ state: 'idle', duration: 0.1 }, makeBlock('thinking')],
      playing: true,
      onStateChange: vi.fn(),
    } as const
    const p = player(props)
    p.advance(41)
    expect(props.onStateChange).toHaveBeenLastCalledWith('thinking')
    expect(p.frame().dots).toHaveLength(2)

    p.update({ ...props, frozenAt: 1 })
    expect(p.frame().dots).toHaveLength(2)
    expect(p.frame()).toEqual(new BotEngine(100, 'thinking').sample(1))

    p.update(props)
    p.advance(1)
    expect(p.frame().dots).toHaveLength(2)
  })

  it('draws the selected block when changing a frozen block index', () => {
    const props = {
      state: 'idle',
      frozenAt: 1,
      onStateChange: vi.fn(),
    } as const
    const p = player(props)

    p.update({ ...props, block: 1 })
    expect(props.onStateChange).toHaveBeenLastCalledWith('thinking')
    expect(p.frame().eyes).toHaveLength(0)
    expect(p.frame().dots).toHaveLength(2)
  })

  it('keeps a controlled preview across still times until another block is selected', () => {
    const onStateChange = vi.fn()
    const p = player({ state: 'idle', frozenAt: 0, onStateChange })
    p.renderAt(3)
    expect(onStateChange).toHaveBeenCalledWith('thinking')

    const echo = {
      state: 'thinking',
      onStateChange,
    } as const
    p.update({ ...echo, frozenAt: 0 })
    p.update({ ...echo, frozenAt: 1 })
    p.update({ ...echo, frozenAt: 1.5 })
    expect(p.frame().dots).toHaveLength(2)

    p.update({ ...echo, frozenAt: 1.5, block: 2 })
    expect(onStateChange).toHaveBeenLastCalledWith('wink')
    expect(p.frame().dots).toHaveLength(0)
    expect(p.frame().eyes).toHaveLength(2)
  })

  it.each(['preview', 'freeze'])(
    'preserves a newer frozen expression selected by gaze during %s',
    (mode) => {
      let change: (() => void) | undefined
      const props = {
        frozenAt: 1,
        gaze(time: number) {
          const run = change
          change = undefined
          run?.()
          return spinLook(time)
        },
      }
      const p = player(props)
      const frozenAt = mode === 'preview' ? 1 : 2
      change = () => p.update({ ...props, expression: 'happy', frozenAt })

      if (mode === 'preview') {
        p.renderAt(2)
      } else {
        p.update({ ...props, frozenAt })
      }

      expect(p.frame().eyes[0]?.w).toBe(EXPRESSION_BY_ID.get('happy')!.eyes[0].w * 100)
      expect(p.time()).toBe(frozenAt)
    },
  )

  it('releases the look when a live gaze script removes itself', () => {
    const timer = manualClock()
    let finished = false

    function gaze() {
      if (finished) {
        p.update({})
      }

      return {
        yaw: 40,
        pitch: 0,
        mix: 1,
        spin: 0,
        wander: 0,
      }
    }

    const p = player({ gaze }, timer)
    const reference = player({}, timer)
    p.advance(30)
    expect(p.frame().eyes[0]?.matrix).not.toBe(reference.frame().eyes[0]?.matrix)

    finished = true
    p.advance(120)
    expect(p.frame().eyes[0]?.matrix).toBe(reference.frame().eyes[0]?.matrix)
  })

  it.each([{ follow: false }, { follow: true, frozenAt: 0 }])(
    'forgets the last pointer when tracking stops with %o',
    (stopped) => {
      const timer = manualClock()
      const p = player({ follow: true }, timer)
      const reference = player({ follow: true }, timer)
      window.dispatchEvent(
        new PointerEvent('pointermove', { clientX: 1200, clientY: 50, pointerType: 'mouse' }),
      )
      p.advance(100)

      p.update(stopped)
      document.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }))
      reference.update(stopped)
      p.advance(80)
      p.update({ follow: true })
      reference.update({ follow: true })
      p.advance(120)

      expect(p.frame().eyes[0]?.matrix).toBe(reference.frame().eyes[0]?.matrix)
    },
  )
})

describe('playback updates during a preview or gaze callback', () => {
  it('does not treat a color change as a state echo after a preview', () => {
    const props = {
      state: 'idle',
      paused: true,
      onStateChange: vi.fn(),
    } as const
    const p = player(props)
    p.seek(1, 1)
    p.advance(65)
    expect(p.timer.running).toBe(false)
    expect(p.frame().dots).toHaveLength(2)

    p.renderAt(1)
    expect(props.onStateChange).toHaveBeenLastCalledWith('idle')
    expect(p.frame().dots).toHaveLength(0)

    const recolored = { ...props, color: '#ff0000' }
    p.update(recolored)
    p.update({ ...recolored, frozenAt: 1 })
    expect(p.frame()).toEqual(new BotEngine(100, 'thinking').sample(1))
  })

  it('samples the new gaze before pausing when a script replaces itself', () => {
    const look = {
      yaw: 40,
      pitch: 0,
      mix: 1,
      spin: 0,
      wander: 0,
    }
    const replacement = vi.fn(() => ({ ...look, yaw: -40 }))
    let replace = false

    function gaze() {
      if (replace) {
        replace = false
        p.update({ gaze: replacement, paused: true })
      }

      return look
    }

    const p = player({ gaze })
    p.advance(36)
    replace = true
    p.advance(80)
    expect(replacement).toHaveBeenCalled()
    expect(p.timer.running).toBe(false)

    const reference = new BotEngine()
    reference.setLook({ ...look, yaw: -40 }, p.time(), 0)
    expect(p.frame().eyes).toEqual(reference.sample(p.time()).eyes)
  })

  it('draws a block selected by a layer on the last frame before settling', () => {
    const onStateChange = vi.fn()
    const p = player({ paused: true, onStateChange })
    p.advance(200)
    expect(p.timer.running).toBe(false)

    let pending = true
    p.subscribe(() => {
      if (pending) {
        pending = false
        p.seek(1, 2)
      }
    })
    p.seek(0, 5)
    p.advance(200)
    expect(onStateChange).toHaveBeenLastCalledWith('thinking')
    expect(p.frame().dots).toHaveLength(2)
    expect(p.timer.running).toBe(false)
  })

  it.each([0, -1, 1e-18])(
    'settles when a layer keeps holding for %d seconds after its transition',
    (rest) => {
      const p = player({ paused: true })
      const end = p.clock() + 0.9

      p.subscribe(() => {
        const remaining = end - p.clock()
        p.hold(remaining > 0 ? remaining : rest)
      })
      p.advance(150)
      expect(p.clock()).toBeGreaterThanOrEqual(end)
      expect(p.timer.running).toBe(false)

      // React and Vue render the last frame after the player has already settled.
      p.hold(rest)
      expect(p.timer.running).toBe(false)

      const resumedAt = p.clock()
      p.hold(0.5)
      expect(p.timer.running).toBe(true)
      p.advance(150)
      expect(p.clock()).toBeGreaterThanOrEqual(resumedAt + 0.5)
      expect(p.timer.running).toBe(false)
    },
  )
})
