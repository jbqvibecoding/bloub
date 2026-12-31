// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { raise } from './doodle/raise.js'
import { decodeDoodle, encodeDoodle } from './doodle/recipe.js'
import { createDoodlePad, defineAgentDoodlePad } from './index.js'
import { renderPicture } from './export.js'
import { canRenderFilm, renderFilm } from './film.js'
import { manualClock } from '../../tests/helpers/clock.js'
import { line, ring } from '../../tests/helpers/drawing.js'
import type { DoodleEvent, DoodleFileEvent, DoodlePad, DoodlePadOptions } from './index.js'
import type { StickerStep } from './doodle/recipe.js'
import type { FilmOptions } from './film.js'

type Point = readonly [number, number]

vi.mock('./export.js', () => ({
  renderPicture: vi.fn(async () => new Blob(['picture'], { type: 'image/png' })),
}))

vi.mock('./film.js', () => ({
  canRenderFilm: vi.fn(async () => true),
  renderFilm: vi.fn(async () => new Blob(['film'], { type: 'video/mp4' })),
}))

/** Width and height of the paper in CSS pixels, and pixels per unit of it. */
const PAPER = 440
const SCALE = 200

const pads: DoodlePad[] = []

/** Find a place of the paper in CSS pixels. */
function toPoint([x, y]: Point): Point {
  return [PAPER / 2 + x * SCALE, PAPER / 2 - y * SCALE]
}

function send(target: Element, type: string, [clientX, clientY]: Point, options: PointerEventInit = {}) {
  target.dispatchEvent(
    new PointerEvent(type, {
      clientX,
      clientY,
      pointerId: 7,
      pointerType: 'touch',
      bubbles: true,
      cancelable: true,
      composed: true,
      ...options,
    }),
  )
}

function mount(options: Partial<DoodlePadOptions> = {}) {
  const clock = manualClock()
  const onChange = vi.fn<(doodle: string | undefined) => void>()
  const pad = createDoodlePad({
    target: document.body,
    onChange,
    ...options,
  })
  const root = pad.element.shadowRoot!
  const paper = root.querySelector('.paper')!
  pads.push(pad)

  function button(name: string) {
    const all = [...root.querySelectorAll('button')]

    return all.find((one) => (one.getAttribute('aria-label') ?? one.textContent) === name)!
  }

  /** Let some frames pass. The loop sleeps between two of them. */
  function pass(count = 1) {
    for (let i = 0; i < count; i++) {
      vi.advanceTimersByTime(20)
      clock.tick()
    }
  }

  return {
    clock,
    onChange,
    pad,
    root,
    paper,
    button,
    steps: () => decodeDoodle(pad.doodle ?? '')?.steps ?? [],
    chosen: () => root.querySelector<HTMLElement>('.handles')!.hidden === false,

    /** Move a finger over places of the paper. */
    drag(places: readonly Point[], from: Element = paper) {
      const points = places.map(toPoint)
      send(from, 'pointerdown', points[0]!)

      for (const point of points.slice(1)) {
        send(from, 'pointermove', point)
      }

      send(from, 'pointerup', points.at(-1)!)
    },

    press(key: string, options: KeyboardEventInit = {}) {
      const event = new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true,
        composed: true,
        ...options,
      })
      paper.dispatchEvent(event)

      return event.defaultPrevented
    },

    pass,

    /** Let frames pass until something is true. */
    until(isTrue: () => boolean) {
      for (let i = 0; i < 3000 && !isTrue(); i++) {
        pass()
      }

      expect(isTrue()).toBe(true)
    },
  }
}

const BALL = ring(0, 0, 0.5)

/** A pad with a round body on it that has stood up. */
function mountBall(options: Partial<DoodlePadOptions> = {}) {
  const hand = mount(options)
  hand.drag(BALL)
  hand.until(() => hand.onChange.mock.calls.length === 1)
  hand.pass(60)

  return hand
}

beforeEach(() => {
  vi.stubGlobal('Path2D', class {})
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(PAPER)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(PAPER)
  const context = new Proxy(
    {},
    {
      get(_, name) {
        return String(name).endsWith('Gradient') ? () => ({ addColorStop() {} }) : () => {}
      },
      set: () => true,
    },
  )
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((type: string) =>
    type === '2d' ? context : null) as never)
})

