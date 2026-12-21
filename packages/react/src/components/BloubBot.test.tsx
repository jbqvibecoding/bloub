// @vitest-environment happy-dom
import { StrictMode, useState } from 'react'
import type { ReactNode, RefObject } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { BloubBot } from './BloubBot.js'
import type { BloubBotRef } from './BloubBot.js'
import { defaultCycle, BotEngine } from '@meowsora/bloub-core'
import type { BotFrame, StateId } from '@meowsora/bloub-core'
import { manualClock } from '../../../../tests/helpers/clock.js'

function mount() {
  const host = document.createElement('div')
  const root = createRoot(host)
  onTestFinished(() => root.unmount())

  function render(node: ReactNode) {
    flushSync(() => root.render(node))
  }

  return { host, render }
}

function botRef(): RefObject<BloubBotRef | null> {
  return { current: null }
}

describe('BloubBot React', () => {
  it('exposes the mounted SVG and cleans up the callback ref', () => {
    const { host, render } = mount()
    const cleanup = vi.fn()
    const ref = vi.fn((_bot: BloubBotRef | null) => cleanup)

    render(<BloubBot frozenAt={0} ref={ref} />)
    expect(ref.mock.calls[0]![0]?.svg).toBe(host.querySelector('svg'))
    expect(host.querySelector('mask path')?.getAttribute('d')).toBeTruthy()
    expect(cleanup).not.toHaveBeenCalled()
    render(null)
    expect(cleanup).toHaveBeenCalledOnce()
  })

  it('updates the default SVG mask as playback advances', () => {
    const clock = manualClock()
    const { host, render } = mount()
    const engine = new BotEngine(100, 'thinking')

    render(<BloubBot state="thinking" />)
    flushSync(() => clock.advance(0))
    expect(host.querySelector('mask path')?.getAttribute('d')).toBe(engine.sample(0).bodyPath)

    flushSync(() => clock.advance(50))
    expect(host.querySelector('mask path')?.getAttribute('d')).toBe(engine.sample(0.05).bodyPath)
  })

  it('keeps a controlled seek offset when React echoes the block back', () => {
    const bot = botRef()
    const elapsed = vi.fn()
    const cycle = defaultCycle().blocks

    function Player() {
      const [block, setBlock] = useState(0)
      const [state, setState] = useState(cycle[0]!.state)

      return (
        <BloubBot
          ref={bot}
          cycle={cycle}
          block={block}
          state={state}
          onBlockChange={setBlock}
          onStateChange={setState}
          onElapsedChange={elapsed}
        />
      )
    }

    mount().render(<Player />)
    elapsed.mockClear()
    flushSync(() => bot.current!.seek(2, 0.37))
    expect(elapsed.mock.calls).toEqual([[0.37]])
  })

  it('only observes live avatars and cleans up a Strict Mode remount', () => {
    const clock = manualClock()
    const watched = new Set<Element>()

    vi.stubGlobal(
      'IntersectionObserver',
      class {
        element?: Element

        observe(element: Element) {
          this.element = element
          watched.add(element)
        }

        disconnect() {
          if (this.element) {
            watched.delete(this.element)
          }
        }
      },
    )

    const bot = botRef()
    const { render } = mount()

    function update(frozenAt?: number) {
      render(
        <StrictMode>
          <BloubBot ref={bot} frozenAt={frozenAt} />
        </StrictMode>,
      )
    }

    update(1)
    const svg = bot.current!.svg
    expect(watched.size).toBe(0)
    expect(clock.running).toBe(false)
    update()
    expect(watched).toEqual(new Set([svg]))
    expect(clock.running).toBe(true)
    update(2)
    expect(bot.current!.svg).toBe(svg)
    expect(watched.size).toBe(0)
    expect(clock.running).toBe(false)
    update()
    render(null)
    expect(watched.size).toBe(0)
    expect(clock.running).toBe(false)
    expect(bot.current).toBeNull()
  })
})

it('keeps a manually sampled frame when a controlled parent echoes its state', () => {
  const ref = botRef()
  let time = 0
  let frame: BotFrame | undefined

  function Preview({ at }: { at: number }) {
    const [state, setState] = useState<StateId>('idle')

    return (
      <BloubBot
        ref={ref}
        frozenAt={at}
        state={state}
        onStateChange={setState}
        layer={(ctx) => {
          time = ctx.time()
          frame = ctx.frame()
          return null
        }}
      />
    )
  }

  const { render } = mount()
  render(<Preview at={0} />)
  flushSync(() => ref.current!.renderAt(3))
  expect(time).toBe(3)
  render(<Preview at={1} />)
  expect(frame).toEqual(new BotEngine(100, 'thinking').sample(1))
})
