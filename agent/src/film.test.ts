// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { raise } from './doodle/raise.js'
import { encodeDoodle } from './doodle/recipe.js'
import { canRenderFilm } from './film.js'
import { renderFilm, renderPicture } from './index.js'
import { line, ring } from '../../tests/helpers/drawing.js'
import type { Ink } from './doodle/raise.js'

class FakeChunk {
  readonly byteLength = 5
  readonly type: EncodedVideoChunkType
  readonly timestamp: number
  readonly duration: number

  constructor(type: EncodedVideoChunkType, timestamp: number, duration: number) {
    this.type = type
    this.timestamp = timestamp
    this.duration = duration
  }

  copyTo(target: Uint8Array) {
    target.set([1, 2, 3, 4, 5])
  }
}

/** Remembers the frames that it gets and hands each one on as a few bytes. */
class FakeEncoder {
  static latest: FakeEncoder
  static supported = 'avc1.4d0028'
  state = 'unconfigured'
  encodeQueueSize = 0
  readonly frames: { timestamp: number; isKey: boolean }[] = []
  config: VideoEncoderConfig | undefined
  #output: VideoEncoderInit['output']

  static async isConfigSupported(config: VideoEncoderConfig) {
    return { supported: config.codec === FakeEncoder.supported, config }
  }

  constructor({ output }: VideoEncoderInit) {
    this.#output = output
    FakeEncoder.latest = this
  }

  configure(config: VideoEncoderConfig) {
    this.config = config
    this.state = 'configured'
  }

  encode({ timestamp, duration }: { timestamp: number; duration: number }, { keyFrame = false } = {}) {
    const description = new Uint8Array([1, 0x4d, 0, 0x28, 0xff, 0xe0, 0])
    this.frames.push({ timestamp, isKey: keyFrame })
    this.#output(new FakeChunk(keyFrame ? 'key' : 'delta', timestamp, duration) as never, {
      decoderConfig: {
        ...(this.config as VideoEncoderConfig),
        codedWidth: this.config!.width,
        codedHeight: this.config!.height,
        description,
      },
    })
  }

  async flush() {}

  close() {
    this.state = 'closed'
  }
}

/** Records a canvas as one piece. */
class FakeRecorder {
  static latest: FakeRecorder
  state = 'inactive'
  onstop = () => {}
  ondataavailable: (event: { data: Blob }) => void = () => {}
  readonly mimeType: string

  static isTypeSupported(type: string) {
    return type.startsWith('video/webm')
  }

  constructor(_: unknown, { mimeType }: { mimeType: string }) {
    this.mimeType = mimeType
    FakeRecorder.latest = this
  }

  start() {
    this.state = 'recording'
  }

  stop() {
    this.state = 'inactive'
    this.ondataavailable({ data: new Blob(['film']) })
    this.onstop()
  }
}

function ink(points: Ink['points'], crayon: Ink['crayon'] = 'main'): Ink {
  return { points, crayon, width: 1 }
}

/** A face with two eyes and a mouth. */
const doodle = encodeDoodle(
  raise([
    ink(ring(0, 0.5, 0.5)),
    ink(ring(-0.15, 0.6, 0.05), 'liquorice'),
    ink(ring(0.15, 0.6, 0.05), 'liquorice'),
    ink(line([-0.2, 0.35], [0, 0.28], [0.2, 0.35]), 'liquorice'),
  ]),
)
const colors = new Set<unknown>()

beforeEach(() => {
  vi.stubGlobal('Path2D', class {})
  colors.clear()
  const context = new Proxy(
    {},
    {
      get(_, name) {
        return String(name).endsWith('Gradient') ? () => ({ addColorStop() {} }) : () => {}
      },

      set(_, name, value) {
        if (name === 'fillStyle') {
          colors.add(value)
        }

        return true
      },
    },
  )
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((type: string) =>
    type === '2d' ? context : null) as never)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
    this: HTMLCanvasElement,
    done: BlobCallback,
  ) {
    done(new Blob([`${this.width} by ${this.height}`], { type: 'image/png' }))
  })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('renderPicture', () => {
  it('takes a square picture on paper or on nothing', async () => {
    const picture = await renderPicture({ doodle, size: 200.4, background: '#ff0000' })
    expect(picture.type).toBe('image/png')
    expect(await picture.text()).toBe('200 by 200')
    expect(colors.has('#ff0000')).toBe(true)

    colors.clear()
    expect(await (await renderPicture({ doodle, background: 'transparent' })).text()).toBe('1080 by 1080')
    expect(colors.has('transparent')).toBe(true)
    expect(await (await renderPicture({ doodle, size: 1e6 })).text()).toBe('4096 by 4096')
  })

  it('needs a drawing', async () => {
    await expect(renderPicture({ doodle: 'nothing' })).rejects.toThrow('This text holds no drawing.')
    await expect(renderFilm({ doodle: '' })).rejects.toThrow('This text holds no drawing.')
  })
})

