// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, createSSRApp, h, nextTick, reactive, shallowRef } from 'vue'
import type { App } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { BloubBot, BotEngine, makeBlock } from '../index.js'
import type { BloubBotProps, BloubBotRef, BotLayerContext, StateId } from '../index.js'
import { PlushBot } from '../plush/index.js'
import type { PlushBotProps } from '../plush/index.js'
import * as tint from '../../../plush/src/tintImage.js'
import * as warp from '../../../plush/src/warp.js'
import { manualClock } from '../../../../tests/helpers/clock.js'
import { stubImages } from '../../../../tests/helpers/images.js'

let app: App | undefined

afterEach(() => {
  app?.unmount()
  app = undefined
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function tick(clock: ReturnType<typeof manualClock>, count: number) {
  for (let i = 0; i < count && clock.running; i++) {
    clock.tick()
    await nextTick()
  }
}

function mountPlush(initial: PlushBotProps) {
  const props = shallowRef(initial)
  const host = document.createElement('div')

  stubImages()

  app = createApp(() => h(PlushBot, props.value))
  app.mount(host)

  return { props, host }
}

it('updates frozen frames, exposes playback and forwards native SVG attributes', async () => {
  const clock = manualClock()
  const host = document.createElement('div')
  const bot = shallowRef<BloubBotRef>()
  const props = shallowRef<BloubBotProps>({ state: 'thinking', frozenAt: 0, size: 32 })
  const onBlockChange = vi.fn()
  const onStateChange = vi.fn()

  app = createApp(() =>
    h(BloubBot, {
      ...props.value,
      ref: bot,
      class: 'avatar',
      ariaLabel: 'Assistant',
      onBlockChange,
      onStateChange,
    }),
  )
  app.mount(host)

  const svg = host.querySelector('svg')!
  expect(bot.value?.svg).toBe(svg)
  expect(svg.matches('.avatar[width="32"][aria-label="Assistant"]')).toBe(true)
  const path = () => svg.querySelector('mask path')!.getAttribute('d')
  const engine = new BotEngine(100, 'thinking')
  expect(path()).toBe(engine.sample(0).bodyPath)

  props.value = { state: 'thinking', frozenAt: 0.5, color: 'purple' }
  await nextTick()
  expect(path()).toBe(engine.sample(0.5).bodyPath)
  expect(svg.querySelector('rect')?.getAttribute('fill')).toBe('#8b5cf6')
  bot.value!.seek(1)
  expect(onBlockChange).toHaveBeenCalledWith(1)
  bot.value!.renderAt(0.5)
  await nextTick()
  expect(onStateChange).toHaveBeenLastCalledWith('idle')
  expect(clock.running).toBe(false)

  props.value = { state: 'idle', follow: true }
  await nextTick()
  expect(clock.running).toBe(true)
  await tick(clock, 3)
  app.unmount()
  app = undefined
  expect(clock.running).toBe(false)
  expect(bot.value).toBeNull()
})

it('preserves only the preview received by a one-time state listener', async () => {
  const bot = shallowRef<BloubBotRef>()
  const state = shallowRef<StateId>('idle')
  const onStateChangeOnce = vi.fn()
  let time = 0

  function layer(ctx: BotLayerContext) {
    time = ctx.time()
  }

  app = createApp(() =>
    h(BloubBot, { ref: bot, state: state.value, frozenAt: 0, onStateChangeOnce }, { layer }),
  )
  app.mount(document.createElement('div'))

  bot.value!.renderAt(3)
  state.value = 'thinking'
  await nextTick()
  expect(time).toBe(3)

  bot.value!.renderAt(0.5)
  state.value = 'idle'
  await nextTick()
  expect(time).toBe(0)
  expect(onStateChangeOnce).toHaveBeenCalledExactlyOnceWith('thinking')
})

it('releases playback when the initial state handler unmounts the app', async () => {
  const clock = manualClock()
  const host = document.createElement('div')
  const visible = shallowRef(false)
  const detach = vi.spyOn(window, 'removeEventListener')

  const root = createApp(() =>
    visible.value ? h(BloubBot, { follow: true, onStateChange: () => root.unmount() }) : null,
  )
  root.mount(host)
  visible.value = true
  await nextTick()

  expect(host.querySelector('svg')).toBeNull()
  expect(detach).toHaveBeenCalledWith('pointermove', expect.any(Function))
  expect(clock.running).toBe(false)
})

it('renders the named layer slot between the orbit paths', async () => {
  const host = document.createElement('div')
  const frozenAt = shallowRef(0.25)
  app = createApp(() =>
    h(
      BloubBot,
      { state: 'orbit', frozenAt: frozenAt.value },
      {
        layer: (ctx: BotLayerContext) =>
          h('path', { id: 'custom', d: ctx.frame().bodyPath, 'data-time': ctx.time() }),
      },
    ),
  )
  app.mount(host)

  expect(host.querySelector('mask')).toBeNull()
  expect(host.querySelector('#custom')?.getAttribute('data-time')).toBe('0.25')
  frozenAt.value = 1
  await nextTick()
  expect(host.querySelector('#custom')?.getAttribute('data-time')).toBe('1')
  expect(host.querySelector('path[stroke-width]')).toBeTruthy()
  expect(host.querySelector('stop[stop-color]')).toBeTruthy()
})

it('hydrates unique masks, hosted plush textures and a bundled placeholder', async () => {
  stubImages()
  const errors = vi.spyOn(console, 'error')
  const warnings = vi.spyOn(console, 'warn')
  const host = document.createElement('div')
  const root = () =>
    h('div', [
      h(BloubBot, { state: 'notify', frozenAt: 0.31 }),
      h(BloubBot, { state: 'orbit', frozenAt: 1 }),
      h(PlushBot, { character: 'nexo', assetBase: '/public/', frozenAt: 1.44 }),
      h(PlushBot, { character: 'vita', frozenAt: 0 }),
    ])
  const html = await renderToString(createSSRApp(root))

  expect(html).not.toContain('file:')
  expect(html).not.toContain('vita-body')
  expect(html).toContain('/public/nexo-body.webp')
  host.innerHTML = html
  const masks = [...host.querySelectorAll('mask')].map((node) => node.id)
  expect(masks.length).toBeGreaterThanOrEqual(2)
  expect(new Set(masks).size).toBe(masks.length)
  const svg = host.querySelector('svg')
  app = createSSRApp(root)
  app.mount(host)
  await vi.waitFor(() => expect(host.querySelector('image[href*="vita-body"]')).toBeTruthy())
  expect(host.querySelector('svg')).toBe(svg)
  expect(errors).not.toHaveBeenCalled()
  expect(warnings).not.toHaveBeenCalled()
})

it('switches characters, handles image errors and tints custom shapes', async () => {
  const clock = manualClock()
  vi.spyOn(tint, 'tinted').mockResolvedValue('/tinted.webp')
  const { props, host } = mountPlush({ character: 'nexo', frozenAt: 0 })
  const image = () => host.querySelector('image')!
  await vi.waitFor(() => expect(image()?.getAttribute('href')).toContain('nexo-body'))
  props.value = { character: 'vita', assetBase: '/assets/', frozenAt: 0, eyeScale: 0 }
  await vi.waitFor(() => expect(image().getAttribute('href')).toBe('/assets/vita-body.webp'))
  expect(host.querySelectorAll('image')).toHaveLength(1)
  image().dispatchEvent(new Event('error'))
  await nextTick()
  expect(host.querySelector('mask path')).toBeTruthy()
  props.value = { shape: 'ghost', color: 'blue', frozenAt: 1 }
  await vi.waitFor(() => expect(image().getAttribute('href')).toBe('/tinted.webp'))
  expect(clock.running).toBe(false)
})

it('draws and disposes WebGL during a paused warp', async () => {
  const clock = manualClock()
  const gl = { draw: vi.fn(), dispose: vi.fn() }
  vi.spyOn(warp, 'createWarp').mockReturnValue(gl)
  const { props, host } = mountPlush({ character: 'nexo', paused: true })
  await tick(clock, 80)
  props.value = { character: 'vita', paused: true, transition: 'warp' }
  await vi.waitFor(() => expect(host.querySelector('canvas')).toBeTruthy())
  await tick(clock, 80)
  expect(gl.draw.mock.calls.length).toBeGreaterThan(1)
  expect(gl.dispose).toHaveBeenCalledOnce()
  expect(host.querySelector('image')?.getAttribute('href')).toContain('vita-body')
  expect(clock.running).toBe(false)
})

it('freezes the incoming face and body together during a flip', async () => {
  const clock = manualClock()
  const { props, host } = mountPlush({ character: 'nexo', paused: true })
  await tick(clock, 80)
  props.value = { character: 'vita', paused: true, transition: 'flip' }
  await vi.waitFor(() => expect(clock.running).toBe(true))
  await tick(clock, 2)
  expect(host.querySelector('image')?.getAttribute('href')).toContain('nexo-body')
  props.value = { character: 'vita', frozenAt: 0 }
  await nextTick()
  expect(host.querySelector('image')?.getAttribute('href')).toContain('vita-body')
  expect(host.querySelector('svg svg image')?.getAttribute('href')).toContain('vita-eye')
  expect(clock.running).toBe(false)
})

it('tracks edits and removals in a reactive cycle', async () => {
  const host = document.createElement('div')
  const cycle = reactive([makeBlock('idle')])
  app = createApp(() => h(BloubBot, { cycle, frozenAt: 0.5 }))
  app.mount(host)
  const path = host.querySelector('mask path')!

  cycle[0]!.state = 'thinking'
  await nextTick()
  expect(path.getAttribute('d')).toBe(new BotEngine(100, 'thinking').sample(0.5).bodyPath)

  cycle.splice(0)
  await nextTick()
  expect(path.getAttribute('d')).toBe(new BotEngine(100, 'idle').sample(0.5).bodyPath)

  cycle.push(makeBlock('wink'))
  await nextTick()
  expect(path.getAttribute('d')).toBe(new BotEngine(100, 'wink').sample(0.5).bodyPath)
})

it('keeps elapsed time through equal cycles and applies edited durations', async () => {
  const clock = manualClock()
  const host = document.createElement('div')
  const cycle = reactive([makeBlock('idle'), makeBlock('thinking')])
  const onBlockChange = vi.fn()
  const onElapsedChange = vi.fn()
  app = createApp(() => h(BloubBot, { cycle, playing: true, onBlockChange, onElapsedChange }))
  app.mount(host)
  clock.tick(3)
  expect(onElapsedChange).toHaveBeenLastCalledWith(0.04)

  cycle[0] = makeBlock('idle')
  await nextTick()
  clock.tick()
  expect(onElapsedChange).toHaveBeenLastCalledWith(0.06)

  cycle[0]!.duration = 0.08
  await nextTick()
  clock.tick()
  expect(onBlockChange).toHaveBeenCalledExactlyOnceWith(1)
})

it.each(['mount', 'hydrate'])('isolates SVG references in independent Vue apps during %s', async (mode) => {
  const errors = vi.spyOn(console, 'error')
  const warnings = vi.spyOn(console, 'warn')
  const hosts = [document.createElement('div'), document.createElement('div')]
  const apps: App[] = []
  const hydrate = mode === 'hydrate'
  const shape = ['ghost', 'circle'] as const
  stubImages()

  try {
    for (const [i, host] of hosts.entries()) {
      const root = () =>
        h('div', [
          h(BloubBot, { shape: shape[i], frozenAt: 0 }),
          h(BloubBot, { state: 'orbit', frozenAt: 1 }),
          h(PlushBot, { character: 'nexo', assetBase: '/public/', frozenAt: 1.44 }),
        ])
      document.body.appendChild(host)
      if (hydrate) {
        host.innerHTML = await renderToString(createSSRApp(root))
      }
      const svg = host.querySelector('svg')
      const instance = hydrate ? createSSRApp(root) : createApp(root)
      instance.mount(host)
      apps.push(instance)
      if (hydrate) {
        expect(host.querySelector('svg')).toBe(svg)
        await nextTick()
      }
    }

    await nextTick()
    await vi.waitFor(() => expect(hosts.every((host) => host.querySelector('image'))).toBe(true))
    const ids = hosts.flatMap((host) => [...host.querySelectorAll('[id]')].map((node) => node.id))
    expect(new Set(ids).size).toBe(ids.length)
    for (const host of hosts) {
      expect(host.querySelector('linearGradient')).toBeTruthy()
      expect(host.querySelector('mask[id*="eyelid"]')).toBeTruthy()
      for (const node of host.querySelectorAll('[mask], [stroke^="url("]')) {
        const reference = node.getAttribute('mask') ?? node.getAttribute('stroke')!
        const definition = document.getElementById(reference.slice(5, -1))
        expect(host.contains(definition)).toBe(true)
      }
    }

    const remaining = hosts[1]!.innerHTML
    apps.shift()!.unmount()
    await nextTick()
    expect(hosts[1]!.innerHTML).toBe(remaining)
    expect(errors).not.toHaveBeenCalled()
    expect(warnings).not.toHaveBeenCalled()
  } finally {
    for (const instance of apps) {
      instance.unmount()
    }

    for (const host of hosts) {
      host.remove()
    }
  }
})

it('stops initial notifications when the elapsed handler unmounts the app', async () => {
  const clock = manualClock()
  const host = document.createElement('div')
  const visible = shallowRef(false)
  const onStateChange = vi.fn()
  const root = createApp(() =>
    visible.value
      ? h(BloubBot, {
          onElapsedChange: () => root.unmount(),
          onStateChange,
        })
      : null,
  )
  root.mount(host)
  visible.value = true
  await nextTick()
  expect(host.querySelector('svg')).toBeNull()
  expect(clock.running).toBe(false)
  expect(onStateChange).not.toHaveBeenCalled()
})
