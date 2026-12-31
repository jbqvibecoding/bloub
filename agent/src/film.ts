// How a film gets into its file comes from film.js of claymation by Narinthon Yangngam (MIT). See
// THIRD_PARTY_NOTICES.md.

import { PAINTS } from './doodle/crayons.js'
import { WASH, drawInk, pickWax } from './doodle/ink.js'
import { decodeDoodle, encodeDoodle } from './doodle/recipe.js'
import { boxOf, lengthOf } from './doodle/strokes.js'
import { Studio, breathe, check, frameRoom, wait } from './export.js'
import { shared } from './shared.js'
import { listPlaces } from './sheet.js'
import type { Crayon } from './doodle/crayons.js'
import type { Sight } from './doodle/ink.js'
import type { Ink } from './doodle/raise.js'
import type { Doodle } from './doodle/recipe.js'
import type { Box, Place } from './doodle/strokes.js'
import type { PictureOptions } from './export.js'
import type { Costume } from './puppet.js'

interface FilmOptions extends PictureOptions {
  /** Called for each frame with the finished share from 0 to 1 and the canvas that shows the frame. */
  onProgress?: ((share: number, canvas: HTMLCanvasElement) => void) | undefined
  /** Stops the work. The promise is rejected then. */
  signal?: AbortSignal | undefined
}

/** A crayon line that draws itself. */
interface Trace extends Ink {
  length: number
  /** Seconds from the beginning of the film. */
  start: number
  end: number
}

/** Width and height in pixels, unless an app asks for another size. */
const SIZE = 1080

/** Frames per second. */
const FPS = 24

/** Frames between two that do not depend on others. */
const KEY = 48

/** Bits per second with the encoder of the browser, and for its recorder, which has less time to think. */
const RATES = [7e6, 9e6] as const

/** Frames that may wait for the encoder. */
const QUEUE = 8

/** H.264 in its high, main and baseline profile. The level allows for 1080 by 1080 pixels and more. */
const CODECS = ['avc1.640028', 'avc1.4d0028', 'avc1.42e028'] as const

/** Files that a browser may be able to record. An MP4 file with another codec would play almost nowhere. */
const RECORDINGS = [
  'video/mp4;codecs=avc1.640028',
  'video/mp4;codecs=avc1',
  'video/webm;codecs=vp9',
  'video/webm',
  'video/mp4',
] as const

/** Room around the bot as a share of the picture. It jumps for joy. */
const MARGIN = 0.13

/** Width of the paper in CSS pixels, which decides how coarse the crayon looks. */
const PAPER_WIDTH = 390

/** Seconds for which the finished bot shows first. Many apps take the first frame as the cover. */
const COVER = 0.35

/** Seconds in which it leaves the paper, and in which lines give way to clay. */
const FADE = 0.2

/** The first frame with empty paper. If it built on the frames before, traces of the bot would stay on it. */
const BLANK = Math.ceil((COVER + FADE) * FPS)

/** Seconds for all lines together, at least and at most, and seconds for each unit of their length. */
const LINES = [1.8, 2.8, 0.3] as const

/** Share of a line that passes before the next one begins. */
const LIFT = 0.12

/** Seconds from the last line to the body. */
const REST = 0.4

/** Seconds from the body to the first piece on it, and from one to the next. */
const PIECES = [0.7, 0.34] as const

/** Most steps in which pieces arrive. */
const MOST_PIECES = 5

/** Seconds from the last change until the bot says hello, and from there to the end. */
const GREETING = 0.6
const ENDING = 2.4

function clamp(value: number) {
  return Math.max(0, Math.min(1, value))
}

/** Start slowly and arrive slowly, like a hand. */
function ease(share: number) {
  return share * share * (3 - 2 * share)
}

/** The drawing as it grows: the lines first, and then the pieces on it in a few steps. */
function listStages(doodle: Doodle): Doodle[] {
  const lines = doodle.steps.filter(({ kind }) => kind === 'stroke')
  const pieces = doodle.steps.filter(({ kind }) => kind !== 'stroke')
  const count = Math.min(pieces.length, MOST_PIECES)

  return [
    ...Array.from({ length: count }, (_, i) => ({
      seed: doodle.seed,
      steps: [...lines, ...pieces.slice(0, Math.round((i * pieces.length) / count))],
    })),
    doodle,
  ]
}

