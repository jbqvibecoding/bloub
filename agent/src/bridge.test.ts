// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { connectHost, readMessage } from './bridge.js'
import { manualClock } from '../../tests/helpers/clock.js'
import type { HostWindow } from './bridge.js'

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
  delete host.webkit
  delete host.agentAvatarHost
  delete host.agentAvatarOptions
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

  for (const data of [
    null,
    7,
    '{',
    {},
    { type: 'update' },
    { type: 'update', options: null },
    { type: 'play', gesture: 'explode' },
  ]) {
    expect(readMessage(data)).toBeNull()
  }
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

  const sent = () => postMessage.mock.calls.map(([message]) => JSON.parse(message).type)
  point('pointerdown', 150, 200)
  point('pointermove', 152, 201)
  point('pointerup', 152, 201)
  expect(sent()).toEqual(['ready', 'tap'])

  point('pointerdown', 150, 200)
  point('pointermove', 170, 200)
  point('pointermove', 190, 200)
  point('pointerup', 190, 200)
  expect(sent()).toEqual(['ready', 'tap', 'drag'])

  // Presses on the transparent corners belong to whatever is behind the window.
  point('pointerdown', 5, 5)
  point('pointerup', 5, 5)
  expect(sent()).toEqual(['ready', 'tap', 'drag'])
})
