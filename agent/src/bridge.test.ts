// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { connectHost, connectPad, connectPicker, readMessage } from './bridge.js'
import { createDoodlePad } from './pad.js'
import { manualClock } from '../../tests/helpers/clock.js'
import type { HostWindow } from './bridge.js'

vi.mock('./pad.js', () => ({
  createDoodlePad: vi.fn(() => ({ update: vi.fn(), destroy: vi.fn() })),
}))

beforeEach(() => {
  manualClock()
  vi.stubGlobal('Path2D', class {})
  const context = new Proxy(
    {},
    {
      get: (_, name) => (name === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}),
      set: () => true,
    },
  )
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((type: string) =>
    type === '2d' ? context : null) as never)
})

afterEach(() => {
  const host = window as HostWindow
  host.agentAvatar?.destroy()
  host.agentStylePicker?.destroy()
  host.agentDoodlePad?.destroy()
  delete host.webkit
  delete host.agentAvatarHost
  delete host.agentAvatarOptions
  delete host.agentStylePickerOptions
  delete host.agentDoodlePadOptions
  document.body.replaceChildren()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('reads objects and JSON text, and ignores anything malformed', () => {
  expect(readMessage({ type: 'update', options: { state: 'working' } })).toEqual({
    type: 'update',
    options: { state: 'working' },
  })
  expect(readMessage('{"type":"level","value":0.5}')).toEqual({ type: 'level', value: 0.5 })
  expect(readMessage({ type: 'play', gesture: 'nod' })).toEqual({ type: 'play', gesture: 'nod' })
  expect(readMessage({ type: 'look', x: -40, y: 900 })).toEqual({ type: 'look', x: -40, y: 900 })
  expect(readMessage({ type: 'release', extra: 1 })).toEqual({ type: 'release' })

  for (const data of [
    null,
    7,
    '{',
    {},
    { type: 'update' },
    { type: 'update', options: null },
    { type: 'play', gesture: 'explode' },
    { type: 'look', x: 1 },
    { type: 'carry', x: '1', y: NaN },
  ]) {
    expect(readMessage(data)).toBeNull()
  }
})

it('restores defaults for null, which stands for undefined in JSON', () => {
  const host = window as HostWindow
  host.agentAvatarOptions = JSON.parse('{"state":"working","progress":0.5,"color":null,"ariaLabel":null}')
  const bridge = connectHost(document.body, host)
  const canvas = document.querySelector('canvas')!
  expect(canvas.getAttribute('aria-label')).toBe('Agent: Working')
  expect(canvas.getAttribute('aria-description')).toBe('50%')

  bridge.update(JSON.parse('{"state":null,"progress":null}'))
  expect(canvas.getAttribute('aria-label')).toBe('Agent: Idle')
})

it('talks to a WebKit host', () => {
  const host = window as HostWindow
  const postMessage = vi.fn()
  host.webkit = { messageHandlers: { agentAvatar: { postMessage } } }
  host.agentAvatarOptions = { state: 'listening' }
  const bridge = connectHost(document.body, host)
  const canvas = document.querySelector('canvas')!
  expect(postMessage).toHaveBeenCalledWith(expect.objectContaining({ type: 'ready' }))
  expect(canvas.getAttribute('aria-label')).toBe('Agent: Listening')

  bridge.update({ state: 'asking' })
  expect(canvas.getAttribute('aria-label')).toBe('Agent: Needs you')
  bridge.destroy()
  expect(host.agentAvatar).toBeUndefined()
})

it('prefers the channel of a framework to the general one of WebView2', () => {
  const host = window as HostWindow
  const webview = {
    postMessage: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }
  const ReactNativeWebView = { postMessage: vi.fn() }
  vi.stubGlobal('chrome', { webview })
  connectHost(document.body, host).destroy()
  expect(webview.postMessage).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'ready' }))
  webview.postMessage.mockClear()

  vi.stubGlobal('ReactNativeWebView', ReactNativeWebView)
  connectHost(document.body, host).destroy()
  expect(webview.postMessage).not.toHaveBeenCalled()
  expect(JSON.parse(ReactNativeWebView.postMessage.mock.lastCall![0])).toMatchObject({ type: 'ready' })
})

it('tells the host which area reacts to clicks', () => {
  const host = window as HostWindow
  const postMessage = vi.fn()
  host.webkit = { messageHandlers: { agentAvatar: { postMessage } } }
  host.agentAvatarOptions = { shape: 'triangle' }
  const bridge = connectHost(document.body, host)

  function sent() {
    const messages = postMessage.mock.calls.map(([message]) => message)
    postMessage.mockClear()

    return messages
  }

  // The outline is there before the host shows the avatar.
  const [first, second] = sent()
  expect(first).toMatchObject({ type: 'outline' })
  expect(first.points).toHaveLength(144)
  expect(second).toMatchObject({ type: 'ready' })

  bridge.update({ state: 'working', color: 'coral' })
  expect(sent()).toEqual([])
  bridge.update({ shape: 'capsule' })
  bridge.update({ shape: 'capsule' })
  const [next, ...others] = sent()
  expect(next).toMatchObject({ type: 'outline' })
  expect(next.points).not.toEqual(first.points)
  expect(others).toEqual([])
  bridge.update({ material: 'clay' })
  expect(sent()).toHaveLength(1)
  bridge.update({ artStyle: 'miniature' })
  expect(sent()).toHaveLength(1)
})

