// @vitest-environment happy-dom
import { createElement, createRef, StrictMode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { createComponent, createSignal, flush } from 'solid-js'
import { render } from '@solidjs/web'
import { flushSync as flushSvelte, mount, unmount } from 'svelte'
import { fromStore, writable } from 'svelte/store'
import { createApp, h, nextTick, shallowRef } from 'vue'
import { expect, it, vi } from 'vitest'
import { manualClock } from '../helpers/clock.js'
import { BloubBot, spinLook } from '@meowsora/bloub'
import type { BloubBotProps, BloubBotRef } from '@meowsora/bloub'
import { BloubBot as ReactBot } from '@meowsora/bloub-react'
import { BloubBot as SolidBot } from '@meowsora/bloub-solid'
import { BloubBot as SvelteBot } from '@meowsora/bloub-svelte'
import { BloubBot as VueBot } from '@meowsora/bloub-vue'

type Options = Pick<
  BloubBotProps,
  'playing' | 'frozenAt' | 'onBlockChange' | 'onElapsedChange' | 'onStateChange' | 'gaze'
>

type Adapter = (
  target: HTMLElement,
  props: Options,
) => {
  bot: BloubBotRef
  resume(): void | Promise<void>
  dispose(): void | Promise<void>
}

const adapters: Record<string, Adapter> = {
  vanilla(target, props) {
    const bot = new BloubBot({ target, ...props })
    return { bot, resume: () => bot.update({ frozenAt: undefined }), dispose: bot.destroy }
  },

  react(target, props) {
    const ref = createRef<BloubBotRef>()
    const root = createRoot(target)
    function draw(frozenAt: number | undefined) {
      flushSync(() =>
        root.render(createElement(StrictMode, null, createElement(ReactBot, { ...props, frozenAt, ref }))),
      )
    }

    draw(props.frozenAt)
    return { bot: ref.current!, resume: () => draw(undefined), dispose: () => root.unmount() }
  },

  vue(target, props) {
    const ref = shallowRef<BloubBotRef>()
    const time = shallowRef(props.frozenAt)
    const app = createApp(() => h(VueBot, { ...props, frozenAt: time.value, ref }))
    app.mount(target)
    return {
      bot: ref.value!,
      async resume() {
        time.value = undefined
        await nextTick()
      },
      dispose: () => app.unmount(),
    }
  },

  solid(target, props) {
    let bot!: BloubBotRef
    const [time, setTime] = createSignal(props.frozenAt)
    const dispose = render(
      () =>
        createComponent(SolidBot, {
          ...props,
          get frozenAt() {
            return time()
          },
          ref(value) {
            bot = value
          },
        }),
      target,
    )
    flush()
    return {
      bot,
      resume() {
        setTime(undefined)
        flush()
      },
      dispose() {
        dispose()
        flush()
      },
    }
  },

  svelte(target, props) {
    const time = fromStore(writable<number | undefined>(props.frozenAt))
    const bot = mount(SvelteBot, {
      target,
      props: {
        ...props,
        get frozenAt() {
          return time.current
        },
      },
    })
    flushSvelte()
    return {
      bot,
      resume() {
        time.current = undefined
        flushSvelte()
      },
      dispose: () => unmount(bot),
    }
  },
}

it.each(Object.entries(adapters))('ignores retained controls after %s unmounts', async (_, attach) => {
  const report = vi.fn()
  const gaze = vi.fn(spinLook)
  const { bot, dispose } = attach(document.createElement('div'), {
    frozenAt: 0,
    gaze,
    onBlockChange: report,
    onElapsedChange: report,
    onStateChange: report,
  })
  const { seek, renderAt } = bot

  try {
    seek(1, 0.25)
    expect(report.mock.calls).toEqual([[1], [0.25], ['thinking']])
    renderAt(0.5)
    expect(report).toHaveBeenLastCalledWith('idle')
  } finally {
    await dispose()
  }

  report.mockClear()
  gaze.mockClear()
  seek(0, 0.1)
  renderAt(3)
  expect(report).not.toHaveBeenCalled()
  expect(gaze).not.toHaveBeenCalled()
})

it.each(Object.entries(adapters))(
  'separates frozen playback selection and explicit drawing in %s',
  async (_, attach) => {
    const target = document.createElement('div')
    const report = vi.fn()
    const { bot, dispose } = attach(target, {
      frozenAt: 1,
      onStateChange: report,
    })

    try {
      expect(target.querySelectorAll('mask path[transform]')).toHaveLength(2)
      flushSync(() => bot.seek(1))
      flush()
      flushSvelte()
      await Promise.resolve()

      expect(report).toHaveBeenLastCalledWith('thinking')
      expect(target.querySelectorAll('mask path[transform]')).toHaveLength(2)

      flushSync(() => bot.renderAt(3.4))
      flush()
      flushSvelte()
      await Promise.resolve()

      expect(target.querySelectorAll('mask path[transform]')).toHaveLength(0)
      expect(target.querySelectorAll('circle')).toHaveLength(2)
    } finally {
      await dispose()
    }
  },
)

it.each(Object.entries(adapters))(
  'resumes %s at the selected offset after previewing a different block',
  async (_, attach) => {
    const clock = manualClock()
    const elapsed = vi.fn()
    const state = vi.fn()
    const { bot, resume, dispose } = attach(document.createElement('div'), {
      frozenAt: 1,
      playing: true,
      onElapsedChange: elapsed,
      onStateChange: state,
    })

    try {
      bot.seek(1, 0.5)
      expect(state).toHaveBeenLastCalledWith('thinking')
      bot.renderAt(0.1)
      expect(state).toHaveBeenLastCalledWith('idle')
      expect(clock.running).toBe(false)
      elapsed.mockClear()
      await resume()
      clock.tick(2)
      expect(elapsed.mock.calls[0]).toEqual([0.5])
      expect(elapsed.mock.calls[1]?.[0]).toBeCloseTo(0.52)
    } finally {
      await dispose()
    }

    expect(clock.running).toBe(false)
  },
)
