// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ART_STYLES, ART_STYLE_IDS, createStylePicker, defineAgentStylePicker } from './index.js'
import { shared } from './shared.js'
import { manualClock } from '../../tests/helpers/clock.js'
import type { StylePicker, StylePickEvent, StylePickerOptions } from './index.js'
import type { Pose } from './pose.js'

/** Reports only what a test scrolls into view. */
class FakeObserver {
  static latest: FakeObserver
  observe = vi.fn()
  disconnect = vi.fn()
  #see: IntersectionObserverCallback

  constructor(see: IntersectionObserverCallback) {
    this.#see = see
    FakeObserver.latest = this
  }

  show(targets: readonly Element[], isIntersecting = true) {
    this.#see(targets.map((target) => ({ target, isIntersecting })) as never, this as never)
  }
}

const pickers: StylePicker[] = []

function mount(options: Partial<StylePickerOptions> = {}) {
  const picker = createStylePicker({
    target: document.body,
    preview: false,
    ...options,
  })
  pickers.push(picker)

  return picker
}

function look(picker: StylePicker) {
  const root = picker.element.shadowRoot!
  const cards = [...root.querySelectorAll<HTMLButtonElement>('.card')]
  const search = root.querySelector('input')!

  return {
    root,
    cards,
    search,
    status: root.querySelector('.status')!,
    card: (id: string) => cards.find(({ dataset }) => dataset['id'] === id)!,
    chosen: () => cards.filter((card) => card.getAttribute('aria-selected') === 'true').map(idOf),
    shown: () => cards.filter(({ hidden }) => !hidden).map(idOf),
    entries: () => cards.filter(({ tabIndex }) => tabIndex === 0).map(idOf),

    find(text: string) {
      search.value = text
      search.dispatchEvent(new Event('input'))
    },

    press(key: string) {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
      root.activeElement!.dispatchEvent(event)

      return idOf(root.activeElement as HTMLElement)
    },
  }
}

function idOf({ dataset }: HTMLElement) {
  return dataset['id']
}

beforeEach(() => {
  vi.stubGlobal('Path2D', class {})
  vi.stubGlobal('IntersectionObserver', FakeObserver)
  const context = new Proxy(
    {},
    {
      get(_, name) {
        if (name === 'getImageData') {
          return () => ({ data: [] })
        }

        return name === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}
      },
      set: () => true,
    },
  )
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((type: string) =>
    type === '2d' ? context : null) as never)
})