it('tells a tap from a drag', () => {
  const host = window as HostWindow
  const postMessage = vi.fn()
  host.agentAvatarHost = { postMessage }
  connectHost(document.body, host)
  const canvas = document.querySelector('canvas')!
  canvas.setPointerCapture = vi.fn()
  vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width: 300,
    height: 300,
  } as DOMRect)

  function point(type: string, x: number, y: number) {
    canvas.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, button: 0 }))
  }

  function sent() {
    const types = postMessage.mock.calls.map(([message]) => JSON.parse(message).type)
    postMessage.mockClear()

    return types
  }

  expect(sent()).toEqual(['outline', 'ready'])
  point('pointerdown', 150, 200)
  expect(JSON.parse(postMessage.mock.lastCall![0])).toEqual({ type: 'press', x: 150, y: 200 })
  point('pointermove', 152, 201)
  point('pointerup', 152, 201)
  expect(sent()).toEqual(['press', 'tap', 'lift'])

  point('pointerdown', 150, 200)
  point('pointermove', 170, 200)
  point('pointermove', 190, 200)
  expect(sent()).toEqual(['press', 'drag'])
  point('pointerup', 190, 200)
  expect(sent()).toEqual(['lift'])

  // A window that moves itself ends the press, so the later release is not a tap.
  point('pointerdown', 150, 200)
  host.agentAvatar!.release()
  point('pointerup', 150, 200)
  expect(sent()).toEqual(['press', 'lift'])

  // The app shows its own menu in place of the browser's.
  const click = new MouseEvent('contextmenu', {
    clientX: 150,
    clientY: 200,
    bubbles: true,
    cancelable: true,
  })
  canvas.dispatchEvent(click)
  expect(click.defaultPrevented).toBe(true)
  expect(sent()).toEqual(['menu'])

  // Presses on the transparent corners belong to whatever is behind the window.
  point('pointerdown', 5, 5)
  point('pointerup', 5, 5)
  expect(sent()).toEqual([])
})

it('shows the list of art styles and reports each choice', () => {
  const host = window as HostWindow
  const postMessage = vi.fn()
  host.agentAvatarHost = { postMessage }
  host.agentStylePickerOptions = JSON.parse(
    '{"artStyle":"sumi","shape":null,"color":null,"labels":null,"theme":"dark"}',
  )
  const target = document.createElement('div')
  document.body.append(target)
  const bridge = connectPicker(target, host)
  const { shadowRoot } = target.firstElementChild!
  const sent = () => postMessage.mock.calls.map(([message]) => JSON.parse(message))
  const card = (id: string) => shadowRoot!.querySelector<HTMLElement>(`[data-id="${id}"]`)!
  expect(sent()).toEqual([{ type: 'ready' }])
  expect(target.dataset['theme']).toBe('dark')
  expect(card('sumi').getAttribute('aria-selected')).toBe('true')

  card('knit').click()
  expect(sent()[1]).toEqual({ type: 'pick', artStyle: 'knit' })

  // The app can change its mind, and only messages with a theme change the theme.
  bridge.update(JSON.parse('{"artStyle":"glass","labels":{"names":{"glass":"Vitrail"}}}'))
  expect(card('glass').getAttribute('aria-selected')).toBe('true')
  expect(card('glass').textContent).toBe('Vitrail')
  expect(target.dataset['theme']).toBe('dark')
  const data = { type: 'update', options: { artStyle: null, theme: null } }
  window.dispatchEvent(new MessageEvent('message', { data }))
  expect(card('original').getAttribute('aria-selected')).toBe('true')
  expect(target.dataset['theme']).toBe('')
  expect(sent()).toHaveLength(2)

  for (const [element, blocked] of [
    [card('knit'), true],
    [shadowRoot!.querySelector('input')!, false],
  ] as const) {
    const click = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, composed: true })
    element.dispatchEvent(click)
    expect(click.defaultPrevented).toBe(blocked)
  }

  bridge.destroy()
  expect(host.agentStylePicker).toBeUndefined()
  expect(target.children).toHaveLength(0)
})

it('shows the drawing pad and passes on what people make', async () => {
  const host = window as HostWindow
  const postMessage = vi.fn()
  host.agentAvatarHost = { postMessage }
  host.agentDoodlePadOptions = JSON.parse('{"doodle":"bABC","artStyle":null,"theme":"dark","save":true}')
  const target = document.createElement('div')
  const bridge = connectPad(target, host)
  const sent = () => postMessage.mock.calls.map(([message]) => JSON.parse(message))
  const [options] = vi.mocked(createDoodlePad).mock.lastCall!
  const { update, destroy } = vi.mocked(createDoodlePad).mock.results.at(-1)!.value
  expect(options).toMatchObject({ target, doodle: 'bABC', artStyle: undefined })
  expect(options).not.toHaveProperty('theme')
  expect(target.dataset['theme']).toBe('dark')

  options.onChange!('bDEF')
  options.onSave!('bDEF')
  options.onChange!(undefined)
  options.onFile!(new File([new Uint8Array([0, 250, 3])], 'my-bot.mp4', { type: 'video/mp4' }))
  await vi.waitFor(() => expect(sent()).toHaveLength(5))
  expect(sent()).toEqual([
    { type: 'ready' },
    { type: 'change', doodle: 'bDEF' },
    { type: 'save', doodle: 'bDEF' },
    { type: 'change', doodle: null },
    { type: 'file', name: 'my-bot.mp4', mime: 'video/mp4', data: 'APoD' },
  ])

  // Only messages about the button or the theme change them.
  bridge.update(JSON.parse('{"doodle":null}'))
  expect(update.mock.lastCall).toStrictEqual([{ doodle: undefined }])
  window.dispatchEvent(new MessageEvent('message', { data: { type: 'update', options: { save: false } } }))
  expect(update.mock.lastCall).toStrictEqual([{ onSave: undefined }])
  expect(target.dataset['theme']).toBe('dark')

  bridge.destroy()
  expect(destroy).toHaveBeenCalledOnce()
  expect(host.agentDoodlePad).toBeUndefined()
})
