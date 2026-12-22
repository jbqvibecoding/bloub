// @vitest-environment happy-dom
import { flushSync, mount, unmount } from 'svelte'
import { fromStore, writable } from 'svelte/store'
import { afterEach, expect, it, vi } from 'vitest'
import { stubImages } from '../../../tests/helpers/images.js'
import { manualClock } from '../../../tests/helpers/clock.js'
import { BloubBot, BotEngine } from './index.js'
import type { BotLayerContext, StateId } from './index.js'
import { PlushBot } from './plush/index.js'

afterEach(() => {
  vi.restoreAllMocks()
})

it('updates a Svelte avatar and exposes playback controls through the instance', async () => {
  const target = document.createElement('div')
  const state = fromStore(writable<StateId>('idle'))
  const onBlockChange = vi.fn()
  const avatar = mount(BloubBot, {
    target,
    props: {
      get state() {
        return state.current
      },
      onBlockChange,
      frozenAt: 0.5,
      class: 'assistant',
      size: 72,
    },
  })
  flushSync()
  const svg = target.querySelector('svg')!
  expect(avatar.svg).toBe(svg)
  expect(svg.getAttribute('class')).toBe('assistant')
  expect(svg.getAttribute('width')).toBe('72')
  const path = svg.querySelector('mask path')!
  state.current = 'thinking'
  flushSync()
  expect(svg.querySelector('mask path')).toBe(path)
  expect(path.getAttribute('d')).toBe(new BotEngine(100, 'thinking').sample(0.5).bodyPath)
  avatar.seek(1)
  expect(onBlockChange).toHaveBeenCalledWith(1)
  avatar.renderAt(0.4)
  await unmount(avatar)
  expect(target.querySelector('svg')).toBeNull()
})

it('releases playback when the initial state handler unmounts the avatar', () => {
  const clock = manualClock()
  const target = document.createElement('div')
  const detach = vi.spyOn(window, 'removeEventListener')
  const avatar = mount(BloubBot, {
    target,
    props: {
      follow: true,
      onStateChange() {
        void unmount(avatar)
      },
    },
  })
  flushSync()

  expect(target.querySelector('svg')).toBeNull()
  expect(detach).toHaveBeenCalledWith('pointermove', expect.any(Function))
  expect(clock.running).toBe(false)
})

it('skips initial notifications if the first layer unmounts the avatar', () => {
  const clock = manualClock()
  const target = document.createElement('div')
  const report = vi.fn()
  const avatar = mount(BloubBot, {
    target,
    props: {
      layer() {
        void unmount(avatar)
      },
      onElapsedChange: report,
      onStateChange: report,
    },
  })
  flushSync()

  expect(target.childElementCount).toBe(0)
  expect(clock.request).not.toHaveBeenCalled()
  expect(report).not.toHaveBeenCalled()
})

it('preserves the texture on a reactive size change and cleans up when removed', async () => {
  stubImages()
  const target = document.createElement('div')
  const size = fromStore(writable(48))
  const plush = mount(PlushBot, {
    target,
    props: {
      character: 'nexo',
      assetBase: '/avatars/',
      frozenAt: 0,
      get size() {
        return size.current
      },
    },
  })
  flushSync()
  const svg = plush.svg
  await vi.waitFor(() => expect(svg.querySelector('image')).toBeTruthy())
  const image = svg.querySelector('image')!
  expect(image.getAttribute('href')).toBe('/avatars/nexo-body.webp')
  size.current = 96
  flushSync()
  expect(svg.getAttribute('width')).toBe('96')
  expect(svg.querySelector('image')).toBe(image)
  await unmount(plush)
  expect(target.childElementCount).toBe(0)
})

it('tracks a reactive block in the same cycle array', async () => {
  const target = document.createElement('div')
  const state = fromStore(writable<StateId>('idle'))
  const cycle = [
    {
      get state() {
        return state.current
      },
      duration: 2,
    },
  ]
  const avatar = mount(BloubBot, { target, props: { cycle, frozenAt: 0.5 } })
  flushSync()
  const path = avatar.svg.querySelector('mask path')!

  state.current = 'thinking'
  flushSync()
  expect(path.getAttribute('d')).toBe(new BotEngine(100, 'thinking').sample(0.5).bodyPath)
  await unmount(avatar)
})

it('mounts directly into an empty SVG and draws each pose once', async () => {
  const target = document.createElement('div')
  const times: number[] = []

  function layer(context: BotLayerContext) {
    times.push(context.time())
  }

  const time = fromStore(writable(0))
  const avatar = mount(BloubBot, {
    target,
    props: {
      layer,
      get frozenAt() {
        return time.current
      },
    },
  })
  expect(target.querySelector('svg')!.childElementCount).toBe(0)
  flushSync()
  expect(times).toEqual([0])

  time.current = 0.5
  flushSync()
  expect(times).toEqual([0, 0.5])
  await unmount(avatar)
})

it('ignores controls when destroyed before the mount effect runs', async () => {
  const target = document.createElement('div')
  const report = vi.fn()
  const bot = mount(BloubBot, {
    target,
    props: {
      frozenAt: 0,
      onStateChange: report,
    },
  })
  const { seek, renderAt } = bot
  await unmount(bot)
  expect(target.childElementCount).toBe(0)

  seek(1)
  renderAt(0)
  expect(report).not.toHaveBeenCalled()
})

it('stops initial notifications when the elapsed handler unmounts the component', () => {
  const clock = manualClock()
  const target = document.createElement('div')
  const onStateChange = vi.fn()
  const avatar = mount(BloubBot, {
    target,
    props: {
      onElapsedChange() {
        void unmount(avatar)
      },
      onStateChange,
    },
  })
  flushSync()
  expect(target.childElementCount).toBe(0)
  expect(clock.running).toBe(false)
  expect(onStateChange).not.toHaveBeenCalled()
})
