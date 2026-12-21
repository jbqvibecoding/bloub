// @vitest-environment happy-dom
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { PlushBot } from './PlushBot'
import type { PlushBotProps } from './PlushBot'
import { ASSET_URLS } from '#textures'
import { PLUSH_CHARACTER_BY_ID, PLUSH_STATES } from '../../../plush/src/catalogue.js'
import * as tint from '../../../plush/src/tintImage.js'
import { manualClock } from '../../../../tests/helpers/clock.js'
import { stubImages } from '../../../../tests/helpers/images.js'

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

function mountPlush(
  loadTexture: (url: string, crossOrigin: string | null) => Promise<void> = async () => {},
) {
  const host = document.createElement('div')
  const root = createRoot(host)
  const clock = manualClock()
  const images = stubImages(loadTexture)

  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const load = vi.spyOn(tint, 'tinted').mockImplementation(async (url, hex) => url + hex)

  onTestFinished(async () => {
    try {
      await act(async () => root.unmount())
    } finally {
      load.mockRestore()
      vi.unstubAllGlobals()
    }
  })

  async function render(props: PlushBotProps) {
    await act(async () => root.render(<PlushBot paused assetBase="/avatars/" {...props} />))
  }

  async function advance(frames = 80) {
    for (let i = 0; i < frames && clock.running; i++) {
      await act(async () => clock.tick())
    }
  }

  async function failImage(image: Element) {
    await act(async () => {
      image.dispatchEvent(new Event('error'))
    })
  }

  return {
    render,
    advance,
    failImage,
    images,
    host,
    load,
    body: () => host.querySelector('image[width="316"]'),
    eyeWidth: () => Number(host.querySelector('svg svg')!.getAttribute('width')),
    eyeTransform: () => host.querySelector('g[transform*="matrix"]')?.getAttribute('transform'),
    running: () => clock.running,
  }
}