/** Decide when each line of a drawing begins and ends. */
function traceLines({ steps }: Doodle, start: number): Trace[] {
  const lines = steps.flatMap((step, i) => {
    if (step.kind !== 'stroke') {
      return []
    }

    const { crayon, width } = step
    const points = listPlaces(step, i === 0)
    const length = lengthOf(points)

    // Short lines would be over at once.
    return [{ points, crayon, width, length, weight: 0.35 + length }]
  })
  const [least, most, pace] = LINES
  const total = lines.reduce((sum, { weight }) => sum + weight, 0)
  const scale = Math.max(least, Math.min(most, total * pace)) / total
  let at = start

  return lines.map(({ weight, ...line }) => {
    const seconds = weight * scale
    const trace = {
      ...line,
      start: at,
      end: at + seconds * (1 - LIFT),
    }
    at += seconds

    return trace
  })
}

/** The beginning of a line, up to a length. */
function cutLine(points: readonly Place[], length: number): Place[] {
  const cut: Place[] = [points[0]!]
  let left = length

  for (const [i, [x, y]] of points.slice(1).entries()) {
    const [px, py] = points[i]!
    const step = Math.hypot(x - px, y - py)

    if (step >= left) {
      const share = step > 0 ? left / step : 0
      cut.push([px + (x - px) * share, py + (y - py) * share])

      return cut
    }

    cut.push([x, y])
    left -= step
  }

  return cut
}

/** What happens in the film: a drawing draws itself, comes to life and says hello. */
class Story {
  readonly length: number
  readonly #studio: Studio
  readonly #sight: Sight
  readonly #traces: readonly Trace[]
  /** Bodies with the seconds at which they appear. The last one is finished. */
  readonly #bodies: readonly { costume: Costume; at: number }[]
  /** Seconds at which the lines are finished, and at which the bot says hello. */
  readonly #drawn: number
  readonly #greeting: number
  #worn = 0
  /** The latest frame. */
  #frame = 0

