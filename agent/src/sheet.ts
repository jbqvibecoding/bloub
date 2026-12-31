import { addLine, center } from './doodle/edit.js'
import { raise } from './doodle/raise.js'
import { MOST_STEPS, decodeDoodle, encodeDoodle } from './doodle/recipe.js'
import { boxOf, simplify } from './doodle/strokes.js'
import { continueWork, finish } from './doodle/work.js'
import { resolveFigureSlowly, sculptDoodle } from './figure.js'
import type { AgentAvatarOptions } from './avatar.js'
import type { Ink } from './doodle/raise.js'
import type { Doodle, Step } from './doodle/recipe.js'
import type { Sculpture } from './doodle/sculpt.js'
import type { Box, Place } from './doodle/strokes.js'
import type { Work } from './doodle/work.js'
import type { Costume } from './puppet.js'

/** A drawing that has become clay. */
interface Model {
  doodle: Doodle
  /** The same drawing as text. */
  text: string
  /** Place on the paper where the space of the drawing begins. */
  at: Place
}

/** Everything on the paper. Each change makes a new one, so that a hand can take it back. */
interface Sheet {
  /** Lines in units of the paper. They go onto the clay below, or are the whole drawing without it. */
  lines: readonly Ink[]
  /** Clay that hands have worked on, or a saved drawing. */
  model: Model | null
  /** Number from 1 to 255 that decides about small differences. */
  seed: number
}

/** What became of a sheet. */
interface Result {
  sheet: Sheet
  model: Model | null
  clay: Sculpture | null
  costume: Costume | null
  /** Whether it only shows for a while, without a sticker that a hand carries. */
  isPreview: boolean
}

/** What the bot is made of, and how it is drawn. */
type Style = Pick<AgentAvatarOptions, 'material' | 'artStyle'>

/** How much a line may change to save room, in units of the paper. */
const TOLERANCES = [0.012, 0.02, 0.035, 0.06]

/** Different numbers for a drawing. */
const SEEDS = 250

/** Changes that can be taken back. */
const MEMORY = 80

/** Start with an empty sheet. */
function createSheet(random: () => number = Math.random): Sheet {
  return {
    lines: [],
    model: null,
    seed: 1 + Math.floor(random() * SEEDS),
  }
}

/** Whether nothing is on the paper. */
function isBlank({ lines, model }: Sheet) {
  return !model && lines.length === 0
}

/** Whether one more line or sticker would be too many. */
function isCrowded({ lines, model }: Sheet) {
  return lines.length + (model?.doodle.steps.length ?? 0) >= MOST_STEPS
}

/** Describe the lines of a drawing with fewer points. */
function thin({ seed, steps }: Doodle, tolerance: number): Doodle {
  return {
    seed,
    steps: steps.map((step) =>
      step.kind === 'stroke' ? { ...step, points: simplify(step.points, tolerance) } : step,
    ),
  }
}

/**
 * Keep a drawing exactly the way its text does, so that it looks the same when it is opened again. The
 * result is `null` when it has more in it than a text can hold.
 */
function keepModel(doodle: Doodle, at: Place): Model | null {
  for (const tolerance of [0, ...TOLERANCES]) {
    const text = encodeDoodle(tolerance ? thin(doodle, tolerance) : doodle)
    const kept = decodeDoodle(text)

    if (kept) {
      return {
        doodle: kept,
        text,
        at,
      }
    }
  }

  return null
}

/** Turn everything on the paper into clay, with some pauses. The result is `null` for an empty sheet. */
function* raiseSheet({ lines, model, seed }: Sheet): Work<Model | null> {
  if (!model) {
    if (!lines.length) {
      return null
    }

    const { doodle, at } = center(raise(lines, seed))

    return keepModel(doodle, at)
  }

  let latest = model

  for (const line of lines) {
    const clay = yield* sculptDoodle(latest.text)
    const [x, y] = latest.at
    const points = line.points.map(([u, v]): Place => [u - x, v - y])
    latest = keepModel(addLine(latest.doodle, clay!, { ...line, points }), latest.at) ?? latest
    yield
  }

  return latest
}