describe('plush body', () => {
  it('renders the bundled character assets without a public asset base', async () => {
    const bot = mountPlush()
    await bot.render({ character: 'nexo', assetBase: undefined, frozenAt: 0 })

    expect(bot.body()?.getAttribute('href')).toBe(ASSET_URLS['nexo-body.webp'])
    expect(eyesHidden(bot.host)).toBe(false)
  })

  it('keeps the body still while the eyes animate', async () => {
    const { render, host } = mountPlush()
    const preset = { character: 'nexo', size: 96 } as const
    await render({ ...preset, frozenAt: 0 })
    const reference = bodyGeometry(host)
    const eyeFrames = new Set<string>()

    for (const state of PLUSH_STATES) {
      const expressions =
        state === 'idle' || state === 'thinking'
          ? ([undefined, 'happy', 'unimpressed'] as const)
          : [undefined]

      for (const expression of expressions) {
        for (const frozenAt of [0.05, 0.2, 0.7, 1.9, 3.3]) {
          await render({ ...preset, state, expression, frozenAt })
          expect(bodyGeometry(host), `${state} ${expression} ${frozenAt}`).toEqual(reference)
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

  it('reveals the eyes only when the tinted body is ready', async () => {
    const bot = mountPlush()
    const tint = pendingImage<string>()
    bot.load.mockReturnValueOnce(tint.promise)

    await bot.render({ shape: 'circle', color: '#3b93f0', frozenAt: 0 })
    expect(bot.body()).toBeNull()
    expect(eyesHidden(bot.host)).toBe(true)

    await act(async () => tint.resolve('/tinted.webp'))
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

    async function preview(size: number, eyeScale?: number) {
      await bot.render({ shape: 'ghost', expression: 'attentive', size, eyeScale, frozenAt: 0 })
      expect(bot.running()).toBe(false)
      return bot.eyeWidth()
    }

    const large = await preview(96)
    const tiny = await preview(20)
    expect(tiny).toBeGreaterThan(large)
    expect(await preview(16)).toBe(tiny)
    expect(await preview(20, 1)).toBe(large)
    expect(await preview(20, 1.2)).toBe(large)
    expect(bot.host.querySelector('g[transform*="scale(1.2)"]')).toBeTruthy()
    expect(await preview(20)).toBe(tiny)
    expect(bot.load).toHaveBeenCalledOnce()
    expect(bot.images).toHaveLength(2)
  })

  it('finishes a flip with responsive eyes on the new body', async () => {
    const bot = mountPlush()
    const props = { shape: 'triangle', expression: 'curious' } as const

    await bot.render({ character: 'vita', size: 96 })
    await bot.advance()
    await bot.render({ ...props, size: 96 })
    await bot.advance(5)
    await bot.render({ ...props, size: 20 })
    expect(bot.body()?.getAttribute('href')).toContain('vita-body')
    await bot.advance()
    expect(bot.running()).toBe(false)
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
    const load = vi.fn(async (url: string) => {
      if (url.endsWith(`${texture}.webp`)) {
        await pending.promise
      }
    })
    const bot = mountPlush(load)
    await bot.render({ character: 'nexo' })
    await bot.advance()
    await bot.render({ character: 'vita', transition })
    await bot.advance()
    expect(bot.body()?.getAttribute('href')).toContain('nexo-body')
    expect(bot.host.querySelector('svg svg image')?.getAttribute('href')).toContain('nexo-eye')

    await act(async () => pending.resolve())
    await bot.advance()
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
    await bot.advance()
    expect(bot.body()?.getAttribute('href')).toContain('nexo-body')
    await bot.render({ character: 'vita', transition: 'flip' })
    await bot.advance()
    expect(bot.body()?.getAttribute('href')).toContain('vita-body')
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
      await bot.advance(8)
    }

    await bot.render({ character: 'vita', eyeScale: 0 })
    await bot.advance(6)
    expect(bot.images.some((file) => file.includes('vita-eye'))).toBe(false)
    await bot.render({ character: 'vita' })
    await bot.advance()
    expect(bot.body()?.getAttribute('href')).toContain(phase === 'queued' ? 'malu-body' : 'nexo-body')
    await act(async () => pending.resolve())
    await bot.advance()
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
    await act(async () => pending.resolve())
    expect(bot.body()?.getAttribute('href')).toContain('fred-body')
  })

  it('finishes a paused transition with the original effect and accepts another request', async () => {
    const bot = mountPlush()
    await bot.render({ color: 'red' })
    expect(bot.body()).toBeTruthy()
    await bot.advance()
    expect(bot.running()).toBe(false)

    await bot.render({
      color: 'purple',
      transition: 'dissolve',
    })
    expect(bot.host.querySelector('feTurbulence')).toBeTruthy()
    await bot.advance(8)
    await bot.render({
      color: 'purple',
      transition: 'flip',
    })
    await bot.advance()
    expect(bot.running()).toBe(false)
    expect(bot.body()?.parentElement?.getAttribute('transform')).toBeNull()
    expect(bot.body()?.getAttribute('href')).toContain('#8b5cf6')

    await bot.render({ color: 'blue' })
    expect(bot.running()).toBe(true)
    await bot.advance()
    expect(bot.body()?.getAttribute('href')).toContain('#3b93f0')
    expect(bot.images.filter((url) => url.includes('fred-eye'))).toHaveLength(2)
  })

  it('cuts to the new face immediately without restarting the avatar clock', async () => {
    const bot = mountPlush()
    const eyes = () =>
      [...bot.host.querySelectorAll('g[transform*="matrix"]')].map((g) => g.getAttribute('transform'))

    await bot.render({ character: 'vita' })
    await bot.advance(11)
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
    await bot.advance()
    await bot.render({ character: 'cloe', transition: 'cut' })
    expect(bot.running()).toBe(false)

    await bot.render({ character: 'nexo', transition: 'flip' })
    expect(bot.running()).toBe(true)
    expect(bot.body()?.getAttribute('href')).toContain('cloe-body')
    await bot.advance()
    expect(bot.body()?.getAttribute('href')).toContain('nexo-body')
    expect(bot.running()).toBe(false)
  })

  it('hides the eyes at zero scale without fetching the pads', async () => {
    const bot = mountPlush()
    await bot.render({ character: 'nexo', eyeScale: 0, frozenAt: 1 })
    expect(bot.images).toEqual([])
    expect(bot.host.querySelectorAll('image')).toHaveLength(1)
    expect(bot.body()).toBeTruthy()
    await bot.render({ character: 'nexo', eyeScale: 1, frozenAt: 1 })
    expect(eyesHidden(bot.host)).toBe(false)
  })

  it('retains the previous body and eyes if a replacement fails, then accepts a new tint', async () => {
    const bot = mountPlush()
    await bot.render({ character: 'nexo' })
    await bot.advance()
    bot.load.mockRejectedValueOnce(new Error('image unavailable'))
    await bot.render({
      shape: 'triangle',
      assetBase: '/missing/',
    })
    expect(bot.load).toHaveBeenCalledWith('/missing/shape-triangle.webp', '#0a0a0c', 'body')
    await bot.advance()
    expect(bot.body()?.getAttribute('href')).toBe('/avatars/nexo-body.webp')
    expect(eyesHidden(bot.host)).toBe(false)
    expect(bot.host.querySelector('svg svg image')?.getAttribute('href')).toMatch(/^\/avatars\/nexo-eye/)

    await bot.render({
      shape: 'ghost',
      transition: 'cut',
    })
    expect(bot.body()?.getAttribute('href')).toContain('shape-ghost')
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

  it.each(['image[href$="nexo-body.webp"]', 'svg svg image'])(
    'falls back on %s failure and recovers',
    async (selector) => {
      const bot = mountPlush()
      await bot.render({ character: 'vita' })
      await bot.render({ character: 'nexo', transition: 'dissolve' })
      await bot.failImage(bot.body()!)
      expect(bot.body()?.getAttribute('href')).toContain('vita-body')
      const failed = bot.host.querySelector(selector)!
      await bot.failImage(failed)
      expect(bot.host.querySelector('mask path')).toBeTruthy()
      expect(bot.host.querySelector('rect')?.getAttribute('fill')).toBe('#e45206')

      await bot.render({ character: 'cloe' })
      await bot.advance()
      await bot.failImage(failed)
      expect(bot.body()?.getAttribute('href')).toBe('/avatars/cloe-body.webp')
      expect(bot.running()).toBe(false)
    },
  )

  it('keeps the thinking animation when all textures fail', async () => {
    const bot = mountPlush()
    bot.load.mockRejectedValue(new Error('missing textures'))
    await bot.render({ character: 'vita', state: 'thinking', frozenAt: 1 })
    await bot.failImage(bot.body()!)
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
    await bot.advance()
    expect(bot.images).toEqual(['/avatars/fred-eye0-x.webp', '/avatars/fred-eye0-y.webp'])
    expect(bot.load).toHaveBeenCalledTimes(1)
    await bot.render({ color: '#aabbcc' })
    expect(bot.load).toHaveBeenCalledTimes(1)
    expect(bot.running()).toBe(false)

    await bot.render({
      color: '#aabbcc',
      state: 'thinking',
    })
    const dots = () => bot.host.querySelectorAll('image[href*="ball.webp"]').length
    expect(bot.load).toHaveBeenCalledTimes(2)
    await bot.advance()
    expect(dots()).toBe(3)
    await bot.render({ color: '#aabbcc' })
    await bot.advance(2)
    expect(dots()).toBe(3)
    await bot.advance()
    expect(dots()).toBe(0)
  })
})

describe('plush freeze recovery', () => {
  it('plays the failed shake on mount and keeps frozen previews still', async () => {
    const bot = mountPlush()
    const props = { character: 'nexo', state: 'failed' } as const
    await bot.render(props)
    await bot.advance(26)
    const shaking = bot.eyeTransform()
    expect(bot.running()).toBe(true)
    await bot.render({ ...props, frozenAt: 0.5 })
    expect(bot.eyeTransform()).not.toBe(shaking)
    expect(bot.running()).toBe(false)
  })

  it('keeps the settled gaze when leaving a preview', async () => {
    const bot = mountPlush()
    await bot.render({ character: 'vita' })
    await bot.advance()
    await bot.render({ character: 'vita', state: 'thinking' })
    await bot.advance()
    const settled = bot.eyeTransform()
    expect(settled).toBeTruthy()
    await bot.render({ character: 'vita', state: 'thinking', frozenAt: 1 })
    await bot.render({ character: 'vita', state: 'thinking' })
    await bot.advance(1)
    expect(bot.eyeTransform()).toBe(settled)
  })

  it('resumes with the face selected while frozen', async () => {
    const bot = mountPlush()
    await bot.render({ character: 'vita', frozenAt: 0 })
    await bot.render({ character: 'vita', state: 'asleep', frozenAt: 0 })
    const sleep = bot.host.innerHTML
    await bot.render({ character: 'vita', state: 'asleep' })
    await bot.advance(1)
    expect(bot.host.innerHTML).toBe(sleep)
  })
})
