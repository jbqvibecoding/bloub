// @vitest-environment happy-dom
import { setImmediate } from 'node:timers/promises'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { manualClock } from '../../../tests/helpers/clock.js'
import { stubImages } from '../../../tests/helpers/images.js'
import { ASSET_URLS } from './assets.js'
import { PLUSH_CHARACTER_BY_ID, PLUSH_STATES } from './catalogue.js'
import { createPlushDom } from './dom.js'
import type { PlushProps } from './player.js'
import { PLUSH_TRANSITIONS } from './transition.js'
import * as tint from './tintImage.js'

function bodyGeometry(host: HTMLElement) {
  const image = host.querySelector('svg image')!
  const group = image.parentElement!

  return [
    ...['href', 'x', 'y', 'width', 'height', 'transform', 'opacity'].map((a) => image.getAttribute(a)),
    group.getAttribute('opacity'),
    group.getAttribute('transform'),
  ]
}

function eyesHidden(host: HTMLElement) {
  const eyePads = [...host.querySelectorAll('svg svg image')]
  expect(eyePads.length, 'eye pads').toBeGreaterThan(0)

  return eyePads.every((i) => i.closest('[visibility="hidden"]') !== null)
}

function pendingImage<T = void>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((finish) => {
    resolve = finish
  })

  return { promise, resolve }
}

function mountPlush(loadTexture?: Parameters<typeof stubImages>[0]) {
  const host = document.createElement('div')
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  host.appendChild(svg)
  const clock = manualClock()
  const images = stubImages(loadTexture)
  const load = vi.spyOn(tint, 'tinted').mockImplementation(async (url, hex) => url + hex)
  let avatar: { update(props: PlushProps): void; destroy(): void } | undefined

  onTestFinished(() => {
    avatar?.destroy()
    load.mockRestore()
  })

  async function render(props: PlushProps) {
    const options = { paused: true, assetBase: '/avatars/', ...props }

    if (avatar) {
      avatar.update(options)
    } else {
      avatar = createPlushDom(options, ASSET_URLS).mount({ svg })
    }

    // Finish queued image and tint callbacks without advancing the animation clock.
    await setImmediate()
  }

  return {
    render,
    destroy: () => avatar?.destroy(),
    images,
    host,
    load,
    clock,
    body: () => host.querySelector('image[width="316"]'),
    eyeWidth: () => Number(host.querySelector('svg svg')!.getAttribute('width')),
    eyeTransform: () => host.querySelector('g[transform*="matrix"]')?.getAttribute('transform'),
  }
}

