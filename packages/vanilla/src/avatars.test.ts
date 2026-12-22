// @vitest-environment happy-dom
import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import { BloubBot, BotEngine, createAvatars } from './index.js'
import { PlushBot } from './plush/index.js'
import * as warp from '../../plush/src/warp.js'
import * as tint from '../../plush/src/tintImage.js'
import { manualClock } from '../../../tests/helpers/clock.js'
import { stubImages } from '../../../tests/helpers/images.js'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('rejects a missing mount target before scheduling a frame', () => {
  const clock = manualClock()
  const target = document.querySelector('#missing')!

  expect(() => new BloubBot({ target })).toThrow('Bloub requires a target element')
  expect(() => new PlushBot({ target })).toThrow('Bloub requires a target element')
  expect(clock.running).toBe(false)
})

it('rolls back the SVG and pointer listener when the initial callback throws', () => {
  const clock = manualClock()
  const target = document.createElement('div')
  const detach = vi.spyOn(window, 'removeEventListener')
  const error = new Error('Initial playback failed')

  function mount() {
    return new BloubBot({
      target,
      follow: true,
      onStateChange() {
        throw error
      },
    })
  }

  expect(mount).toThrow(error)
  expect(target.children).toHaveLength(0)
  expect(detach).toHaveBeenCalledWith('pointermove', expect.any(Function))
  expect(clock.running).toBe(false)
})

it('does not start observing an avatar destroyed while unfreezing', () => {
  const clock = manualClock()
  const listen = vi.spyOn(document, 'addEventListener')
  const bot = new BloubBot({
    target: document.createElement('div'),
    frozenAt: 0,
    onStateChange() {
      bot.destroy()
    },
  })

  bot.update({ frozenAt: undefined, cycle: [] })
  expect(bot.svg.parentNode).toBeNull()
  expect(listen).not.toHaveBeenCalledWith('visibilitychange', expect.any(Function))
  expect(clock.running).toBe(false)
})

it('patches a stable SVG in place and removes only its own nodes and listeners', () => {
  const clock = manualClock()
  const target = document.createElement('div')
  const sibling = document.createElement('span')
  target.appendChild(sibling)
  const detach = vi.spyOn(window, 'removeEventListener')
  const bot = new BloubBot({ target, state: 'thinking', size: 64, color: 'purple', follow: true })
  onTestFinished(bot.destroy)
  const svg = bot.svg
  const path = svg.querySelector('mask path')!
  const initial = path.getAttribute('d')
  const observe = vi.spyOn(svg, 'setAttribute')
  clock.tick(5)

  expect(svg.namespaceURI).toBe('http://www.w3.org/2000/svg')
  expect(target.lastChild).toBe(svg)
  expect(svg.querySelector('mask path')).toBe(path)
  expect(path.getAttribute('d')).not.toEqual(initial)
  expect(observe).not.toHaveBeenCalled()

  bot.update({ frozenAt: 0.25, className: 'assistant', style: 'display:block' })
  expect(clock.running).toBe(false)
  expect(path.getAttribute('d')).toBe(new BotEngine(100, 'thinking').sample(0.25).bodyPath)
  bot.update({ ariaLabel: 'New label', className: undefined })
  expect(svg.getAttribute('aria-label')).toBe('New label')
  expect(svg.hasAttribute('class')).toBe(false)
  expect(svg.getAttribute('width')).toBe('64')
  expect(svg.getAttribute('style')).toBe('display:block')
  expect(svg.querySelector('rect')?.getAttribute('fill')).toBe('#8b5cf6')

  bot.update({ frozenAt: undefined })
  expect(clock.running).toBe(true)
  bot.destroy()
  bot.destroy()
  bot.update({ state: 'idle' })
  expect(target.children).toHaveLength(1)
  expect(target.firstChild).toBe(sibling)
  expect(clock.running).toBe(false)
  expect(detach).toHaveBeenCalledWith('pointermove', expect.any(Function))
})

it('supports cycle methods and a persistent browser layer', () => {
  const target = document.createElement('div')
  const onBlockChange = vi.fn()
  const onStateChange = vi.fn()
  const bot = new BloubBot({
    target,
    frozenAt: 0,
    onBlockChange,
    onStateChange,
    layer(context, group) {
      group.setAttribute('data-time', String(context.time()))
      group.setAttribute('fill', context.ink())
    },
  })
  onTestFinished(bot.destroy)
  const layer = target.querySelector('[data-time]')!
  bot.seek(1)
  expect(onBlockChange).toHaveBeenCalledWith(1)
  bot.renderAt(0.5)
  expect(onStateChange).toHaveBeenLastCalledWith('idle')
  expect(target.querySelector('[data-time]')).toBe(layer)
  expect(layer.getAttribute('data-time')).toBe('0.5')
  expect(target.querySelector('mask')).toBeNull()
  bot.update({ layer: undefined })
  expect(target.querySelector('mask')).toBeTruthy()
  bot.destroy()
  bot.seek(2)
  expect(onBlockChange).toHaveBeenCalledOnce()
})