describe('renderFilm', () => {
  function stubEncoder() {
    vi.stubGlobal('VideoEncoder', FakeEncoder)
    vi.stubGlobal('EncodedVideoChunk', FakeChunk)
    vi.stubGlobal(
      'VideoFrame',
      class {
        readonly timestamp: number
        readonly duration: number

        constructor(_: unknown, { timestamp, duration }: { timestamp: number; duration: number }) {
          this.timestamp = timestamp
          this.duration = duration
        }

        close() {}
      },
    )
  }

  it('writes an MP4 file frame by frame', async () => {
    stubEncoder()
    const shares: number[] = []
    const film = await renderFilm({ doodle, size: 65, onProgress: (share) => shares.push(share) })
    const { config, frames, state } = FakeEncoder.latest
    expect(film.type).toBe('video/mp4')
    expect(new TextDecoder().decode(await film.slice(4, 8).arrayBuffer())).toBe('ftyp')
    expect(config).toMatchObject({ codec: 'avc1.4d0028', width: 66, height: 66, framerate: 24 })
    expect(state).toBe('closed')

    // About five seconds. The empty paper and a frame every two seconds after it do not depend on others.
    expect(frames.length).toBeGreaterThan(4.5 * 24)
    expect(frames.length).toBeLessThan(7 * 24)
    expect(frames.flatMap(({ isKey }, i) => (isKey ? [i] : [])).slice(0, 4)).toEqual([0, 14, 62, 110])
    expect(frames[24]!.timestamp).toBe(1e6)
    expect(shares).toHaveLength(frames.length)
    expect(shares.at(-1)).toBe(1)
  })

  it('stops as soon as nobody wants the film any more', async () => {
    stubEncoder()
    const job = new AbortController()
    const film = renderFilm({
      doodle,
      size: 64,
      signal: job.signal,

      onProgress(share) {
        if (share > 0.2) {
          job.abort()
        }
      },
    })
    await expect(film).rejects.toMatchObject({ name: 'AbortError' })
    expect(FakeEncoder.latest.state).toBe('closed')
    expect(FakeEncoder.latest.frames.length).toBeLessThan(50)
  })

  it('records the film where the browser has no encoder', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] })
    vi.stubGlobal('VideoEncoder', undefined)
    vi.stubGlobal('MediaRecorder', FakeRecorder)
    const stop = vi.fn()
    Object.defineProperty(HTMLCanvasElement.prototype, 'captureStream', {
      configurable: true,
      value: () => ({ getTracks: () => [{ stop }] }),
    })

    try {
      const shares: number[] = []
      let film: Blob | undefined
      const work = renderFilm({ doodle, size: 64, onProgress: (share) => shares.push(share) }).then(
        (blob) => {
          film = blob
        },
      )

      for (let i = 0; i < 2000 && !film; i++) {
        await vi.advanceTimersByTimeAsync(10)
        await new Promise((resolve) => setImmediate(resolve))
      }

      await work
      expect(film!.type).toBe('video/webm')
      expect(FakeRecorder.latest.mimeType).toBe('video/webm;codecs=vp9')
      expect(FakeRecorder.latest.state).toBe('inactive')
      expect(shares.length).toBeGreaterThan(4.5 * 24)
      expect(shares.at(-1)).toBe(1)
      expect(stop).toHaveBeenCalledOnce()
    } finally {
      Reflect.deleteProperty(HTMLCanvasElement.prototype, 'captureStream')
    }
  })

  it('says so when the browser can do neither', async () => {
    vi.stubGlobal('VideoEncoder', undefined)
    vi.stubGlobal('MediaRecorder', FakeRecorder)
    expect(await canRenderFilm()).toBe(true)
    vi.stubGlobal('MediaRecorder', undefined)
    stubEncoder()
    expect(await canRenderFilm()).toBe(true)
    vi.stubGlobal('VideoEncoder', undefined)
    expect(await canRenderFilm()).toBe(false)
    await expect(renderFilm({ doodle, size: 64 })).rejects.toThrow('This browser cannot write films.')
  })
})