describe('plush body', () => {
  it('keeps the body still while the eyes animate', async () => {
    const { render, host } = mountPlush()
    const preset = { character: 'nexo', size: 96 } as const
    await render({ ...preset, frozenAt: 0 })
    const reference = bodyGeometry(host)
    const eyeFrames = new Set<string>()

    for (const state of PLUSH_STATES) {
      const expressions: Pick<PlushProps, 'expression'>[] =
        state === 'idle' || state === 'thinking'
          ? [{}, { expression: 'happy' }, { expression: 'unimpressed' }]
          : [{}]

      for (const face of expressions) {
        for (const frozenAt of [0.05, 0.2, 0.7, 1.9, 3.3]) {
          await render({ ...preset, ...face, state, frozenAt })
          expect(bodyGeometry(host), `${state} ${face.expression ?? 'default'} ${frozenAt}`).toEqual(
            reference,
          )
          eyeFrames.add(host.querySelector('g[transform*="matrix"]')!.getAttribute('transform')!)
        }
      }
    }

    expect(eyeFrames.size).toBeGreaterThan(10)
  })

  it('only applies fur contrast to custom bodies', async () => {
    const bot = mountPlush()
    await bot.render({ shape: 'circle', state: 'thinking', color: '#3b93f0', frozenAt: 1 })
    expect(bot.load).toHaveBeenCalledWith('/avatars/shape-circle.webp', '#3b93f0', 'body')
    expect(bot.load).toHaveBeenCalledWith('/avatars/ball.webp', '#3b93f0', 'ball')

    bot.load.mockClear()
    await bot.render({ character: 'nexo', state: 'notify', frozenAt: 1 })
    expect(bot.load).toHaveBeenCalledTimes(1)
    expect(bot.load).toHaveBeenCalledWith('/avatars/ball.webp', expect.any(String), 'ball')
  })

  it.each(['vita-body', 'vita-eye0-y', 'vita-eye1-x'])(
    'waits for %s before revealing the first pose',
    async (file) => {
      const delayed = pendingImage()
      const bot = mountPlush(async (url) => {
        if (url.endsWith(file + '.webp')) {
          await delayed.promise
        }
      })
      await bot.render({ character: 'vita', frozenAt: 0 })
      expect(bot.host.querySelector('mask path')).toBeTruthy()
      expect(bot.host.querySelector('image')).toBeNull()

      delayed.resolve()
      await setImmediate()
      expect(bot.body()?.getAttribute('href')).toContain('vita-body')
      expect(eyesHidden(bot.host)).toBe(false)
    },
  )

  it.each([{ eyeScale: 0 }, { state: 'asleep' }] as const)(
    'waits for both eyes when leaving %o',
    async (hidden) => {
      const delayed = pendingImage()
      const bot = mountPlush(async (url) => {
        if (url.endsWith('vita-eye0-y.webp')) {
          await delayed.promise
        }
      })
      const preset = { character: 'vita', frozenAt: 1 } as const
      await bot.render({ ...preset, ...hidden })
      expect(bot.body()).toBeTruthy()
      await bot.render(preset)
      expect(bot.host.querySelector('image')).toBeNull()
      expect(bot.host.querySelector('mask path')).toBeTruthy()
      delayed.resolve()
      await setImmediate()
      expect(bot.host.querySelector('image[href*="vita-eye0-y"]')).toBeTruthy()
      expect(bot.host.querySelector('image[href*="vita-eye1-x"]')).toBeTruthy()
    },
  )

  it('only requires orientations used by the pose and checks again on expression changes', async () => {
    const bot = mountPlush(async (url) => {
      if (url.endsWith('nexo-eye0-x.webp')) {
        throw new Error('missing horizontal texture')
      }
    })
    const preset = { character: 'nexo', frozenAt: 1 } as const
    await bot.render(preset)
    expect(bot.body()).toBeTruthy()
    expect(bot.images.some((url) => url.endsWith('-x.webp'))).toBe(false)
    await bot.render({ ...preset, expression: PLUSH_CHARACTER_BY_ID.get('cloe')!.face })
    expect(bot.host.querySelector('image')).toBeNull()
    await bot.render(preset)
    expect(bot.body()).toBeTruthy()
  })

  it('reports only the requested textures and ignores a late failure after changing presets', async () => {
    const delayed = pendingImage()
    const bot = mountPlush(async (url) => {
      if (url.includes('vita-body')) {
        await delayed.promise
        throw new Error('obsolete')
      }

      if (url.includes('cloe-eye0-x') || url.includes('nexo-eye0-x')) {
        throw new Error('missing')
      }
    })
    const onTextureStatus = vi.fn()
    await bot.render({ character: 'vita', onTextureStatus })
    await bot.render({ character: 'nexo', onTextureStatus })
    delayed.resolve()
    await setImmediate()
    expect(onTextureStatus.mock.calls.flat()).toEqual(['loading', 'ready'])
    await bot.render({ character: 'cloe', onTextureStatus })
    expect(onTextureStatus.mock.calls.flat()).toEqual(['loading', 'ready', 'loading', 'error'])
    await bot.render({ character: 'cloe', state: 'asleep', onTextureStatus })
    expect(onTextureStatus).toHaveBeenLastCalledWith('ready')
  })

  it('cancels pending decodes and stops the clock if the initial texture listener throws', async () => {
    const clock = manualClock()
    stubImages()
    const target = document.createElement('div')
    const onTextureStatus = vi.fn().mockImplementationOnce(() => {
      throw new Error('listener failed')
    })
    const avatar = createPlushDom(
      { character: 'nexo', assetBase: '/avatars/', onTextureStatus },
      ASSET_URLS,
    )
    expect(() => avatar.mount({ target })).toThrow('listener failed')
    await setImmediate()
    expect(target.childElementCount).toBe(0)
    expect(onTextureStatus).toHaveBeenCalledOnce()
    expect(clock.running).toBe(false)
  })

  it('releases the player when the first texture callback removes the owner', async () => {
    const clock = manualClock()
    stubImages()
    const target = document.createElement('div')
    const onTextureStatus = vi.fn((): void => avatar.disconnect())
    const avatar = createPlushDom(
      { character: 'vita', assetBase: '/avatars/', onTextureStatus },
      ASSET_URLS,
    )
    avatar.mount({ target })
    await setImmediate()
    expect(target.childElementCount).toBe(0)
    expect(onTextureStatus).toHaveBeenCalledOnce()
    expect(clock.running).toBe(false)
  })

  it('ignores both successful and failed texture completions after teardown', async () => {
    const delayed = pendingImage()
    const onTextureStatus = vi.fn()
    const bot = mountPlush(async (url) => {
      await delayed.promise

      if (url.includes('eye0')) {
        throw new Error('late failure')
      }
    })
    await bot.render({ character: 'nexo', onTextureStatus })
    expect(onTextureStatus).toHaveBeenCalledExactlyOnceWith('loading')
    bot.destroy()
    delayed.resolve()
    await setImmediate()
    expect(onTextureStatus).toHaveBeenCalledOnce()
    expect(bot.clock.running).toBe(false)
  })

  it('ignores the first decode when the selection changes before it finishes', async () => {
    const delayed = pendingImage()
    const bot = mountPlush(async (url) => {
      if (url.includes('nexo-body')) {
        await delayed.promise
      }
    })
    await bot.render({ character: 'nexo' })
    await bot.render({ character: 'vita' })
    delayed.resolve()
    await setImmediate()
    expect(bot.body()?.getAttribute('href')).toContain('vita-body')
    expect(bot.host.querySelector('image[href*="nexo"]')).toBeNull()
  })

  it('reveals the eyes only when the tinted body is ready', async () => {
    const bot = mountPlush()
    const tint = pendingImage<string>()
    bot.load.mockReturnValueOnce(tint.promise)

    await bot.render({ shape: 'circle', color: '#3b93f0', frozenAt: 0 })
    expect(bot.body()).toBeNull()
    expect(bot.host.querySelector('mask path')).toBeTruthy()
    expect(bot.host.querySelector('image')).toBeNull()

    tint.resolve('/tinted.webp')
    await setImmediate()
    expect(bot.body()?.getAttribute('href')).toBe('/tinted.webp')
    expect(eyesHidden(bot.host)).toBe(false)
  })

  it('uses the right texture when only the right eye faces the viewer', async () => {
    const { host, render } = mountPlush()
    const vita = PLUSH_CHARACTER_BY_ID.get('vita')!
    await render({
      character: vita.id,
      expression: {
        ...vita.face,
        gaze: { yaw: -90, pitch: 0, roll: 0 },
      },
      frozenAt: 0,
    })

    const eyes = [...host.querySelectorAll('svg svg image')]
    expect(eyes.length).toBeGreaterThan(0)
    expect(eyes.every((eye) => eye.getAttribute('href')?.includes('vita-eye1-x.webp'))).toBe(true)
  })

  it('omits a custom eye that rounds to zero width without invalid texture coordinates', async () => {
    const { host, render } = mountPlush()
    const { face } = PLUSH_CHARACTER_BY_ID.get('vita')!

    await render({
      character: 'vita',
      expression: {
        ...face,
        eyes: [{ ...face.eyes[0], w: 1e-8 }, face.eyes[1]],
      },
      frozenAt: 0,
    })

    expect(host.innerHTML).not.toMatch(/Infinity|NaN/)
    expect(host.querySelector('image[href*="vita-eye0"]')).toBeNull()
    expect(host.querySelector('image[href*="vita-eye1"]')).toBeTruthy()
  })

  it('keeps the eyelid transform finite at grazing angles during a blink', async () => {
    const { host, render } = mountPlush()
    const nexo = PLUSH_CHARACTER_BY_ID.get('nexo')!

    for (const pitch of [-79, -78, -77]) {
      await render({
        character: nexo.id,
        expression: {
          ...nexo.face,
          gaze: { yaw: 27, pitch, roll: 0 },
        },
        frozenAt: 1.481,
      })
      expect(host.querySelector('mask')).toBeTruthy()
      expect(host.innerHTML).not.toMatch(/Infinity|NaN/)
    }
  })
})

