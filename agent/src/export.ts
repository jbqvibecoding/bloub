import { continueWork } from './doodle/work.js'
import { resolveFigureSlowly } from './figure.js'
import { Puppet } from './puppet.js'
import { joinShared, shared } from './shared.js'
import type { AgentAvatarOptions } from './avatar.js'
import type { Sight } from './doodle/ink.js'
import type { Work } from './doodle/work.js'
import type { Costume } from './puppet.js'

interface PictureOptions {
  /** The drawing, as the text that the drawing pad gives. */
  doodle: string
  /** What the bot is made of. Defaults to `fur`. */
  material?: AgentAvatarOptions['material']
  /** How the bot is drawn. Defaults to `original`. */
  artStyle?: AgentAvatarOptions['artStyle']
  /** Color of the bot. */
  color?: AgentAvatarOptions['color']
  /** Width and height in pixels. Defaults to 1080. */
  size?: number | undefined
  /**
   * CSS color of the paper. A picture on `transparent` paper holds nothing but the bot, without its
   * shadow. Defaults to a warm white.
   */
  background?: string | undefined
}

/** Color of the paper. */
const PAPER = '#fbf8f1'

/** Width and height of a picture and its limits, in pixels. */
const SIZE = 1080
const SIZES = [16, 4096] as const

/** Samples per pixel along each side of a picture. Fur needs several to stay smooth. */
const SAMPLES = 2

/** Room around the bot as a share of the picture, with paper and without. */
const MARGINS = [0.09, 0.03] as const

/** Milliseconds of work until the browser gets a break. */
const SLICE = 12

/** Milliseconds between two looks at something that the browser prepares. */
const LOOK = 20

/** Stop when nobody wants the result any more. */
function check(signal: AbortSignal | undefined) {
  if (signal?.aborted) {
    throw signal.reason ?? new DOMException('Nobody needs the result any more.', 'AbortError')
  }
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, milliseconds)
  })
}

/** Let the browser do something else. In a hidden tab, a timer would take a whole second. */
function breathe(): Promise<void> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel()

    port1.onmessage = () => {
      port1.close()
      resolve()
    }

    port2.postMessage(null)
  })
}

/** Where the paper has to lie for a part of it to be in the middle of a square with some room around it. */
function frameRoom([left, bottom, right, top]: Puppet['room'] & {}, size: number, margin: number): Sight {
  const scale = (size * (1 - 2 * margin)) / Math.max(right - left, top - bottom)

  return {
    x: size / 2 - ((left + right) / 2) * scale,
    y: size / 2 + ((bottom + top) / 2) * scale,
    scale,
  }
}

/** A square sheet of paper on which a bot has its picture taken. */
class Studio {
  readonly canvas = document.createElement('canvas')
  readonly context: CanvasRenderingContext2D
  readonly puppet = new Puppet()
  readonly size: number
  readonly #options: PictureOptions
  readonly #signal: AbortSignal | undefined
  readonly #leave = joinShared()

  constructor(options: PictureOptions, signal?: AbortSignal) {
    const { size = SIZE, color } = options
    const [least, most] = SIZES
    this.#options = options
    this.#signal = signal
    this.size = Math.round(Math.max(least, Math.min(most, size || SIZE)))
    this.canvas.width = this.size
    this.canvas.height = this.size
    this.context = this.canvas.getContext('2d')!
    this.puppet.color = color
  }

  /** Turn a drawing into a body that the browser can draw right away. */
  async sculpt(text: string): Promise<Costume> {
    const { material, artStyle } = this.#options
    const figure = await this.#complete(resolveFigureSlowly(undefined, material, artStyle, text))

    if (!figure.clay) {
      throw new TypeError('This text holds no drawing.')
    }

    while (shared.pool.get()?.prepare(figure) === false) {
      await wait(LOOK)
      check(this.#signal)
    }

    return {
      figure,
      at: [0, 0],
    }
  }

  /** Take a new sheet of paper. */
  clear() {
    const { context, size } = this
    const { background = PAPER } = this.#options
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.globalAlpha = 1
    context.clearRect(0, 0, size, size)

    // A browser ignores a color that it cannot read.
    context.fillStyle = PAPER
    context.fillStyle = background
    context.fillRect(0, 0, size, size)
  }

  /** Give everything back. */
  close() {
    shared.pool.get()?.shrink()
    this.#leave()
  }

  async #complete<Result>(work: Work<Result>): Promise<Result> {
    for (;;) {
      const done = continueWork(work, SLICE)

      if (done) {
        return done.result
      }

      shared.control.skip()
      await breathe()
      check(this.#signal)
    }
  }
}

/** Write a canvas as a PNG file. */
function toPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob)
      } else {
        reject(new Error('The browser could not write the picture.'))
      }
    }, 'image/png')
  })
}

/**
 * Take a picture of the bot that a drawing becomes. The result is a square PNG file.
 *
 * @example
 * const blob = await renderPicture({
 *   doodle: settings.doodle,
 *   artStyle: 'patchwork',
 *   background: 'transparent',
 * })
 */
async function renderPicture(options: PictureOptions): Promise<Blob> {
  const studio = new Studio(options)
  const { canvas, context, puppet, size } = studio
  const isBare = options.background === 'transparent'

  try {
    const costume = await studio.sculpt(options.doodle)
    puppet.reduced = true
    puppet.shadow = !isBare
    puppet.wear(costume, 1)
    studio.clear()
    puppet.draw(context, frameRoom(puppet.room!, size, MARGINS[isBare ? 1 : 0]), SAMPLES)

    return await toPng(canvas)
  } finally {
    studio.close()
  }
}

export { Studio, breathe, check, frameRoom, renderPicture, wait }
export type { PictureOptions }
