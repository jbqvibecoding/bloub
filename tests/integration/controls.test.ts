// @vitest-environment happy-dom
import { createElement, createRef, StrictMode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { createComponent, flush } from 'solid-js'
import { render } from '@solidjs/web'
import { flushSync as flushSvelte, mount, unmount } from 'svelte'
import { createApp, h, shallowRef } from 'vue'
import { expect, it, vi } from 'vitest'
import { BloubBot, spinLook } from '@meowsora/bloub'
import type { BloubBotProps, BloubBotRef } from '@meowsora/bloub'
import { BloubBot as ReactBot } from '@meowsora/bloub-react'
import { BloubBot as SolidBot } from '@meowsora/bloub-solid'
import { BloubBot as SvelteBot } from '@meowsora/bloub-svelte'
import { BloubBot as VueBot } from '@meowsora/bloub-vue'

type Options = Pick<
  BloubBotProps,
  'frozenAt' | 'onBlockChange' | 'onElapsedChange' | 'onStateChange' | 'gaze'
>

type Adapter = (
  target: HTMLElement,
  props: Options,
) => {
  bot: BloubBotRef
  dispose(): void | Promise<void>
}

const adapters: Record<string, Adapter> = {
  vanilla(target, props) {
    const bot = new BloubBot({ target, ...props })
    return { bot, dispose: bot.destroy }
  },

  react(target, props) {
    const ref = createRef<BloubBotRef>()
    const root = createRoot(target)
    flushSync(() =>
      root.render(createElement(StrictMode, null, createElement(ReactBot, { ...props, ref }))),
    )
    return { bot: ref.current!, dispose: () => root.unmount() }
  },

  vue(target, props) {
    const ref = shallowRef<BloubBotRef>()
    const app = createApp(() => h(VueBot, { ...props, ref }))
    app.mount(target)
    return { bot: ref.value!, dispose: () => app.unmount() }
  },

  solid(target, props) {
    let bot!: BloubBotRef
    const dispose = render(
      () =>
        createComponent(SolidBot, {
          ...props,
          ref(value) {
            bot = value
          },
        }),
      target,
    )
    flush()
    return {
      bot,
      dispose() {
        dispose()
        flush()
      },
    }
  },

  svelte(target, props) {
    const bot = mount(SvelteBot, { target, props })
    flushSvelte()
    return { bot, dispose: () => unmount(bot) }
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