afterEach(() => {
  for (const picker of pickers.splice(0)) {
    picker.destroy()
  }

  document.body.replaceChildren()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('createStylePicker', () => {
  it('lists every style and marks the chosen one', () => {
    manualClock()
    const picker = mount({ artStyle: 'sumi' })
    const { root, cards, chosen, entries } = look(picker)
    expect(cards.map(idOf)).toEqual(ART_STYLE_IDS)
    expect(cards.map(({ textContent }) => textContent)).toEqual(
      ART_STYLE_IDS.map((id) => ART_STYLES[id].label),
    )
    expect(
      [...root.querySelectorAll('.group')].map((group) => group.querySelectorAll('.card').length),
    ).toEqual([40, 11, 40])
    expect(picker.artStyle).toBe('sumi')
    expect(chosen()).toEqual(['sumi'])
    expect(entries()).toEqual(['sumi'])

    picker.update({ artStyle: 'cubism' as never })
    expect(picker.artStyle).toBe('original')
    expect(chosen()).toEqual(['original'])
  })

  it('tells the app about a choice at once, and only about new ones', () => {
    manualClock()
    const onPick = vi.fn()
    const picker = mount({ onPick, preview: true })
    const { root, card, chosen } = look(picker)
    expect(root.querySelector('.title')!.textContent).toBe('Original')
    expect(root.querySelectorAll('.bot canvas')).toHaveLength(1)

    card('knit').querySelector('canvas')!.click()
    expect(onPick).toHaveBeenLastCalledWith('knit')
    expect(picker.artStyle).toBe('knit')
    expect(chosen()).toEqual(['knit'])
    expect(root.querySelector('.title')!.textContent).toBe('Knitted yarn')

    card('knit').click()
    root.querySelector<HTMLElement>('.heading')!.click()
    expect(onPick).toHaveBeenCalledTimes(1)

    // Another option does not bring the old choice back.
    picker.update({ shape: 'ghost', preview: false })
    expect(picker.artStyle).toBe('knit')
    expect(root.querySelector('.bot canvas')).toBeNull()
  })

  it('finds styles by name and by the game that inspired them', () => {
    manualClock()
    const picker = mount({ artStyle: 'sumi' })
    const { root, status, find, shown, entries } = look(picker)

    function groups() {
      return [...root.querySelectorAll<HTMLElement>('.group')].map(({ hidden }) => !hidden)
    }

    find('ZELDA')
    expect(shown()).toEqual(['toon', 'meadow'])
    expect(entries()).toEqual(['toon'])
    expect(groups()).toEqual([true, false, true])
    expect(status.textContent).toBe('Styles found: 2')

    find('balatro')
    expect(shown()).toEqual(['vortex'])
    expect(groups()).toEqual([false, false, true])

    find('8 bit')
    expect(shown()).toContain('cartridge')
    find('ink wash')
    expect(shown()).toEqual(['sumi', 'ricepaper'])
    find('wash ink')
    expect(shown()).toEqual(['sumi', 'ricepaper'])

    find('no such style')
    expect(shown()).toEqual([])
    expect(status.className).toBe('status')
    expect(status.textContent).toBe('No style found')

    find('')
    expect(shown()).toEqual(ART_STYLE_IDS)
    expect(entries()).toEqual(['sumi'])
    expect(status.textContent).toBe('')
  })

  it('shows and finds labels in another language', () => {
    manualClock()
    const picker = mount({
      artStyle: 'sumi',
      labels: {
        title: '画风',
        search: '搜索画风',
        found: '找到 {count} 种',
        empty: null as never,
        names: { sumi: '水墨写意' },
        keywords: { sumi: ['大神'] },
      },
    })
    const { root, search, status, card, find, shown } = look(picker)
    expect(root.querySelector('.list')!.getAttribute('aria-label')).toBe('画风')
    expect(search.placeholder).toBe('搜索画风')
    expect(card('sumi').textContent).toBe('水墨写意')
    expect(card('knit').textContent).toBe('Knitted yarn')

    for (const text of ['水墨', '大神']) {
      find(text)
      expect(shown(), text).toEqual(['sumi'])
    }

    expect(status.textContent).toBe('找到 1 种')
    find('ink wash')
    expect(shown()).toEqual(['sumi', 'ricepaper'])
    find('没有')
    expect(status.textContent).toBe('No style found')

    picker.update({ labels: undefined })
    expect(card('sumi').textContent).toBe('Ink wash')
  })

  it('wraps a name at its marks and finds it without them', () => {
    manualClock()
    const names = { lamplight: '旧动画感\u200b彩绘像素' }
    const { root, card, find, shown } = look(mount({ artStyle: 'lamplight', labels: { names } }))

    for (const element of [card('lamplight').querySelector('.name')!, root.querySelector('.title')!]) {
      expect(element.innerHTML).toBe('旧动画感<wbr>彩绘像素')
    }

    find('旧动画感彩绘像素')
    expect(shown()).toEqual(['lamplight'])
  })

  it('moves through the styles with the keyboard', () => {
    manualClock()
    const picker = mount({ artStyle: 'farm' })
    const { root, cards, search, card, entries, find, press, chosen } = look(picker)

    // The original spans a row of its own. The others stand in rows of three below their heading.
    function place(this: HTMLElement) {
      const index = cards.indexOf(this as HTMLButtonElement)
      const start = [52, 41, 1].find((first) => index >= first) ?? 0
      const at = index - start
      const top = start * 40 + Math.floor(at / 3) * 100 + (index === 0 ? 0 : 100)
      const left = (at % 3) * 100

      return { top, bottom: top + 90, left, width: index === 0 ? 300 : 90 } as DOMRect
    }

    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(place)
    card('farm').focus()
    expect(press('ArrowRight')).toBe('inked')
    expect(press('ArrowDown')).toBe('oil')
    expect(press('ArrowLeft')).toBe('dither')
    expect(press('ArrowUp')).toBe('farm')
    expect(press('ArrowUp')).toBe('original')
    expect(press('ArrowUp')).toBe('original')
    expect(press('ArrowLeft')).toBe('original')
    expect(press('End')).toBe('homestead')
    expect(press('ArrowRight')).toBe('homestead')
    expect(press('Home')).toBe('original')
    expect(press('a')).toBe('original')

    // Eleven general styles leave two in the last row, and the further ones follow below it. So do
    // the general ones below forty styles of games.
    card('claymation').focus()
    expect(press('ArrowDown')).toBe('vortex')
    expect(press('ArrowUp')).toBe('claymation')
    card('pastel').focus()
    expect(press('ArrowDown')).toBe('pixel')
    expect(press('ArrowUp')).toBe('pastel')
    expect(entries()).toEqual(['pastel'])
    expect(chosen()).toEqual(['farm'])

    find('stained')
    search.focus()
    expect(press('Enter')).toBe('glass')
    root.activeElement!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(picker.artStyle).toBe('glass')
  })

  it('draws one visible picture per frame, and each of them once', () => {
    const clock = manualClock()
    const draw = vi.fn((_pose: Pose) => true)
    const prepare = vi.fn((_figure: unknown) => true)
    const renderer = { canvas: document.createElement('canvas'), prepare, draw, finish() {} }
    vi.spyOn(shared.pool, 'get').mockReturnValue(renderer as never)
    const picker = mount({ shape: 'ghost' })
    const { card } = look(picker)
    const sight = FakeObserver.latest
    const drawn = () => draw.mock.calls.map(([{ figure }]) => `${figure.shape} ${figure.artStyle}`)
    expect(sight.observe).toHaveBeenCalledTimes(92)
    clock.tick(5)
    expect(draw).not.toHaveBeenCalled()

    // A style whose shaders are not ready lets the others go first.
    prepare.mockImplementationOnce(() => false)
    sight.show([card('sumi'), card('knit'), card('glass')])
    clock.tick()
    expect(drawn()).toEqual(['ghost knit'])
    clock.tick(5)
    expect(drawn()).toEqual(['ghost knit', 'ghost sumi', 'ghost glass'])
    expect(card('sumi').classList.contains('drawn')).toBe(true)
    expect(card('pixel').classList.contains('drawn')).toBe(false)
    expect(clock.running).toBe(false)

    // Scrolling away and back keeps the pictures. Another shape replaces the visible ones.
    sight.show([card('glass')], false)
    sight.show([card('glass')])
    sight.show([card('glass')], false)
    draw.mockClear()
    picker.update({ shape: 'cloud', artStyle: 'knit' })
    clock.tick(5)
    expect(drawn().sort()).toEqual(['cloud knit', 'cloud sumi'])
  })

  it('draws scenes a little smaller, so they fit into their cards', () => {
    const clock = manualClock()
    const renderer = {
      canvas: document.createElement('canvas'),
      prepare: () => true,
      draw: () => true,
      finish() {},
    }
    vi.spyOn(shared.pool, 'get').mockReturnValue(renderer as never)
    const { card } = look(mount())
    const ids = ['original', 'knit', 'marble', 'marginalia'] as const
    FakeObserver.latest.show(ids.map(card))
    clock.tick(5)
    expect(ids.map((id) => card(id).querySelector('canvas')!.width)).toEqual([66, 104, 92, 92])
    expect(ids.map((id) => card(id).classList.contains('scene'))).toEqual([false, false, true, true])
  })

  it('replaces flat pictures once the browser can draw materials', () => {
    const clock = manualClock()
    const draw = vi.fn(() => true)
    const renderer = { canvas: document.createElement('canvas'), prepare: () => true, draw, finish() {} }
    const get = vi.spyOn(shared.pool, 'get').mockReturnValue(null)
    const picker = mount()
    const { card } = look(picker)
    FakeObserver.latest.show([card('comic')])
    clock.tick(3)
    expect(card('comic').classList.contains('drawn')).toBe(true)

    get.mockReturnValue(renderer as never)
    vi.advanceTimersByTime(60_000)
    clock.tick(3)
    expect(draw).toHaveBeenCalledTimes(1)
  })

  it('cleans up', () => {
    const clock = manualClock()
    const release = vi.spyOn(shared.pool, 'release')
    const picker = mount({ preview: true })
    FakeObserver.latest.show(look(picker).cards)
    clock.tick(2)
    picker.destroy()
    picker.destroy()
    picker.update({ artStyle: 'knit' })
    expect(clock.running).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
    expect(release).toHaveBeenCalledTimes(1)
    expect(document.body.children).toHaveLength(0)
  })
})

describe('<agent-style-picker>', () => {
  it('maps attributes to options, sends choices and cleans up after removal', async () => {
    const clock = manualClock()
    defineAgentStylePicker()
    defineAgentStylePicker()
    document.body.innerHTML = '<agent-style-picker art-style="sumi" preview="false"></agent-style-picker>'
    const element = document.querySelector('agent-style-picker')!
    const picks: string[] = []
    document.body.addEventListener('pick', (event) => {
      picks.push((event as StylePickEvent).detail.artStyle)
    })

    function read() {
      return look({ element: element.firstElementChild } as StylePicker)
    }

    expect(read().chosen()).toEqual(['sumi'])
    expect(read().root.querySelector('.bot canvas')).toBeNull()

    read().card('knit').click()
    expect(picks).toEqual(['knit'])
    expect(element.getAttribute('art-style')).toBe('knit')
    element.setAttribute('shape', 'ghost')
    expect(read().chosen()).toEqual(['knit'])
    element.setAttribute('art-style', 'glass')
    expect(read().chosen()).toEqual(['glass'])
    expect(picks).toHaveLength(1)

    element.labels = { names: { glass: '彩色玻璃' } }
    expect(read().card('glass').textContent).toBe('彩色玻璃')
    expect(element.labels.names!.glass).toBe('彩色玻璃')

    // Moving the element keeps the same list.
    const { root } = read()
    const parent = document.createElement('section')
    document.body.append(parent)
    parent.append(element)
    await Promise.resolve()
    expect(read().root).toBe(root)
    expect(element.children).toHaveLength(1)

    element.remove()
    await Promise.resolve()
    expect(element.children).toHaveLength(0)
    expect(clock.running).toBe(false)
  })
})