it.each([false, true])('restores a single mask when a layer removes itself (existing: %s)', (existing) => {
  const bot = new BloubBot({ target: document.createElement('div'), frozenAt: 0 })
  onTestFinished(bot.destroy)

  if (existing) {
    bot.update({ layer: vi.fn() })
  }

  bot.update({
    layer() {
      bot.update({ layer: undefined })
    },
  })

  const mask = bot.svg.querySelector('mask')
  expect(mask).toBeTruthy()
  bot.update({ color: 'purple' })
  expect(bot.svg.querySelectorAll('mask')).toHaveLength(1)
  expect(bot.svg.querySelector('mask')).toBe(mask)
  expect(bot.svg.querySelector('rect')?.getAttribute('fill')).toBe('#8b5cf6')
})

it('can restore the original size after a layer resizes the avatar', () => {
  const bot = new BloubBot({ target: document.createElement('div'), size: 64, frozenAt: 0 })
  onTestFinished(bot.destroy)
  bot.update({
    layer: vi.fn().mockImplementationOnce(() => {
      bot.update({ size: 128 })
      expect(bot.svg.getAttribute('width')).toBe('128')
    }),
  })

  expect(bot.svg.getAttribute('width')).toBe('128')
  bot.update({ size: 64 })
  expect(bot.svg.getAttribute('width')).toBe('64')
  expect(bot.svg.getAttribute('height')).toBe('64')
})

it('keeps a frame frozen inside a live playback callback', () => {
  const clock = manualClock()
  const bot = new BloubBot({
    target: document.createElement('div'),
    playing: true,
    cycle: [{ state: 'thinking', duration: 3 }],
    onElapsedChange(seconds) {
      if (seconds > 0) {
        bot.update({ frozenAt: 1 })
      }
    },
  })
  onTestFinished(bot.destroy)

  clock.tick(2)
  const path = bot.svg.querySelector('mask path')!
  expect(path.getAttribute('d')).toBe(new BotEngine(100, 'thinking').sample(1).bodyPath)
  expect(clock.running).toBe(false)
})

it('stops reporting a superseded block after a nested seek or destroy', () => {
  const events: (number | string)[] = []
  const bot = new BloubBot({
    target: document.createElement('div'),
    frozenAt: 0,
    onBlockChange(index) {
      events.push(index)
      if (index === 1) {
        bot.seek(0, 0.25)
      }
    },

    onElapsedChange(seconds) {
      events.push(seconds)
      if (seconds === 0.5) {
        bot.destroy()
      }
    },

    onStateChange(state) {
      events.push(state)
    },
  })
  onTestFinished(bot.destroy)

  bot.seek(1)
  expect(events).toEqual([1, 0, 0.25, 'idle'])
  bot.seek(0, 0.5)
  expect(events).toEqual([1, 0, 0.25, 'idle', 0.5])
})

it.each([
  ['seek', [2, 0.25, 'notify']],
  ['update', [0, 'notify']],
  ['destroy', []],
  ['resize', [0, 'thinking']],
] as const)(
  'reports only the active block after a layer calls %s during a frozen update',
  (action, expected) => {
    const events: (number | string)[] = []
    const bot = new BloubBot({
      target: document.createElement('div'),
      frozenAt: 0,
      cycle: [
        { state: 'idle', duration: 1 },
        { state: 'thinking', duration: 1 },
        { state: 'notify', duration: 1 },
      ],
      onBlockChange: (index) => events.push(index),
      onElapsedChange: (seconds) => events.push(seconds),
      onStateChange: (state) => events.push(state),
    })
    onTestFinished(bot.destroy)

    const actions = {
      seek: () => bot.seek(2, 0.25),
      update: () => bot.update({ block: 2 }),
      destroy: bot.destroy,
      resize: () => bot.update({ size: 64 }),
    }

    bot.update({
      block: 1,
      layer: vi.fn().mockImplementationOnce(actions[action]),
    })
    expect(events).toEqual(expected)
  },
)

it('keeps a nested preview requested by a state callback', () => {
  const bot = new BloubBot({
    target: document.createElement('div'),
    frozenAt: 0,
    onStateChange(state) {
      if (state === 'thinking') {
        bot.renderAt(0.5)
      }
    },

    layer(context, group) {
      group.setAttribute('data-time', String(context.time()))
    },
  })
  onTestFinished(bot.destroy)

  bot.renderAt(3)
  expect(bot.svg.querySelector('[data-time]')?.getAttribute('data-time')).toBe('0.5')
  bot.update({ block: 1 })
  expect(bot.svg.querySelector('[data-time]')?.getAttribute('data-time')).toBe('0.5')
})