afterEach(() => {
  for (const pad of pads.splice(0)) {
    pad.destroy()
  }

  document.body.replaceChildren()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('createDoodlePad', () => {
  it('turns lines into a drawing once the hand rests', () => {
    const { onChange, pad, root, button, drag, pass, until, steps } = mount({ onSave: vi.fn() })
    const names = ['Undo', 'Clear', 'Share', 'Save']
    expect(names.map((name) => button(name).disabled)).toEqual([true, true, true, true])
    expect(pad.doodle).toBeUndefined()

    drag(BALL)
    drag(ring(-0.15, 0.1, 0.05))
    drag(ring(0.15, 0.1, 0.05))
    pass(10)
    expect(onChange).not.toHaveBeenCalled()
    expect(names.map((name) => button(name).disabled)).toEqual([false, false, false, false])

    until(() => onChange.mock.calls.length > 0)
    expect(onChange.mock.calls).toEqual([[pad.doodle]])
    expect(steps().map(({ kind }) => kind)).toEqual(['stroke', 'stroke', 'stroke'])
    expect(root.querySelector('.news')!.textContent).toBe('Your bot is ready')
  })

  it('leaves a dot for a tap, but not for a gesture of the system', () => {
    const { paper, pad, drag } = mount()
    send(paper, 'pointerdown', [200, 200])
    send(paper, 'pointercancel', [200, 200])
    expect(pad.doodle).toBeUndefined()
    drag([[0, 0]])
    expect(pad.doodle).toBeDefined()
  })

  it('takes changes back one after another', () => {
    const { onChange, button, drag, until, press, steps } = mountBall()
    drag(line([0.45, 0], [0.9, 0.3]))
    until(() => onChange.mock.calls.length === 2)
    expect(steps()).toHaveLength(2)

    button('Undo').click()
    expect(onChange.mock.calls[2]).toEqual(onChange.mock.calls[0])
    expect(press('z', { ctrlKey: true, shiftKey: true })).toBe(false)
    expect(press('z', { metaKey: true })).toBe(true)
    expect(onChange).toHaveBeenLastCalledWith(undefined)
    expect(button('Undo').disabled).toBe(true)

    drag(BALL)
    button('Clear').click()
    expect(button('Clear').disabled).toBe(true)
    button('Undo').click()
    expect(steps()).toHaveLength(1)
  })

  it('presses dents into the clay and pulls limbs out of it', () => {
    const { button, drag, steps } = mountBall()
    button('Shape').click()
    drag([
      [0, 0.1],
      [0.1, 0.1],
    ])
    expect(steps().map(({ kind }) => kind)).toEqual(['stroke', 'mark'])

    drag(line([0.4, 0], [0.9, 0.3]))
    expect(steps().map(({ kind }) => kind)).toEqual(['stroke', 'mark', 'limb'])

    // A finger beside the clay holds nothing.
    drag(line([-0.9, 0.8], [0, 0]))
    expect(steps()).toHaveLength(3)
  })

  it('sticks pieces on the bot, moves them and takes them off', () => {
    const { button, press, drag, steps, chosen, pass } = mountBall()
    const piece = () => steps().at(-1) as StickerStep
    button('Stickers').click()
    button('Heart').click()
    expect(piece()).toMatchObject({ kind: 'sticker', sticker: 'heart' })
    pass(60)
    expect(chosen()).toBe(true)

    const { at, size } = piece()
    expect(press('ArrowRight')).toBe(true)
    expect(piece().at[0]).toBeGreaterThan(at[0])
    button('Larger').click()
    expect(piece().size).toBeGreaterThan(size)
    button('Red').click()
    expect(piece().crayon).toBe('tomato')
    button('Red').click()
    expect(piece().crayon).toBeUndefined()

    // Take hold of it, carry it to the left, and then away from the bot. The body stands on y = 0.
    pass(60)
    const [x, y] = piece().at
    drag(line([x, y - 0.5], [-0.2, 0.1]))
    expect(piece().at[0]).toBeCloseTo(-0.2, 1)
    pass(60)
    drag(line([-0.2, 0.1], [-0.95, 0.95]))
    expect(steps().map(({ kind }) => kind)).toEqual(['stroke'])

    button('Top hat').click()
    expect(steps()).toHaveLength(2)
    expect(press('Escape')).toBe(true)
    expect(press('Backspace')).toBe(false)
  })

  it('brings a piece from the tray to a place', () => {
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(3000)
    const { button, root, paper, steps } = mountBall()
    button('Stickers').click()
    const star = button('Star')

    // A finger that moves along the row scrolls it, and one toward the paper brings the piece.
    send(star, 'pointerdown', [200, 480])
    send(star, 'pointermove', [150, 480])
    expect(root.querySelector('.ghost')).toBeNull()
    send(star, 'pointermove', [200, 300])
    expect(root.querySelector('.ghost')).not.toBeNull()
    send(star, 'pointermove', [240, 266])
    send(star, 'pointerup', [240, 266])
    expect(steps().at(-1)).toMatchObject({ kind: 'sticker', sticker: 'star' })
    expect((steps().at(-1) as StickerStep).at[0]).toBeCloseTo(0.1, 1)
    expect(paper.classList.contains('busy')).toBe(false)
  })

  it('makes a body for a piece on empty paper', () => {
    const { button, steps } = mount()
    button('Stickers').click()
    button('Star').click()
    expect(steps().map(({ kind }) => kind)).toEqual(['stroke'])
    button('Clear').click()
    button('Top hat').click()
    expect(steps().map(({ kind }) => kind)).toEqual(['stroke', 'sticker'])

    // Both go back together.
    button('Undo').click()
    expect(steps()).toEqual([])
  })

  it('writes letters with the keyboard', () => {
    const { button, press, steps } = mountBall()
    expect(press('h')).toBe(false)
    button('Letters').click()
    expect([press('h'), press('i'), press('!')]).toEqual([true, true, false])
    expect(steps().map((step) => (step.kind === 'sticker' ? step.sticker : step.kind))).toEqual([
      'stroke',
      'H',
      'I',
    ])
    expect(press('Backspace')).toBe(true)
    expect(steps()).toHaveLength(2)
  })

  it('opens a saved drawing, but not one that it has just sent', () => {
    const { pad, onChange, button, drag, until, steps } = mountBall()
    const first = pad.doodle
    drag(line([0.45, 0], [0.9, 0.3]))
    until(() => onChange.mock.calls.length === 2)
    pad.update({ doodle: first })
    expect(steps()).toHaveLength(2)
    expect(button('Undo').disabled).toBe(false)

    const saved = encodeDoodle(raise([{ points: ring(0, 0, 0.3), crayon: 'sky', width: 1 }]))
    onChange.mockClear()
    pad.update({ doodle: saved })
    expect(pad.doodle).toBe(saved)
    expect(button('Undo').disabled).toBe(true)
    pad.update({ doodle: 'nothing' })
    expect(pad.doodle).toBeUndefined()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('draws one for people who do not know what to draw', () => {
    const { button, until, onChange, steps } = mount()
    button('Draw one for me').click()
    until(() => onChange.mock.calls.length > 0)
    expect(steps().length).toBeGreaterThan(0)
  })

  it('keeps the latest lines when the page goes away', () => {
    const { pad, onChange, drag } = mount()
    drag(BALL)
    window.dispatchEvent(new Event('pagehide'))
    expect(onChange.mock.calls).toEqual([[pad.doodle]])
    drag(line([0.45, 0], [0.9, 0.3]))
    pad.destroy()
    expect(onChange).toHaveBeenCalledTimes(2)
    expect(document.body.children).toHaveLength(0)
  })

  it('rests while nothing happens with reduced motion', () => {
    const { clock, until } = mountBall({ motion: 'reduced' })
    until(() => !clock.running && vi.getTimerCount() === 0)
  })

  it('shows other texts and hides what an app does not want', () => {
    const { pad, root, button } = mount({ labels: { draw: 'Malen', pieces: { heart: 'Herz' } } })
    expect(button('Malen').getAttribute('aria-selected')).toBe('true')
    expect(button('Save').hidden).toBe(true)
    button('Stickers').click()
    expect(button('Herz')).toBeDefined()
    expect(button('Top hat')).toBeDefined()
    pad.update({ labels: undefined, share: false, onSave: vi.fn() })
    expect(button('Malen')).toBeUndefined()
    expect(root.querySelector('[role=tab]')!.textContent).toBe('Draw')
    expect([button('Save').hidden, button('Share').hidden]).toEqual([false, true])
  })
})

describe('sharing', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'URL',
      class extends URL {
        static override createObjectURL = () => 'blob:1'
        static override revokeObjectURL = () => {}
      },
    )
    vi.mocked(renderPicture).mockClear()
    vi.mocked(renderFilm).mockClear()
  })

  it('makes a picture, one without background and a film', async () => {
    const files: File[] = []
    const hand = mountBall({ artStyle: 'sumi', onFile: (file) => files.push(file) })
    const { button, root, pad, press, paper } = hand
    button('Share').click()
    await vi.waitFor(() => expect(root.querySelector('.result img')).not.toBeNull())
    expect(vi.mocked(renderPicture).mock.calls[0]![0]).toMatchObject({
      doodle: pad.doodle,
      artStyle: 'sumi',
    })
    button('Save or share').click()

    button('No background').click()
    await vi.waitFor(() => expect(button('Save or share').disabled).toBe(false))
    expect(vi.mocked(renderPicture).mock.calls[1]![0].background).toBe('transparent')
    button('Save or share').click()

    let finish: (film: Blob) => void = () => {}
    vi.mocked(renderFilm).mockImplementationOnce(({ onProgress }: FilmOptions) => {
      onProgress!(0.426, document.createElement('canvas'))

      return new Promise((resolve) => {
        finish = resolve
      })
    })
    button('Short film').click()
    expect(button('Making the film: 42%').disabled).toBe(true)
    expect(root.querySelector('.result canvas')).not.toBeNull()
    finish(new Blob(['film'], { type: 'video/webm' }))
    await vi.waitFor(() => expect(root.querySelector('.result video')).not.toBeNull())
    button('Save or share').click()
    expect(files.map(({ name }) => name)).toEqual(['my-bot.png', 'my-bot-cut-out.png', 'my-bot.webm'])

    // The bot changes while the page is open.
    pad.update({ artStyle: 'felt' as never })
    await vi.waitFor(() => expect(renderFilm).toHaveBeenCalledTimes(2))
    expect(vi.mocked(renderFilm).mock.calls[1]![0].artStyle).toBe('felt')

    expect(press('Escape')).toBe(true)
    expect(vi.mocked(renderFilm).mock.calls[1]![0].signal!.aborted).toBe(true)
    expect(paper.querySelector<HTMLElement>('.result')!.hidden).toBe(true)
    expect(button('Draw').getAttribute('aria-selected')).toBe('true')
  })

  it('leaves out the film where the browser cannot write one', async () => {
    vi.mocked(canRenderFilm).mockResolvedValueOnce(false)
    const { button } = mountBall()
    const film = button('Short film')
    expect(film.hidden).toBe(false)
    button('Share').click()
    await vi.waitFor(() => expect(film.hidden).toBe(true))

    // The arrow keys go around it.
    button('Picture').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
    expect(button('No background').getAttribute('aria-selected')).toBe('true')
  })

  it('tries again when a picture did not work', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(renderPicture).mockRejectedValueOnce(new Error('no room'))
    const { button, root } = mountBall()
    button('Share').click()
    await vi.waitFor(() => expect(button('That did not work. Try again')).toBeDefined())
    button('That did not work. Try again').click()
    await vi.waitFor(() => expect(root.querySelector('.result img')).not.toBeNull())
  })
})