  constructor(studio: Studio, doodle: Doodle, costumes: readonly Costume[]) {
    this.#studio = studio
    this.#traces = traceLines(doodle, COVER + FADE)
    this.#drawn = this.#traces.at(-1)!.end
    const raised = this.#drawn + REST
    const [first, next] = PIECES
    this.#bodies = costumes.map((costume, i) => ({
      costume,
      at: raised + (i > 0 ? first + (i - 1) * next : 0),
    }))
    this.#greeting = this.#bodies.at(-1)!.at + GREETING
    this.length = Math.round((this.#greeting + ENDING) * FPS)
    this.#sight = this.#aim(costumes)
  }

  /** Draw a frame. Some may be left out on the way, and the first one starts the film over. */
  draw(frame: number) {
    const { context, puppet } = this.#studio
    const seconds = frame / FPS
    const cover = clamp((COVER + FADE - seconds) / FADE)

    if (frame === 0) {
      this.#rest()
    }

    while (this.#frame < frame) {
      this.#frame++
      this.#act(this.#frame / FPS)
    }

    // Everything else on the page has to wait for this.
    shared.control.skip()
    this.#studio.clear()
    context.globalAlpha = cover || 1
    puppet.draw(context, this.#sight, 1)

    if (cover === 0) {
      this.#trace(seconds)
    }
  }

  /** Show the finished bot in a still pose. */
  #rest() {
    const { puppet } = this.#studio
    this.#worn = 0
    this.#frame = 0
    puppet.wear(null, 0)
    puppet.reduced = true
    puppet.wear(this.#bodies.at(-1)!.costume, this.#sight.scale)
  }

  /** Move the bot on by a frame. */
  #act(seconds: number) {
    const { puppet } = this.#studio

    if (seconds < COVER + FADE) {
      return
    }

    if (this.#worn === 0 && puppet.costume) {
      puppet.wear(null, 0)
      puppet.reduced = false
    }

    while (this.#worn < this.#bodies.length && seconds >= this.#bodies[this.#worn]!.at) {
      puppet.wear(this.#bodies[this.#worn++]!.costume, this.#sight.scale)
    }

    if (Math.round(this.#greeting * FPS) === this.#frame) {
      puppet.play('hello')
    }

    puppet.advance(1 / FPS)
  }

  /** Draw the lines on top. */
  #trace(seconds: number) {
    const { context, puppet, size } = this.#studio
    const raised = this.#bodies[0]!.at
    const alpha = clamp((raised + FADE - seconds) / FADE)

    if (alpha === 0) {
      return
    }

    const wax = pickWax(puppet.palette(this.#bodies[0]!.costume.figure).coat.base)
    const colorOf = (crayon: Crayon) => (crayon === 'main' ? wax : PAINTS[crayon])
    const density = size / PAPER_WIDTH
    const { x, y, scale } = this.#sight
    const sight: Sight = {
      x: x / density,
      y: y / density,
      scale: scale / density,
    }
    const wash = WASH * ease(clamp((seconds - this.#drawn) / REST))
    context.setTransform(density, 0, 0, density, 0, 0)
    context.globalAlpha = alpha

    for (const { points, crayon, width, length, start, end } of this.#traces) {
      const share = ease(clamp((seconds - start) / (end - start)))
      const line = {
        points: share < 1 ? cutLine(points, length * share) : points,
        width,
      }

      if (share > 0) {
        drawInk(context, line, colorOf(crayon), sight, share < 1 ? null : wash)
      }
    }
  }

  /** Find the place of the paper from which everything can be seen. */
  #aim(costumes: readonly Costume[]): Sight {
    const { puppet, size } = this.#studio
    const boxes: Box[] = this.#traces.map(({ points }) => boxOf(points))
    puppet.reduced = true

    for (const costume of costumes) {
      puppet.wear(costume, 1)
      boxes.push(puppet.room!)
    }

    return frameRoom(
      [
        Math.min(...boxes.map(([left]) => left)),
        Math.min(...boxes.map(([, bottom]) => bottom)),
        Math.max(...boxes.map(([, , right]) => right)),
        Math.max(...boxes.map(([, , , top]) => top)),
      ],
      size,
      MARGIN,
    )
  }
}

/** Find settings with which the browser can write H.264, or `null`. */
async function findEncoder(size: number): Promise<VideoEncoderConfig | null> {
  // Browsers only have it on secure pages.
  if (typeof VideoEncoder === 'undefined') {
    return null
  }

  for (const codec of CODECS) {
    const config: VideoEncoderConfig = {
      codec,
      width: size,
      height: size,
      bitrate: RATES[0],
      framerate: FPS,
    }

    try {
      if ((await VideoEncoder.isConfigSupported(config)).supported) {
        return config
      }
    } catch {
      // Some browsers do not even know what to compare it with.
    }
  }

  return null
}

/** Find a kind of file that the browser can record. */
function findRecording(): string | undefined {
  return typeof MediaRecorder === 'undefined'
    ? undefined
    : RECORDINGS.find((mime) => MediaRecorder.isTypeSupported(mime))
}

/** Tell whether the browser can write films in any way. */
async function canRenderFilm(): Promise<boolean> {
  return findRecording() !== undefined || (await findEncoder(SIZE)) !== null
}

/** Write the film as MP4, frame by frame. A slow device takes longer, but the film stays the same. */
async function encodeStory(
  story: Story,
  canvas: HTMLCanvasElement,
  config: VideoEncoderConfig,
  onFrame: (frame: number) => void,
): Promise<Blob> {
  const { ArrayBufferTarget, Muxer } = await import('mp4-muxer')
  const target = new ArrayBufferTarget()
  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width: canvas.width,
      height: canvas.height,
      frameRate: FPS,
    },

    // The film can start before it has arrived completely.
    fastStart: 'in-memory',
  })
  const problems: DOMException[] = []
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (problem) => problems.push(problem),
  })

  function checkEncoder() {
    if (problems[0]) {
      throw problems[0]
    }
  }

  try {
    encoder.configure(config)

    for (let i = 0; i < story.length; i++) {
      checkEncoder()
      story.draw(i)
      const frame = new VideoFrame(canvas, {
        timestamp: Math.round((i * 1e6) / FPS),
        duration: Math.round(1e6 / FPS),
      })
      encoder.encode(frame, {
        keyFrame: i === 0 || (i >= BLANK && (i - BLANK) % KEY === 0),
      })
      frame.close()
      onFrame(i)
      await breathe()

      while (encoder.encodeQueueSize > QUEUE && !problems.length) {
        await wait(10)
      }
    }

    await encoder.flush()
    checkEncoder()
  } finally {
    if (encoder.state !== 'closed') {
      encoder.close()
    }
  }

  muxer.finalize()

  return new Blob([target.buffer], {
    type: 'video/mp4',
  })
}