it('initializes marked descendants once with separate masks and allows remounting', () => {
  manualClock()
  const root = document.createElement('div')
  root.innerHTML =
    '<div data-bloub="ghost" data-size="41" data-color="purple" data-follow></div><div data-bloub="cloud"></div>'
  const avatars = createAvatars(root)
  expect(avatars).toHaveLength(2)
  expect(createAvatars(root)).toEqual([])
  const [first, second] = avatars
  expect(first!.svg.getAttribute('width')).toBe('41')
  expect(first!.svg.querySelector('rect')?.getAttribute('fill')).toBe('#8b5cf6')
  expect(first!.svg.querySelector('mask')!.id).not.toBe(second!.svg.querySelector('mask')!.id)
  first!.destroy()
  const more = createAvatars(root)
  expect(more).toHaveLength(1)
  more[0]!.destroy()
  second!.destroy()
  expect(root.querySelector('svg')).toBeNull()
})

it('ignores stale tints and removes an image error handler on destroy', async () => {
  stubImages()
  const target = document.createElement('div')
  let finish!: (value: string) => void
  const pending = new Promise<string>((resolve) => {
    finish = resolve
  })
  vi.spyOn(tint, 'tinted').mockReturnValueOnce(pending).mockResolvedValue('/next.webp')
  const bot = new PlushBot({ target, shape: 'ghost', color: 'purple', frozenAt: 0 })
  onTestFinished(bot.destroy)
  bot.update({ color: 'red' })
  await vi.waitFor(() => expect(target.querySelector('image')?.getAttribute('href')).toBe('/next.webp'))
  finish('/stale.webp')
  await pending
  expect(target.querySelector('image')?.getAttribute('href')).toBe('/next.webp')
  const group = target.querySelector('image')!.parentElement!
  const remove = vi.spyOn(group, 'removeEventListener')
  bot.destroy()
  expect(remove).toHaveBeenCalledWith('error', expect.any(Function), true)
  expect(target.childElementCount).toBe(0)
})

it('preserves hosted images across ticks and falls back on load failure', async () => {
  stubImages()
  const clock = manualClock()
  const target = document.createElement('div')
  const bot = new PlushBot({ target, character: 'nexo', assetBase: '/avatars/' })
  onTestFinished(bot.destroy)
  await vi.waitFor(() => expect(bot.svg.querySelector('image')).toBeTruthy())
  const image = bot.svg.querySelector('image')!
  const changes = vi.spyOn(image, 'setAttribute')
  clock.tick(8)
  expect(bot.svg.querySelector('image')).toBe(image)
  expect(changes).not.toHaveBeenCalled()
  image.dispatchEvent(new Event('error'))
  expect(bot.svg.querySelector('mask path')).toBeTruthy()
  expect(bot.svg.querySelector('image')).toBeNull()
})

it.each(['complete', 'unmount', 'fallback'])('handles WebGL warp lifecycle on %s', async (mode) => {
  const clock = manualClock()
  stubImages()
  const gl = { draw: vi.fn(), dispose: vi.fn() }
  const create = vi.spyOn(warp, 'createWarp').mockReturnValue(mode === 'fallback' ? null : gl)
  const bot = new PlushBot({
    target: document.createElement('div'),
    character: 'vita',
    transition: 'warp',
    paused: true,
  })
  onTestFinished(bot.destroy)
  await vi.waitFor(() => expect(bot.svg.querySelector('image')).toBeTruthy())
  clock.tick(80)
  bot.update({ character: 'nexo' })
  await vi.waitFor(() => expect(create).toHaveBeenCalledOnce())
  const canvas = bot.svg.querySelector('canvas')
  clock.tick(4)
  expect(create).toHaveBeenCalledOnce()

  if (mode === 'fallback') {
    expect(canvas).toBeNull()
    expect(bot.svg.querySelector('image')?.getAttribute('href')).toContain('nexo-body')
    return
  }

  expect(canvas).toBeInstanceOf(HTMLCanvasElement)
  expect(bot.svg.querySelector('canvas')).toBe(canvas)
  expect(gl.draw.mock.calls.length).toBeGreaterThan(1)

  if (mode === 'complete') {
    clock.tick(80)
    expect(bot.svg.querySelector('canvas')).toBeNull()
    expect(clock.running).toBe(false)
  }

  bot.destroy()
  expect(gl.dispose).toHaveBeenCalledOnce()
  expect(clock.running).toBe(false)
})