describe('responsive plush eyes', () => {
  it('updates frozen eyes immediately without requesting new textures or animation frames', async () => {
    const bot = mountPlush()

    async function preview(size: number, options: Pick<PlushProps, 'eyeScale'> = {}) {
      await bot.render({ shape: 'ghost', expression: 'attentive', size, ...options, frozenAt: 0 })
      expect(bot.clock.running).toBe(false)
      return bot.eyeWidth()
    }

    const large = await preview(96)
    const tiny = await preview(20)
    expect(tiny).toBeGreaterThan(large)
    expect(await preview(16)).toBe(tiny)
    expect(await preview(20, { eyeScale: 1 })).toBe(large)
    expect(await preview(20, { eyeScale: 1.2 })).toBe(large)
    expect(bot.host.querySelector('g[transform*="scale(1.2)"]')).toBeTruthy()
    expect(await preview(20)).toBe(tiny)
    expect(bot.load).toHaveBeenCalledOnce()
    expect(bot.images).toHaveLength(2)
  })

  it.each([true, false])(
    'uses the displayed SVG size for slice overlap when frozen is %s',
    async (frozen) => {
      let resize!: (width: number, height: number) => void
      const disconnect = vi.fn()
      const observe = vi.fn()
      vi.stubGlobal(
        'ResizeObserver',
        class {
          observe = observe
          disconnect = disconnect

          unobserve = vi.fn()

          constructor(callback: ResizeObserverCallback) {
            resize = (width, height) =>
              callback(
                [
                  {
                    target: document.documentElement,
                    borderBoxSize: [],
                    contentBoxSize: [],
                    contentRect: new DOMRect(0, 0, width, height),
                    devicePixelContentBoxSize: [{ inlineSize: width * 2, blockSize: height * 2 }],
                  },
                ],
                this,
              )
          }
        },
      )
      const bot = mountPlush()
      await bot.render({ character: 'nexo', size: 768, ...(frozen && { frozenAt: 1 }) })
      const sliceLength = () => Number(bot.host.querySelector('svg svg')!.getAttribute('height'))
      const original = sliceLength()
      const images = bot.images.length
      const running = bot.clock.running
      expect(observe).toHaveBeenCalledOnce()
      resize(384, 192)
      const narrow = sliceLength()
      expect(narrow).toBeGreaterThan(original)
      resize(192, 192)
      expect(sliceLength()).toBe(narrow)
      resize(0, 0)
      expect(sliceLength()).toBe(narrow)
      resize(768, 768)
      expect(sliceLength()).toBe(original)
      expect(bot.images).toHaveLength(images)
      expect(bot.clock.running).toBe(running)
      bot.destroy()
      expect(disconnect).toHaveBeenCalledOnce()
      resize(100, 100)
      expect(sliceLength()).toBe(original)
    },
  )

  it('finishes a flip with responsive eyes on the new body', async () => {
    const bot = mountPlush()
    const props = { shape: 'triangle', expression: 'curious' } as const

    await bot.render({ character: 'vita', size: 96 })
    bot.clock.tick(80)
    await bot.render({ ...props, size: 96 })
    bot.clock.tick(5)
    await bot.render({ ...props, size: 20 })
    expect(bot.body()?.getAttribute('href')).toContain('vita-body')
    bot.clock.tick(80)
    expect(bot.clock.running).toBe(false)
    expect(bot.body()?.getAttribute('href')).toContain('shape-triangle')
    const width = bot.eyeWidth()
    await bot.render({ ...props, size: 20, frozenAt: 0 })
    expect(width).toBeCloseTo(bot.eyeWidth(), 2)
  })
})