describe('defineAgentDoodlePad', () => {
  it('reads attributes and sends events', async () => {
    defineAgentDoodlePad()
    const { doodle } = mountBall().pad
    const events: [string, unknown][] = []
    const element = document.createElement('agent-doodle-pad')

    for (const type of ['draw', 'save', 'file'] as const) {
      document.body.addEventListener(type, (event) => {
        const { detail } = event as DoodleEvent | DoodleFileEvent
        event.preventDefault()
        events.push([type, 'file' in detail ? detail.file.name : detail.doodle])
      })
    }

    vi.stubGlobal(
      'URL',
      class extends URL {
        static override createObjectURL = () => 'blob:1'
        static override revokeObjectURL = () => {}
      },
    )
    element.setAttribute('doodle', doodle!)
    element.setAttribute('save', '')
    document.body.append(element)
    const root = element.firstElementChild!.shadowRoot!
    const find = (name: string) =>
      [...root.querySelectorAll('button')].find(
        (one) => (one.getAttribute('aria-label') ?? one.textContent) === name,
      )!
    expect(element.drawing).toBe(doodle)
    find('Save').click()
    find('Share').click()
    await vi.waitFor(() => expect(root.querySelector('.result img')).not.toBeNull())
    find('Save or share').click()
    expect(events).toEqual([
      ['save', doodle],
      ['file', 'my-bot.png'],
    ])

    element.setAttribute('share', 'false')
    element.removeAttribute('doodle')
    expect(element.drawing).toBeUndefined()
    expect(find('Share').hidden).toBe(true)
    element.labels = { save: 'Sichern' }
    expect(find('Sichern')).toBeDefined()
    element.remove()
    await Promise.resolve()
    expect(element.children).toHaveLength(0)
  })
})