/** Let the browser record the canvas while the film plays once. A slow device leaves out some frames. */
async function recordStory(
  story: Story,
  canvas: HTMLCanvasElement,
  onFrame: (frame: number) => void,
): Promise<Blob> {
  const type = findRecording()

  if (!type || typeof canvas.captureStream !== 'function') {
    throw new Error('This browser cannot write films.')
  }

  const stream = canvas.captureStream(FPS)
  const recorder = new MediaRecorder(stream, {
    mimeType: type,
    videoBitsPerSecond: RATES[1],
  })
  const parts: Blob[] = []
  const isOver = new Promise<void>((resolve, reject) => {
    recorder.onstop = () => resolve()
    recorder.onerror = () => reject(new Error('The browser stopped recording.'))
  })
  recorder.ondataavailable = ({ data }) => parts.push(data)

  try {
    story.draw(0)
    recorder.start()
    const start = performance.now()

    for (let i = 0; i < story.length;) {
      story.draw(i)
      onFrame(i)
      i = Math.max(i + 1, Math.floor(((performance.now() - start) * FPS) / 1000))
      await wait(Math.max(0, start + (i * 1000) / FPS - performance.now()))
    }
  } finally {
    if (recorder.state !== 'inactive') {
      recorder.stop()
    }
  }

  await isOver

  for (const track of stream.getTracks()) {
    track.stop()
  }

  return new Blob(parts, {
    type: type.split(';')[0]!,
  })
}

/**
 * Make a film of some seconds in which a drawing draws itself, comes to life and says hello. The result is
 * a square MP4 file. Browsers without an encoder for it record the film while it plays, and some of them
 * can only write WebM. The `type` of the result tells which one it is.
 *
 * @example
 * const blob = await renderFilm({
 *   doodle: settings.doodle,
 *   onProgress: (share) => console.log(`${Math.round(share * 100)} %`),
 * })
 */
async function renderFilm(options: FilmOptions): Promise<Blob> {
  const { doodle: text, size = SIZE, background, onProgress, signal } = options
  const doodle = decodeDoodle(text)

  if (!doodle) {
    throw new TypeError('This text holds no drawing.')
  }

  const studio = new Studio(
    {
      ...options,

      // Films cannot be transparent, and H.264 needs an even number of pixels.
      background: background === 'transparent' ? undefined : background,
      size: Math.round(size / 2) * 2,
    },
    signal,
  )
  const { canvas } = studio

  try {
    const costumes: Costume[] = []

    for (const stage of listStages(doodle)) {
      costumes.push(await studio.sculpt(stage === doodle ? text : encodeDoodle(stage)))
    }

    const story = new Story(studio, doodle, costumes)
    const config = await findEncoder(canvas.width)

    function report(frame: number) {
      check(signal)
      onProgress?.((frame + 1) / story.length, canvas)
    }

    if (config) {
      try {
        return await encodeStory(story, canvas, config, report)
      } catch (problem) {
        check(signal)
        console.warn(problem)
      }
    }

    return await recordStory(story, canvas, report)
  } finally {
    studio.close()
  }
}

export { canRenderFilm, renderFilm }
export type { FilmOptions }