describe('plush asset changes', () => {
  it.each([
    ['flip', 'vita-body'],
    ['flip', 'vita-eye1-x'],
    ['warp', 'nexo-body'],
  ] as const)('keeps the whole avatar during %s until %s loads', async (transition, texture) => {
    const pending = pendingImage()
    const load = vi.fn(async (url: string, crossOrigin: string | null) => {
      if (url.endsWith(`${texture}.webp`) && (transition !== 'warp' || crossOrigin)) {
        await pending.promise
      }
    })
    const bot = mountPlush(load)
    await bot.render({ character: 'nexo' })
    bot.clock.tick(80)
    await bot.render({ character: 'vita', transition })
    bot.clock.tick(80)
    expect(bot.body()?.getAttribute('href')).toContain('nexo-body')
    expect(bot.host.querySelector('svg svg image')?.getAttribute('href')).toContain('nexo-eye')

    pending.resolve()
    await setImmediate()
    bot.clock.tick(80)
    expect(bot.body()?.getAttribute('href')).toContain('vita-body')
    expect(bot.host.querySelector('svg svg image')?.getAttribute('href')).toContain('vita-eye')

    if (transition === 'warp') {
      expect(load).toHaveBeenCalledWith('/avatars/vita-body.webp', 'anonymous')
      expect(bot.body()?.getAttribute('crossorigin')).toBe('anonymous')
    }
  })

  it('uses ordinary SVG requests for frozen previews and recovers from a blocked warp', async () => {
    const bot = mountPlush(async (_, crossOrigin) => {
      if (crossOrigin) {
        throw new Error('CORS denied')
      }
    })

    await bot.render({ character: 'nexo', transition: 'warp', frozenAt: 0 })
    expect(bot.body()?.hasAttribute('crossorigin')).toBe(false)
    await bot.render({ character: 'vita', transition: 'warp' })
    bot.clock.tick(80)
    expect(bot.body()?.getAttribute('href')).toContain('nexo-body')
    await bot.render({ character: 'vita', transition: 'flip' })
    bot.clock.tick(80)
    expect(bot.body()?.getAttribute('href')).toContain('vita-body')
  })

  it.each(PLUSH_TRANSITIONS)('reaches the latest %s selection within one effect', async (transition) => {
    const bot = mountPlush()
    await bot.render({ character: 'nexo', transition })
    await bot.render({ character: 'malu', transition })
    bot.clock.tick(6)
    await bot.render({ character: 'vita', transition })
    bot.clock.tick(25)
    expect(bot.body()?.getAttribute('href')).toContain('vita-body')
    expect(bot.host.querySelector('image[href*="vita-eye"]')).toBeTruthy()
    bot.clock.tick(65)
    expect(bot.body()?.getAttribute('href')).toContain('vita-body')
    expect(bot.host.querySelector('filter, canvas')).toBeNull()
    expect(bot.clock.running).toBe(false)
  })

  it.each(['dissolve', 'warp'] as const)(
    'retains the dominant body when interrupting a %s before or after the blend crosses halfway',
    async (transition) => {
      const delayed = pendingImage()
      const bot = mountPlush(async (url) => {
        if (url.includes('cloe-body')) {
          await delayed.promise
        }
      })
      const start = { character: 'nexo', transition } as const
      const next = { character: 'vita', transition } as const
      const pending = { character: 'cloe', transition } as const
      await bot.render(start)
      await bot.render(next)
      await bot.render(pending)
      expect(bot.body()?.getAttribute('href')).toContain('nexo-body')
      expect(bot.host.querySelector('image[href*="vita"], filter, canvas')).toBeNull()
      bot.clock.tick(80)
      expect(bot.body()?.getAttribute('href')).toContain('nexo-body')

      await bot.render(next)
      bot.clock.tick(8)
      await bot.render(pending)
      expect(bot.body()?.getAttribute('href')).toContain('vita-body')
      expect(bot.host.querySelector('image[href*="nexo"], filter, canvas')).toBeNull()
      delayed.resolve()
      await setImmediate()
      bot.clock.tick(80)
      expect(bot.body()?.getAttribute('href')).toContain('cloe-body')
      expect(bot.clock.running).toBe(false)
    },
  )

  it.each([5, 28])('keeps the visible side when a flip is interrupted after %i ticks', async (ticks) => {
    const pending = pendingImage()
    const bot = mountPlush(async (url) => {
      if (url.includes('cloe-eye')) {
        await pending.promise
      }
    })
    await bot.render({ character: 'nexo' })
    await bot.render({ character: 'vita' })
    bot.clock.tick(ticks)
    const visible = bot.body()?.getAttribute('href')
    expect(visible).toContain(ticks === 5 ? 'nexo-body' : 'vita-body')
    await bot.render({ character: 'cloe' })
    bot.clock.tick(80)
    expect(bot.body()?.getAttribute('href')).toBe(visible)
    pending.resolve()
    await setImmediate()
    bot.clock.tick(25)
    expect(bot.body()?.getAttribute('href')).toContain('cloe-body')
  })

  it.each(['queued', 'flipping'])('waits for eyes enabled while a replacement is %s', async (phase) => {
    const pending = pendingImage()
    const bot = mountPlush(async (url) => {
      if (url.includes('vita-eye')) {
        await pending.promise
      }
    })

    await bot.render({ character: 'nexo' })

    if (phase === 'queued') {
      await bot.render({ character: 'malu' })
      bot.clock.tick(8)
    }

    await bot.render({ character: 'vita', eyeScale: 0 })
    bot.clock.tick(6)
    expect(bot.images.some((file) => file.includes('vita-eye'))).toBe(false)
    await bot.render({ character: 'vita' })
    bot.clock.tick(80)
    expect(bot.body()?.getAttribute('href')).toContain('nexo-body')
    pending.resolve()
    await setImmediate()
    bot.clock.tick(80)
    expect(bot.body()?.getAttribute('href')).toContain('vita-body')
  })

  it('ignores failed and superseded textures while frozen', async () => {
    const pending = pendingImage()
    const bot = mountPlush(async (url) => {
      if (url.includes('vita-body')) {
        throw new Error('missing body')
      }

      if (url.includes('cloe-body')) {
        await pending.promise
      }
    })

    await bot.render({ character: 'nexo', frozenAt: 0 })
    await bot.render({ character: 'vita', frozenAt: 0 })
    expect(bot.body()?.getAttribute('href')).toContain('nexo-body')
    await bot.render({ character: 'cloe', frozenAt: 0 })
    expect(bot.body()?.getAttribute('href')).toContain('nexo-body')
    await bot.render({ character: 'fred', frozenAt: 0 })
    pending.resolve()
    await setImmediate()
    expect(bot.body()?.getAttribute('href')).toContain('fred-body')
  })

  it('finishes a paused transition with the original effect and accepts another request', async () => {
    const bot = mountPlush()
    await bot.render({ color: 'red' })
    expect(bot.body()).toBeTruthy()
    bot.clock.tick(80)
    expect(bot.clock.running).toBe(false)

    await bot.render({
      color: 'purple',
      transition: 'dissolve',
    })
    expect(bot.host.querySelector('feTurbulence')).toBeTruthy()
    bot.clock.tick(8)
    await bot.render({
      color: 'purple',
      transition: 'flip',
    })
    bot.clock.tick(80)
    expect(bot.clock.running).toBe(false)
    expect(bot.body()?.parentElement?.getAttribute('transform')).toBeNull()
    expect(bot.body()?.getAttribute('href')).toContain('#8b5cf6')

    await bot.render({ color: 'blue' })
    expect(bot.clock.running).toBe(true)
    bot.clock.tick(80)
    expect(bot.body()?.getAttribute('href')).toContain('#3b93f0')
    expect(bot.images.filter((url) => url.includes('fred-eye'))).toHaveLength(2)
  })

  it('cuts to the new face immediately without restarting the avatar clock', async () => {
    const bot = mountPlush()
    const eyes = () =>
      [...bot.host.querySelectorAll('g[transform*="matrix"]')].map((g) => g.getAttribute('transform'))

    await bot.render({ character: 'vita' })
    bot.clock.tick(11)
    const svg = bot.host.querySelector('svg')
    await bot.render({ character: 'cloe', transition: 'cut' })
    const first = eyes()
    expect(first).toHaveLength(2)
    expect(bot.host.querySelector('svg')).toBe(svg)
    expect(bot.body()?.getAttribute('href')).toContain('cloe-body')
    await bot.render({ character: 'cloe', frozenAt: 0.2 })
    expect(first).toEqual(eyes())
  })

  it('keeps a resting avatar paused through a cut and allows the next flip', async () => {
    const bot = mountPlush()
    await bot.render({ character: 'vita' })
    bot.clock.tick(80)
    await bot.render({ character: 'cloe', transition: 'cut' })
    expect(bot.clock.running).toBe(false)

    await bot.render({ character: 'nexo', transition: 'flip' })
    expect(bot.clock.running).toBe(true)
    expect(bot.body()?.getAttribute('href')).toContain('cloe-body')
    bot.clock.tick(80)
    expect(bot.body()?.getAttribute('href')).toContain('nexo-body')
    expect(bot.clock.running).toBe(false)
  })

  it('hides the eyes at zero scale without fetching the pads', async () => {
    const bot = mountPlush()
    await bot.render({ character: 'nexo', eyeScale: 0, frozenAt: 1 })
    expect(bot.images).toHaveLength(1)
    expect(bot.images[0]).toContain('-body.webp')
    expect(bot.host.querySelectorAll('image')).toHaveLength(1)
    expect(bot.body()).toBeTruthy()
    await bot.render({ character: 'nexo', eyeScale: 1, frozenAt: 1 })
    expect(eyesHidden(bot.host)).toBe(false)
  })

  it('retains the previous body and eyes if a replacement fails, then accepts a new tint', async () => {
    const bot = mountPlush()
    await bot.render({ character: 'nexo' })
    bot.clock.tick(80)
    bot.load.mockRejectedValueOnce(new Error('image unavailable'))
    await bot.render({
      shape: 'triangle',
      assetBase: '/missing/',
    })
    expect(bot.load).toHaveBeenCalledWith('/missing/shape-triangle.webp', '#0a0a0c', 'body')
    bot.clock.tick(80)
    expect(bot.body()?.getAttribute('href')).toBe('/avatars/nexo-body.webp')
    expect(eyesHidden(bot.host)).toBe(false)
    expect(bot.host.querySelector('svg svg image')?.getAttribute('href')).toMatch(/^\/avatars\/nexo-eye/)

    await bot.render({
      shape: 'ghost',
      transition: 'cut',
    })
    expect(bot.body()?.getAttribute('href')).toContain('shape-ghost')
  })

  it('coalesces colors on a cold start while keeping the requested flat color visible', async () => {
    const bot = mountPlush()
    const first = pendingImage<string>()
    bot.load.mockReturnValueOnce(first.promise)
    const base = { shape: 'ghost', frozenAt: 1 } as const

    for (const color of ['blue', 'yellow', 'purple', '#123456']) {
      await bot.render({ ...base, color })
      expect(bot.body()).toBeNull()
    }

    expect(bot.host.querySelector('rect')?.getAttribute('fill')).toBe('#123456')
    expect(bot.load).toHaveBeenCalledOnce()
    first.resolve('/unused.webp')
    await setImmediate()
    expect(bot.images).not.toContain('/unused.webp')
    expect(bot.load).toHaveBeenCalledTimes(2)
    expect(bot.body()?.getAttribute('href')).toContain('#123456')
  })

  it('cancels the slow preview deadline on teardown', async () => {
    const bot = mountPlush()
    bot.load.mockReturnValueOnce(pendingImage<string>().promise)
    await bot.render({ color: 'purple', frozenAt: 1 })
    await bot.render({ color: 'red', frozenAt: 1 })
    bot.destroy()
    vi.runAllTimers()
    expect(bot.load).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('returns to a cached tint immediately and ignores the old preview when encoding finishes', async () => {
    const bot = mountPlush()
    const base = { shape: 'ghost', frozenAt: 1 } as const
    await bot.render({ ...base, color: 'blue' })
    const cached = bot.body()?.getAttribute('href')
    await bot.render({ ...base, color: 'red' })
    const delayed = pendingImage<string>()
    bot.load.mockReturnValueOnce(delayed.promise)
    await bot.render({ ...base, color: 'green' })
    const ready = vi.spyOn(tint, 'hasBodyTint').mockReturnValue(true)
    onTestFinished(() => ready.mockRestore())
    await bot.render({ ...base, color: 'blue' })
    expect(bot.body()?.getAttribute('href')).toBe(cached)
    delayed.resolve('/obsolete.webp')
    await setImmediate()
    expect(bot.body()?.getAttribute('href')).toBe(cached)
    expect(bot.images).not.toContain('/obsolete.webp')
  })

  it('shows completed drag previews and only tints the latest queued color', async () => {
    const bot = mountPlush()
    const base = { shape: 'ghost', frozenAt: 1 } as const
    await bot.render(base)
    bot.load.mockClear()
    const first = pendingImage<string>()
    const last = pendingImage<string>()
    bot.load.mockReturnValueOnce(first.promise).mockReturnValueOnce(last.promise)

    for (const color of ['red', 'blue', 'purple', '#123456']) {
      await bot.render({ ...base, color })
    }

    expect(bot.load).toHaveBeenCalledTimes(1)
    first.resolve('/preview.webp')
    await setImmediate()
    expect(bot.body()?.getAttribute('href')).toBe('/preview.webp')
    expect(bot.load).toHaveBeenCalledTimes(2)
    expect(bot.load).toHaveBeenLastCalledWith('/avatars/shape-ghost.webp', '#123456', 'body')
    last.resolve('/last.webp')
    await setImmediate()
    expect(bot.body()?.getAttribute('href')).toBe('/last.webp')
    expect(bot.clock.running).toBe(false)
  })

  it('continues to the latest color when a drag preview fails', async () => {
    const bot = mountPlush()
    const base = { shape: 'ghost', frozenAt: 1 } as const
    await bot.render(base)
    const pending = pendingImage()
    bot.load.mockImplementationOnce(async () => {
      await pending.promise
      throw new Error('encoding failed')
    })
    await bot.render({ ...base, color: 'red' })
    await bot.render({ ...base, color: 'blue' })
    pending.resolve()
    await setImmediate()
    expect(bot.body()?.getAttribute('href')).toContain('#3b93f0')
  })

  it('drops pending drag previews when the texture source changes', async () => {
    const bot = mountPlush()
    const base = { shape: 'ghost', frozenAt: 1 } as const
    await bot.render(base)
    const delayed = pendingImage<string>()
    bot.load.mockReturnValueOnce(delayed.promise)
    await bot.render({ ...base, color: 'blue' })
    await bot.render({ ...base, color: 'red' })
    await bot.render({ ...base, shape: 'circle' })
    delayed.resolve('/stale.webp')
    await setImmediate()
    expect(bot.body()?.getAttribute('href')).toContain('shape-circle')
    expect(bot.load).toHaveBeenCalledTimes(3)
  })

  it('retries a failed tint when the user returns to the same custom shape', async () => {
    const bot = mountPlush()
    const preset = { character: 'nexo', frozenAt: 0 } as const
    const custom = { shape: 'ghost', color: 'red', frozenAt: 0 } as const
    await bot.render(preset)
    bot.load.mockRejectedValueOnce(new Error('image unavailable'))
    await bot.render(custom)
    await bot.render({ ...custom, size: 64 })
    expect(bot.load).toHaveBeenCalledOnce()
    expect(bot.body()?.getAttribute('href')).toContain('nexo-body')

    await bot.render(preset)
    await bot.render(custom)
    expect(bot.load).toHaveBeenCalledTimes(2)
    expect(bot.body()?.getAttribute('href')).toContain('shape-ghost')
  })

  it('retries eye textures after they were hidden during a failed replacement', async () => {
    let fail = true
    const bot = mountPlush(async (url) => {
      if (fail && url.endsWith('vita-eye0-y.webp')) {
        throw new Error('missing eye')
      }
    })
    const preset = { character: 'nexo', frozenAt: 0 } as const
    const replacement = { character: 'vita', frozenAt: 0 } as const
    await bot.render(preset)
    await bot.render(replacement)
    expect(bot.body()?.getAttribute('href')).toContain('nexo-body')

    await bot.render({ ...preset, eyeScale: 0 })
    fail = false
    await bot.render(replacement)
    expect(bot.body()?.getAttribute('href')).toContain('vita-body')
  })

  it('retries failed shared eyes when selecting another custom shape', async () => {
    let offline = true
    const bot = mountPlush(async (url) => {
      if (offline && url.endsWith('fred-eye0-y.webp')) {
        throw new Error('missing eye')
      }
    })
    const circle = { shape: 'circle', frozenAt: 0 } as const
    await bot.render({ character: 'nexo', frozenAt: 0 })
    await bot.render(circle)
    expect(bot.body()?.getAttribute('href')).toContain('nexo-body')

    offline = false
    await bot.render({ ...circle, size: 64 })
    expect(bot.body()?.getAttribute('href')).toContain('nexo-body')
    await bot.render({ shape: 'ghost', frozenAt: 0 })
    expect(bot.body()?.getAttribute('href')).toContain('shape-ghost')
    await bot.render(circle)
    expect(bot.body()?.getAttribute('href')).toContain('shape-circle')
    expect(bot.images.filter((url) => url.endsWith('fred-eye0-y.webp'))).toHaveLength(2)
  })

  it('shares pending eye requests across custom shapes', async () => {
    const pending = pendingImage()
    const bot = mountPlush(async (url) => {
      if (url.endsWith('fred-eye0-y.webp')) {
        await pending.promise
      }
    })
    await bot.render({ character: 'nexo', frozenAt: 0 })
    await bot.render({ shape: 'circle', frozenAt: 0 })
    await bot.render({ shape: 'ghost', frozenAt: 0 })
    expect(bot.body()?.getAttribute('href')).toContain('nexo-body')

    pending.resolve()
    await setImmediate()
    expect(bot.body()?.getAttribute('href')).toContain('shape-ghost')
    expect(bot.images.filter((url) => url.endsWith('fred-eye0-y.webp'))).toHaveLength(1)
  })

  it('retries the original body on re-entry even when its replacement also failed', async () => {
    const bot = mountPlush(async (url) => {
      if (url.endsWith('vita-body.webp')) {
        throw new Error('missing body')
      }
    })
    const original = { character: 'nexo' } as const
    await bot.render(original)
    bot.images.length = 0
    bot.body()!.dispatchEvent(new Event('error'))
    await bot.render({ ...original, size: 64 })
    expect(bot.body()).toBeNull()
    expect(bot.images).not.toContain('/avatars/nexo-body.webp')

    await bot.render({ character: 'vita' })
    expect(bot.images).toContain('/avatars/vita-body.webp')
    expect(bot.body()).toBeNull()

    await bot.render(original)
    expect(bot.images.filter((url) => url.endsWith('nexo-body.webp'))).toHaveLength(1)
    expect(bot.body()?.getAttribute('href')).toBe('/avatars/nexo-body.webp')
  })

  it('retries a failed body after switching to a pending tint', async () => {
    let fail = true
    const bot = mountPlush(async (url) => {
      if (fail && url.endsWith('vita-body.webp')) {
        throw new Error('missing body')
      }
    })
    const replacement = { character: 'vita', frozenAt: 0 } as const
    await bot.render({ character: 'nexo', frozenAt: 0 })
    await bot.render(replacement)
    expect(bot.body()?.getAttribute('href')).toContain('nexo-body')

    const pending = pendingImage<string>()
    bot.load.mockReturnValueOnce(pending.promise)
    await bot.render({ shape: 'ghost', frozenAt: 0 })
    fail = false
    await bot.render(replacement)
    pending.resolve('/outdated.webp')
    await setImmediate()
    expect(bot.body()?.getAttribute('href')).toContain('vita-body')
  })

  it.each(['thinking', 'notify'] as const)('retries a failed %s decoration on re-entry', async (state) => {
    const bot = mountPlush()
    const preset = { character: 'vita', frozenAt: 1 } as const
    bot.load.mockRejectedValueOnce(new Error('missing decoration'))
    await bot.render({ ...preset, state })
    expect(bot.host.querySelector('image[href*="ball.webp"]')).toBeNull()

    await bot.render(preset)
    await bot.render({ ...preset, state })
    expect(bot.load).toHaveBeenCalledTimes(2)
    expect(bot.host.querySelector('image[href*="ball.webp"]')).toBeTruthy()
  })

  it('falls back to the flat silhouette on initial tint failure', async () => {
    const bot = mountPlush()
    bot.load.mockRejectedValueOnce(new Error('no canvas'))
    await bot.render({
      color: 'purple',
      frozenAt: 0,
    })
    expect(bot.host.querySelector('mask path')).toBeTruthy()
    expect(bot.host.querySelector('rect')?.getAttribute('fill')).toBe('#8b5cf6')
  })

  it('updates a flat fallback when another custom tint fails', async () => {
    const bot = mountPlush()
    bot.load.mockRejectedValue(new Error('no canvas'))
    await bot.render({ shape: 'circle', color: 'purple', frozenAt: 0 })
    const circle = bot.host.querySelector('mask path')!.getAttribute('d')

    await bot.render({ shape: 'ghost', color: 'red', frozenAt: 0 })
    expect(bot.host.querySelector('rect')?.getAttribute('fill')).toBe('#e8483f')
    expect(bot.host.querySelector('mask path')!.getAttribute('d')).not.toBe(circle)
  })

  it('keeps a flat fallback visible while the next tint is pending', async () => {
    const bot = mountPlush()
    bot.load.mockRejectedValueOnce(new Error('missing texture'))
    await bot.render({ shape: 'circle', frozenAt: 0 })
    const pending = pendingImage<string>()
    bot.load.mockReturnValueOnce(pending.promise)
    await bot.render({ shape: 'ghost', color: 'red', frozenAt: 0 })
    expect(bot.host.querySelector('rect')?.getAttribute('fill')).toBe('#e8483f')

    pending.resolve('/ghost.webp')
    await setImmediate()
    expect(bot.body()?.getAttribute('href')).toBe('/ghost.webp')
  })

  it.each(['image[href$="nexo-body.webp"]', 'svg svg image'])(
    'falls back on %s failure and recovers',
    async (selector) => {
      const bot = mountPlush()
      await bot.render({ character: 'vita' })
      await bot.render({ character: 'nexo', transition: 'dissolve' })
      bot.body()!.dispatchEvent(new Event('error'))
      expect(bot.body()?.getAttribute('href')).toContain('vita-body')
      const failed = bot.host.querySelector(selector)!
      failed.dispatchEvent(new Event('error'))
      expect(bot.host.querySelector('mask path')).toBeTruthy()
      expect(bot.host.querySelector('rect')?.getAttribute('fill')).toBe('#e45206')

      await bot.render({ character: 'cloe' })
      bot.clock.tick(80)
      failed.dispatchEvent(new Event('error'))
      expect(bot.body()?.getAttribute('href')).toBe('/avatars/cloe-body.webp')
      expect(bot.clock.running).toBe(false)
    },
  )

  it('keeps the thinking animation when all textures fail', async () => {
    const bot = mountPlush()
    bot.load.mockRejectedValue(new Error('missing textures'))
    await bot.render({ character: 'vita', state: 'thinking', frozenAt: 1 })
    bot.body()!.dispatchEvent(new Event('error'))
    expect(bot.host.querySelectorAll('circle')).toHaveLength(2)
  })

  it.each([
    ['thinking', 3, '#22c377'],
    ['notify', 1, '#2496e8'],
  ] as const)('keeps %s visible without the ball texture', async (state, count, fill) => {
    const bot = mountPlush()
    bot.load.mockRejectedValueOnce(new Error('missing ball'))
    await bot.render({ character: 'vita', state, frozenAt: 1 })
    expect(bot.host.querySelectorAll(`circle[fill="${fill}"]`)).toHaveLength(count)
  })

  it('shares eye textures and skips hidden decorations and case-only color changes', async () => {
    const bot = mountPlush()
    await bot.render({ color: '#AABBCC' })
    expect(bot.body()).toBeTruthy()
    bot.clock.tick(80)
    expect(bot.images).toEqual([
      '/avatars/fred-eye0-x.webp',
      '/avatars/fred-eye0-y.webp',
      bot.body()?.getAttribute('href'),
    ])
    expect(bot.load).toHaveBeenCalledTimes(1)
    await bot.render({ color: '#aabbcc' })
    expect(bot.load).toHaveBeenCalledTimes(1)
    expect(bot.clock.running).toBe(false)

    await bot.render({
      color: '#aabbcc',
      state: 'thinking',
    })
    const dots = () => bot.host.querySelectorAll('image[href*="ball.webp"]').length
    expect(bot.load).toHaveBeenCalledTimes(2)
    bot.clock.tick(80)
    expect(dots()).toBe(3)
    await bot.render({ color: '#aabbcc' })
    bot.clock.tick(2)
    expect(dots()).toBe(3)
    bot.clock.tick(80)
    expect(dots()).toBe(0)
  })
})

describe('plush freeze recovery', () => {
  it('plays the failed shake on mount and keeps frozen previews still', async () => {
    const bot = mountPlush()
    const props = { character: 'nexo', state: 'failed' } as const
    await bot.render(props)
    bot.clock.tick(26)
    const shaking = bot.eyeTransform()
    expect(bot.clock.running).toBe(true)
    await bot.render({ ...props, frozenAt: 0.5 })
    expect(bot.eyeTransform()).not.toBe(shaking)
    expect(bot.clock.running).toBe(false)
  })

  it('keeps the settled gaze when leaving a preview', async () => {
    const bot = mountPlush()
    await bot.render({ character: 'vita' })
    bot.clock.tick(80)
    await bot.render({ character: 'vita', state: 'thinking' })
    bot.clock.tick(80)
    const settled = bot.eyeTransform()
    expect(settled).toBeTruthy()
    await bot.render({ character: 'vita', state: 'thinking', frozenAt: 1 })
    await bot.render({ character: 'vita', state: 'thinking' })
    bot.clock.tick(1)
    expect(bot.eyeTransform()).toBe(settled)
  })

  it('resumes with the face selected while frozen', async () => {
    const bot = mountPlush()
    await bot.render({ character: 'vita', frozenAt: 0 })
    await bot.render({ character: 'vita', state: 'asleep', frozenAt: 0 })
    const sleep = bot.host.innerHTML
    await bot.render({ character: 'vita', state: 'asleep' })
    bot.clock.tick(1)
    expect(bot.host.innerHTML).toBe(sleep)
  })
})

describe('plush texture changes', () => {
  it.each(['at the start of', 'during'])(
    'keeps hidden eye pads out of the DOM when revealing the eyes %s sleep',
    async (when) => {
      const bot = mountPlush()
      const hidden = {
        character: 'vita',
        eyeScale: 0,
      } as const
      await bot.render(hidden)
      bot.clock.tick(80)
      expect(bot.host.querySelector('image[href*="vita-eye"]')).toBeNull()

      if (when === 'during') {
        await bot.render({ ...hidden, state: 'asleep' })
        bot.clock.tick(5)
      }

      await bot.render({
        character: 'vita',
        eyeScale: 1,
        state: 'asleep',
      })
      expect(bot.host.querySelector('image[href*="vita-eye"]')).toBeNull()
      expect(bot.host.querySelectorAll('g[transform*="matrix"] > path')).toHaveLength(2)
      bot.clock.tick(80)
      expect(bot.images.some((url) => url.includes('vita-eye'))).toBe(false)
      expect(bot.body()?.getAttribute('href')).toContain('vita-body')

      await bot.render({ character: 'vita' })
      bot.clock.tick(80)
      expect(bot.host.querySelector('image[href*="vita-eye"]')).toBeTruthy()
    },
  )

  it('skips open-eye textures when switching directly to a sleeping character', async () => {
    const bot = mountPlush()
    await bot.render({ character: 'nexo' })
    bot.clock.tick(80)

    const vita = {
      character: 'vita',
      assetBase: '/two/',
      transition: 'cut',
    } as const
    await bot.render({ ...vita, state: 'asleep' })
    expect(bot.body()?.getAttribute('href')).toBe('/two/vita-body.webp')
    expect(bot.host.querySelector('image[href*="vita-eye"]')).toBeNull()
    expect(bot.images.some((url) => url.includes('vita-eye'))).toBe(false)
    bot.clock.tick(80)
    expect(bot.host.querySelectorAll('g[transform*="matrix"] > path')).toHaveLength(2)
    expect(bot.clock.running).toBe(false)

    await bot.render(vita)
    bot.clock.tick(80)
    expect(bot.host.querySelector('image[href^="/two/vita-eye"]')).toBeTruthy()
  })

  it('fades the current eyes when the same character falls asleep', async () => {
    const bot = mountPlush()
    await bot.render({ character: 'nexo' })
    bot.clock.tick(80)

    await bot.render({ character: 'nexo', state: 'asleep' })
    bot.clock.tick(5)
    expect(bot.host.querySelector('image[href*="nexo-eye"]')).toBeTruthy()
    expect(bot.host.querySelectorAll('g[transform*="matrix"] > path')).toHaveLength(2)
    bot.clock.tick(80)
    expect(bot.host.querySelector('image[href*="nexo-eye"]')).toBeNull()
  })

  it('avoids requesting eyes from the old character under the new asset base on a cut', async () => {
    const bot = mountPlush()
    await bot.render({
      assetBase: '/one/',
      character: 'nexo',
    })
    bot.clock.tick(60)
    await bot.render({
      assetBase: '/two/',
      character: 'vita',
      state: 'failed',
      transition: 'cut',
    })

    expect(bot.body()?.getAttribute('href')).toBe('/two/vita-body.webp')
    expect(bot.host.querySelector('image[href^="/two/vita-eye"]')).toBeTruthy()
    expect(bot.host.querySelector('image[href^="/two/nexo-eye"]')).toBeNull()
  })

  it.each([
    { pendingFile: 'vita-body.webp', eyeScale: 0 },
    { pendingFile: 'vita-eye0-y.webp', eyeScale: 1 },
  ])(
    'keeps the fallback after a tint failure while $pendingFile loads',
    async ({ pendingFile, eyeScale }) => {
      const pending = pendingImage()
      const bot = mountPlush(async (url) => {
        if (url.endsWith(pendingFile)) {
          await pending.promise
        }
      })
      bot.load.mockRejectedValueOnce(new Error('missing tint'))
      await bot.render({
        shape: 'ghost',
        frozenAt: 0,
        eyeScale,
      })
      expect(bot.host.querySelector('mask path')).toBeTruthy()

      await bot.render({
        character: 'vita',
        frozenAt: 0,
        eyeScale,
      })
      expect(bot.host.querySelector('mask path')).toBeTruthy()

      pending.resolve()
      await setImmediate()
      expect(bot.body()?.getAttribute('href')).toBe('/avatars/vita-body.webp')
      expect(bot.host.querySelector('mask path')).toBeNull()
    },
  )
})
