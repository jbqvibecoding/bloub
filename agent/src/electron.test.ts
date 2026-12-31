import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AgentCompanion, AgentTray } from './electron.js'
import { createFigure } from './figure.js'
import { touchArea } from './touch.js'
import type { AvatarMessage } from './bridge.js'

const system = vi.hoisted(() => ({
  cursor: { x: 0, y: 0 },
  folder: '',
  displays: [{ workArea: { x: 0, y: 25, width: 1440, height: 875 } }],
  windows: [] as FakeWindow[],
  trays: [] as { image: string; tip: string }[],
}))

/** A message from the page to a companion that waits for an answer. */
interface Question {
  returnValue?: unknown
}

interface FakeWindow {
  options: Record<string, unknown>
  bounds: { x: number; y: number; width: number; height: number }
  visible: boolean
  solid: boolean
  level: string | null
  sent: { type: string; [key: string]: unknown }[]
  receive: (event: null, message: AvatarMessage) => void
  ask: (event: Question) => void
  crash: () => void
  reloads: number
}

vi.mock('electron', () => {
  class BrowserWindow {
    destroyed = false
    fake: FakeWindow
    webContents

    constructor({ x, y, width, height, ...options }: FakeWindow['bounds'] & Record<string, unknown>) {
      const fake: FakeWindow = {
        options,
        bounds: { x, y, width, height },
        visible: false,
        solid: true,
        level: options.alwaysOnTop ? 'floating' : null,
        sent: [],
        receive: () => {},
        ask: () => {},
        crash: () => {},
        reloads: 0,
      }
      this.fake = fake
      system.windows.push(fake)
      this.webContents = {
        ipc: {
          on(channel: string, listener: never) {
            fake[channel === 'agent-avatar' ? 'receive' : 'ask'] = listener
          },
        },
        on: (_event: string, listener: () => void) => (fake.crash = listener),
        send: (_channel: string, message: FakeWindow['sent'][number]) => fake.sent.push(message),
        reload: () => fake.reloads++,
      }
    }

    on() {}

    async loadFile() {}

    isDestroyed() {
      return this.destroyed
    }

    setIgnoreMouseEvents(ignore: boolean) {
      this.fake.solid = !ignore
    }

    setAlwaysOnTop(flag: boolean, level = 'floating') {
      this.fake.level = flag ? level : null
    }

    getBounds() {
      return { ...this.fake.bounds }
    }

    setBounds(bounds: FakeWindow['bounds']) {
      this.fake.bounds = bounds
    }

    showInactive() {
      this.fake.visible = true
    }

    hide() {
      this.fake.visible = false
    }

    destroy() {
      this.destroyed = true
    }
  }

  class Tray {
    fake: { image: string; tip: string }

    constructor({ path }: { path: string }) {
      this.fake = { image: path, tip: '' }
      system.trays.push(this.fake)
    }

    setImage({ path }: { path: string }) {
      this.fake.image = path
    }

    setToolTip(tip: string) {
      this.fake.tip = tip
    }

    destroy() {}
  }

  return {
    BrowserWindow,
    Tray,
    app: {
      getPath: () => system.folder,
    },
    nativeImage: {
      createFromPath: (path: string) => ({ path, setTemplateImage() {} }),
    },
    screen: {
      getCursorScreenPoint: () => ({ ...system.cursor }),
      getAllDisplays: () => system.displays,
      getPrimaryDisplay: () => system.displays[0],
    },
  }
})

beforeEach(() => {
  vi.useFakeTimers()
  system.folder = mkdtempSync(join(tmpdir(), 'agent-avatar-'))
  system.cursor = { x: 0, y: 25 }
  system.windows.length = 0
  system.trays.length = 0
})

afterEach(() => {
  vi.useRealTimers()
  rmSync(system.folder, { recursive: true })
})

/** Show a companion of 200 pixels whose page has loaded. */
function open(options: Partial<ConstructorParameters<typeof AgentCompanion>[0]> = {}) {
  const companion = new AgentCompanion({ size: 200, ...options })
  const fake = system.windows.at(-1)!
  companion.show()
  fake.receive(null, { type: 'outline', points: touchArea(createFigure()).outline })
  fake.receive(null, { type: 'ready', states: [] })
  fake.sent.length = 0

  return { companion, fake }
}

/** Put the cursor somewhere on the screen and let the companion notice. */
function point(x: number, y: number) {
  system.cursor = { x, y }
  vi.advanceTimersByTime(50)
}

function readPlace() {
  return JSON.parse(readFileSync(join(system.folder, 'agent-companion.json'), 'utf8')) as unknown
}