/** Places of a step in the space of the drawing. */
function listPlaces(step: Step, isBody: boolean): readonly Place[] {
  if (step.kind === 'sticker') {
    const [x, y] = step.at
    const half = step.size / 2

    return [
      [x - half, y - half],
      [x + half, y + half],
    ]
  }

  if (step.kind === 'mark') {
    return []
  }

  if (!isBody) {
    return step.points
  }

  const [left, bottom, right] = boxOf(step.points)

  return step.points.map(([x, y]): Place => [x - (left + right) / 2, y - bottom])
}

/** Box around a drawing in its own space. The clay is a little larger. */
function measureDoodle({ steps }: Doodle): Box {
  return boxOf(steps.flatMap((step, i) => listPlaces(step, i === 0)))
}

/** Open a saved drawing in the middle of the paper. The result is `null` when the text holds none. */
function openModel(text: string): Model | null {
  const doodle = decodeDoodle(text)

  if (!doodle) {
    return null
  }

  const [left, bottom, right, top] = measureDoodle(doodle)

  return {
    doodle,
    text,
    at: [-(left + right) / 2, -(bottom + top) / 2],
  }
}

/** What is on the paper, what was there before, and the body that it becomes. */
class Drawing {
  #sheet = createSheet()
  #past: Sheet[] = []
  #settled: { sheet: Sheet; model: Model | null } | null = null
  #work: Work<Result> | null = null

  get sheet(): Sheet {
    return this.#sheet
  }

  /** Whether there is a change to take back. */
  get canGoBack(): boolean {
    return this.#past.length > 0
  }

  /** Whether lines are still on their way to become a body. */
  get isBusy(): boolean {
    return this.#work !== null
  }

  /** Start over with a sheet, without a way back. */
  reset(sheet: Sheet) {
    this.#past = []
    this.#sheet = sheet
    this.#work = null
  }

  /** Change the sheet. `isPart` tells that the change goes back together with the one before. */
  change(sheet: Sheet, isPart = false) {
    if (!isPart) {
      this.#past.push(this.#sheet)
      this.#past.splice(0, this.#past.length - MEMORY)
    }

    this.#sheet = sheet
    this.#work = null
  }

  /** Take back the latest change. */
  goBack() {
    this.#sheet = this.#past.pop() ?? this.#sheet
    this.#work = null
  }

  /** Everything on the paper as clay, with the lines that still wait. */
  settle(): Model | null {
    return finish(this.#raise(this.#sheet))
  }

  /** Begin to turn the sheet into a body, or another drawing that only shows for a while. */
  start(style: Style, preview?: Model) {
    this.#work = this.#make(style, preview)
  }

  /** Give up what was begun. */
  stop() {
    this.#work = null
  }

  /** Go on for some milliseconds. The result is `null` until the body is finished. */
  advance(milliseconds: number): Result | null {
    const done = this.#work && continueWork(this.#work, milliseconds)

    if (done) {
      this.#work = null
    }

    return done && done.result
  }

  *#raise(sheet: Sheet): Work<Model | null> {
    if (this.#settled?.sheet !== sheet) {
      const model = yield* raiseSheet(sheet)
      this.#settled = { sheet, model }
    }

    return this.#settled!.model
  }

  *#make({ material, artStyle }: Style, preview?: Model): Work<Result> {
    const sheet = this.#sheet
    const model = preview ?? (yield* this.#raise(sheet))
    const clay = model && (yield* sculptDoodle(model.text))
    const isPreview = preview !== undefined

    if (!model || !clay) {
      return {
        sheet,
        model: null,
        clay: null,
        costume: null,
        isPreview,
      }
    }

    return {
      sheet,
      model,
      clay,
      costume: {
        figure: yield* resolveFigureSlowly(undefined, material, artStyle, model.text),
        at: model.at,
      },
      isPreview,
    }
  }
}

export { Drawing, createSheet, isBlank, isCrowded, keepModel, listPlaces, measureDoodle, openModel }
export type { Model, Result, Sheet }
