// @vitest-environment happy-dom
import { createComponent, createSignal, createStore, flush, Show } from 'solid-js'
import { isServer, render } from '@solidjs/web'
import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import { stubImages } from '../../../tests/helpers/images.js'
import { manualClock } from '../../../tests/helpers/clock.js'
import { BloubBot, BotEngine, makeBlock } from './index.js'
import type { BloubBotRef, BotLayerContext, StateId } from './index.js'
import { PlushBot } from './plush/index.js'

afterEach(() => {
  vi.restoreAllMocks()
})

it('updates a mounted Solid SVG in place and removes it on disposal', () => {
  expect(isServer).toBe(false)
  const target = document.createElement('div')
  const [state, setState] = createSignal<StateId>('idle')
  const [size, setSize] = createSignal(45)
  let controls!: BloubBotRef
  const dispose = render(
    () =>
      createComponent(BloubBot, {
        get state() {
          return state()
        },

        get size() {
          return size()
        },

        class: 'avatar',
        frozenAt: 0.5,
        ref: (avatar) => {
          controls = avatar
        },
      }),
    target,
  )
  flush()
  const svg = target.querySelector('svg')!
  expect(svg.namespaceURI).toBe('http://www.w3.org/2000/svg')
  expect(controls.svg).toBe(svg)
  expect(svg.getAttribute('class')).toBe('avatar')
  expect(svg.getAttribute('width')).toBe('45')
  const mask = svg.querySelector('mask path')!
  setState('thinking')
  setSize(72)
  flush()
  expect(svg.getAttribute('width')).toBe('72')
  expect(svg.querySelector('mask path')).toBe(mask)
  expect(mask.getAttribute('d')).toBe(new BotEngine(100, 'thinking').sample(0.5).bodyPath)
  controls.renderAt(0.4)
  controls.seek(1)
  dispose()
  flush()
  expect(target.querySelector('svg')).toBeNull()
})

it('releases playback when the initial state handler disposes the root', () => {
  const clock = manualClock()
  const target = document.createElement('div')
  const [visible, setVisible] = createSignal(false)
  const detach = vi.spyOn(window, 'removeEventListener')
  const ref = vi.fn()
  const props = {
    follow: true,
    ref,
    onStateChange: () => dispose(),
  }

  const dispose = render(
    () =>
      createComponent(Show, {
        get when() {
          return visible()
        },

        children: () => createComponent(BloubBot, props),
      }),
    target,
  )
  flush()
  setVisible(true)
  flush()

  expect(target.querySelector('svg')).toBeNull()
  expect(detach).toHaveBeenCalledWith('pointermove', expect.any(Function))
  expect(clock.running).toBe(false)
  expect(ref).not.toHaveBeenCalled()
})

it('skips initial notifications if the first layer disposes the root', () => {
  const clock = manualClock()
  const target = document.createElement('div')
  const [visible, setVisible] = createSignal(false)
  const report = vi.fn()
  const props = {
    layer: () => dispose(),
    onElapsedChange: report,
    onStateChange: report,
  }

  const dispose = render(
    () =>
      createComponent(Show, {
        get when() {
          return visible()
        },

        children: () => createComponent(BloubBot, props),
      }),
    target,
  )
  flush()
  setVisible(true)
  flush()

  expect(target.childElementCount).toBe(0)
  expect(clock.request).not.toHaveBeenCalled()
  expect(report).not.toHaveBeenCalled()
})

it('reacts to plush props and renders a hosted texture inside the root SVG', async () => {
  stubImages()
  const target = document.createElement('div')
  const [size, setSize] = createSignal(30)
  let svg!: SVGSVGElement
  const dispose = render(
    () =>
      createComponent(PlushBot, {
        character: 'nexo',
        assetBase: '/avatars/',
        frozenAt: 0.5,
        get size() {
          return size()
        },
        ref: (element) => {
          svg = element
        },
      }),
    target,
  )
  onTestFinished(dispose)
  flush()
  expect(svg).toBe(target.firstElementChild)
  await vi.waitFor(() => expect(svg.querySelector('image')).toBeTruthy())
  const image = svg.querySelector('image')
  expect(image?.getAttribute('href')).toBe('/avatars/nexo-body.webp')
  setSize(96)
  flush()
  expect(svg.getAttribute('width')).toBe('96')
  expect(svg.querySelector('image')).toBe(image)
})

it('tracks edits to a cycle in a Solid store', () => {
  const target = document.createElement('div')
  const [cycle, setCycle] = createStore([makeBlock('idle')])
  const dispose = render(() => createComponent(BloubBot, { cycle, frozenAt: 0.5 }), target)
  onTestFinished(dispose)
  flush()
  const path = target.querySelector('mask path')!

  setCycle((blocks) => {
    blocks[0]!.state = 'thinking'
  })
  flush()
  expect(path.getAttribute('d')).toBe(new BotEngine(100, 'thinking').sample(0.5).bodyPath)
})

it('draws a frozen custom layer once per pose', () => {
  const target = document.createElement('div')
  const times: number[] = []

  function layer(context: BotLayerContext) {
    times.push(context.time())
  }

  const [time, setTime] = createSignal(0)
  const dispose = render(
    () =>
      createComponent(BloubBot, {
        layer,
        get frozenAt() {
          return time()
        },
      }),
    target,
  )
  onTestFinished(dispose)
  flush()
  expect(times).toEqual([0])

  setTime(0.5)
  flush()
  expect(times).toEqual([0, 0.5])
})

it('stops initial notifications when the elapsed handler disposes the root', () => {
  const clock = manualClock()
  const target = document.createElement('div')
  const [visible, setVisible] = createSignal(false)
  const onStateChange = vi.fn()
  const dispose = render(
    () =>
      createComponent(Show, {
        get when() {
          return visible()
        },

        children: () =>
          createComponent(BloubBot, {
            onElapsedChange: () => dispose(),
            onStateChange,
          }),
      }),
    target,
  )
  flush()
  setVisible(true)
  flush()
  expect(target.childElementCount).toBe(0)
  expect(clock.running).toBe(false)
  expect(onStateChange).not.toHaveBeenCalled()
})