it('appears in a corner once the avatar is drawn, with everything that changed meanwhile', () => {
  const companion = new AgentCompanion({ state: 'listening', size: 200 })
  const fake = system.windows[0]!
  companion.show()
  companion.level = 0.4
  companion.update({ state: 'working', progress: 0.5 })
  expect(fake.visible).toBe(false)
  expect(fake.sent).toEqual([])
  const question: Question = {}
  fake.ask(question)
  expect(question.returnValue).toEqual({ state: 'working', progress: 0.5 })

  fake.receive(null, { type: 'ready', states: [] })
  expect(fake.visible).toBe(true)
  expect(fake.bounds).toEqual({ x: 1216, y: 676, width: 200, height: 200 })
  expect(fake.sent.slice(0, 2)).toEqual([
    { type: 'update', options: { state: 'working', progress: 0.5 } },
    { type: 'level', value: 0.4 },
  ])
  companion.destroy()
  expect(vi.getTimerCount()).toBe(0)
})

it('stays on top, on Windows also in front of the taskbar', () => {
  const platform = vi.spyOn(process, 'platform', 'get')

  for (const [name, level] of [
    ['darwin', 'floating'],
    ['win32', 'pop-up-menu'],
  ] as const) {
    platform.mockReturnValue(name)
    const { companion, fake } = open()
    expect(fake.level).toBe(level)
    companion.destroy()
  }

  platform.mockRestore()
})

it('takes the pointer only over the character and follows it with the eyes', () => {
  const { companion, fake } = open()
  expect(fake.solid).toBe(false)

  point(1216 + 100, 676 + 130)
  expect(fake.solid).toBe(true)
  expect(fake.sent).toEqual([{ type: 'look', x: 100, y: 130 }])

  // The transparent corner belongs to the window behind.
  point(1216 + 10, 676 + 10)
  expect(fake.solid).toBe(false)

  companion.hide()
  expect(vi.getTimerCount()).toBe(0)
})

it('lets clicks through beside a character that its art style draws smaller', () => {
  const { companion, fake } = open()
  point(1216 + 170, 676 + 130)
  expect(fake.solid).toBe(true)

  companion.update({ artStyle: 'miniature' })
  const { outline } = touchArea(createFigure('round', 'fur', 'miniature'))
  fake.receive(null, { type: 'outline', points: outline })
  point(1216 + 171, 676 + 130)
  expect(fake.solid).toBe(false)
  point(1216 + 150, 676 + 110)
  expect(fake.solid).toBe(true)
  companion.destroy()
})

it('keeps the pressed point under the cursor and remembers where it was dropped', () => {
  const { companion, fake } = open()
  point(1316, 806)
  fake.receive(null, { type: 'press', x: 100, y: 130 })

  // The cursor is already further away when the message about the drag arrives.
  system.cursor = { x: 1286, y: 786 }
  fake.sent.length = 0
  fake.receive(null, { type: 'drag' })
  expect(fake.bounds).toEqual({ x: 1186, y: 656, width: 200, height: 200 })
  expect(fake.sent).toEqual([{ type: 'release' }, { type: 'carry', x: -30, y: -20 }])

  point(500, 400)
  expect(fake.bounds).toMatchObject({ x: 400, y: 270 })
  expect(fake.solid).toBe(true)
  fake.receive(null, { type: 'lift' })
  expect(readPlace()).toEqual({ x: 400, y: 270 })

  point(900, 400)
  expect(fake.bounds).toMatchObject({ x: 400, y: 270 })
  companion.destroy()

  expect(open().fake.bounds).toMatchObject({ x: 400, y: 270 })
})

it('returns to a corner when no display shows the stored place', () => {
  const file = join(system.folder, 'agent-companion.json')

  for (const text of ['{"x":3000,"y":100}', '{"x":null}', 'damaged']) {
    writeFileSync(file, text)
    const { companion, fake } = open()
    expect(fake.bounds).toMatchObject({ x: 1216, y: 676 })
    companion.destroy()
  }
})

it('reports taps and opens the menu', () => {
  const { companion, fake } = open()
  const popup = vi.fn()
  companion.onTap = vi.fn()
  companion.menu = { popup } as never
  fake.receive(null, { type: 'tap' })
  fake.receive(null, { type: 'menu' })
  expect(companion.onTap).toHaveBeenCalledOnce()
  expect(popup).toHaveBeenCalledWith({ window: companion.window })
  companion.destroy()
})

it('loads the page again after a crash and restores the state', () => {
  const { companion, fake } = open()
  companion.update({ state: 'asking' })
  fake.crash()
  fake.sent.length = 0
  companion.play('nod')
  vi.advanceTimersByTime(1000)
  expect(fake.reloads).toBe(1)
  expect(fake.sent).toEqual([])

  fake.receive(null, { type: 'ready', states: [] })
  expect(fake.sent[0]).toEqual({ type: 'update', options: { state: 'asking' } })
  companion.destroy()
})

it('shows the state in the tray with a localized description', () => {
  const tray = new AgentTray({
    state: 'thinking',
    labels: { working: '执行中' },
  })
  const fake = system.trays[0]!
  expect(fake.image).toMatch(/thinking\.\w+$/)
  expect(fake.tip).toBe('Thinking')

  tray.state = 'working'
  expect(tray.state).toBe('working')
  expect(fake.image).toMatch(/working\.\w+$/)
  expect(fake.tip).toBe('执行中')
  tray.destroy()
})
