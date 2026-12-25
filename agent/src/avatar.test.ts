// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AgentAvatar, MATERIAL_IDS, SHAPE_IDS, STATE_IDS, defineAgentAvatar } from './index.js'
import { readAttributes } from './element.js'
import { manualClock } from '../../tests/helpers/clock.js'
import type { AgentAvatarElement, AgentAvatarOptions } from './index.js'

// happy-dom has no canvas. Count the drawing calls that matter and ignore the rest.
const paint = {
  fills: 0,
}

function stubCanvas() {
  paint.fills = 0
  vi.stubGlobal('Path2D', class {})
  const context = new Proxy(
    {},
    {
      get(_, name) {
        if (name === 'fill') {
          return () => {
            paint.fills++
          }
        }

        return name === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}
      },
      set: () => true,
    },
  )
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((type: string) =>
    type === '2d' ? context : null) as never)
}

function mount(options: Partial<ConstructorParameters<typeof AgentAvatar>[0]> = {}) {
  const target = document.createElement('div')
  document.body.append(target)

  return new AgentAvatar({
    target,
    size: 96,
    ...options,
  })
}

/** Calm states wait in a timer between frames, so a pending frame is only half the answer. */
function animating(clock: ReturnType<typeof manualClock>) {
  return clock.running || vi.getTimerCount() > 0
}

/** Let any timer between frames expire, then run the next frame. */
function frame(clock: ReturnType<typeof manualClock>, ms: number) {
  vi.advanceTimersByTime(50)
  clock.advance(ms)
}

beforeEach(stubCanvas)

afterEach(() => {
  document.body.replaceChildren()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('AgentAvatar', () => {
  it('draws without WebGL and animates until it is destroyed', () => {
    const clock = manualClock()
    const avatar = mount()
    const first = paint.fills
    frame(clock, 100)

    expect(first).toBeGreaterThan(0)
    expect(paint.fills).toBeGreaterThan(first)
    expect(animating(clock)).toBe(true)

    avatar.destroy()
    avatar.destroy()
    expect(animating(clock)).toBe(false)
    expect(document.querySelector('canvas')).toBeNull()
  })

  it('keeps omitted options and resets undefined ones', () => {
    manualClock()
    const avatar = mount({ state: 'working', progress: 0.5, ariaLabel: 'Mia' })

    avatar.update({ progress: 0.75 })
    expect(avatar.state).toBe('working')
    expect(avatar.canvas.getAttribute('aria-label')).toBe('Mia')
    expect(avatar.canvas.getAttribute('aria-description')).toBe('75%')

    avatar.update({ state: undefined, ariaLabel: undefined })
    expect(avatar.state).toBe('idle')
    expect(avatar.canvas.getAttribute('aria-label')).toBe('Agent: Idle')
    expect(avatar.canvas.hasAttribute('aria-description')).toBe(false)
    avatar.destroy()
  })

  it('describes every state', () => {
    manualClock()
    const avatar = mount()
    const labels = STATE_IDS.map((state) => {
      avatar.update({ state })

      return avatar.canvas.getAttribute('aria-label')
    })

    expect(new Set(labels).size).toBe(STATE_IDS.length)
    avatar.destroy()
  })

  it('replaces values it does not know', () => {
    manualClock()
    const avatar = mount({ state: 'dancing' as never, progress: NaN, color: 'plaid' })
    avatar.level = NaN

    expect(avatar.state).toBe('idle')
    expect(avatar.level).toBeNull()
    avatar.level = 4
    expect(avatar.level).toBe(1)
    avatar.destroy()
  })

  it('changes shape and material and falls back to the default', () => {
    const clock = manualClock()
    const avatar = mount({ shape: 'triangle', material: 'clay' })
    const other = mount()
    vi.spyOn(avatar.canvas, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 300,
      height: 300,
    } as DOMRect)

    // The upper right shoulder belongs to a round body and lies beside a triangle.
    expect(avatar.contains(150, 190)).toBe(true)
    expect(avatar.contains(222, 140)).toBe(false)
    avatar.update({ shape: undefined, material: undefined })
    expect(avatar.contains(222, 140)).toBe(true)
    expect(avatar.outline).toBe(other.outline)

    for (const shape of SHAPE_IDS) {
      for (const material of MATERIAL_IDS) {
        avatar.update({ shape, material })
        frame(clock, 200)
      }
    }

    avatar.update({ shape: 'pyramid' as never, material: 'gold' as never })
    expect(avatar.outline).toBe(other.outline)
    avatar.destroy()
    other.destroy()
  })

  it('stops the animation loop with reduced motion', () => {
    const clock = manualClock()
    const avatar = mount({ motion: 'reduced', finish: 'flat' })
    frame(clock, 400)
    expect(animating(clock)).toBe(false)

    // A new state or shape dissolves in, even after a long pause, then the loop stops again.
    for (const [i, change] of [{ state: 'success' }, { shape: 'cloud' }, { material: 'jelly' }].entries()) {
      const before = paint.fills
      const start = (i + 1) * 1000
      avatar.update(change as Partial<AgentAvatarOptions>)
      expect(paint.fills).toBeGreaterThan(before)
      frame(clock, start)
      frame(clock, start + 300)
      expect(animating(clock)).toBe(true)
      frame(clock, start + 350)
      frame(clock, start + 400)
      expect(animating(clock)).toBe(false)
    }

    avatar.destroy()
  })

  it('tries to draw fur again later when nothing moves', () => {
    manualClock()
    const avatar = mount({ motion: 'reduced' })
    vi.advanceTimersByTime(5000)
    const before = paint.fills
    vi.advanceTimersByTime(600_000)
    expect(paint.fills).toBeGreaterThan(before)
    expect(vi.getTimerCount()).toBe(1)

    avatar.destroy()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('listens to the pointer only while following it', () => {
    manualClock()
    const listen = vi.spyOn(window, 'addEventListener')
    const detach = vi.spyOn(window, 'removeEventListener')
    const avatar = mount({ follow: false })
    expect(listen).not.toHaveBeenCalledWith('pointermove', expect.any(Function), expect.anything())

    avatar.update({ follow: true })
    expect(listen).toHaveBeenCalledWith('pointermove', expect.any(Function), expect.anything())

    avatar.destroy()
    expect(detach).toHaveBeenCalledWith('pointermove', expect.any(Function))
  })
})

describe('<agent-avatar>', () => {
  it('maps attributes to options and cleans up after removal', async () => {
    const clock = manualClock()
    defineAgentAvatar()
    defineAgentAvatar()
    document.body.innerHTML = '<agent-avatar state="thinking" size="64" follow="false"></agent-avatar>'
    const element = document.querySelector('agent-avatar') as AgentAvatarElement
    const canvas = element.querySelector('canvas')!
    expect(canvas.getAttribute('aria-label')).toBe('Agent: Thinking')
    expect(canvas.style.width).toBe('64px')

    element.setAttribute('state', 'success')
    element.setAttribute('shape', 'ghost')
    element.setAttribute('material', 'felt')
    expect(canvas.getAttribute('aria-label')).toBe('Agent: Done')
    expect(readAttributes(element)).toMatchObject({ shape: 'ghost', material: 'felt', size: 64 })
    element.level = 0.4
    expect(element.level).toBe(0.4)

    // Moving the element keeps the same avatar.
    const parent = document.createElement('section')
    document.body.append(parent)
    parent.append(element)
    await Promise.resolve()
    expect(element.querySelectorAll('canvas')).toHaveLength(1)
    expect(animating(clock)).toBe(true)

    element.remove()
    await Promise.resolve()
    expect(animating(clock)).toBe(false)
  })
})
