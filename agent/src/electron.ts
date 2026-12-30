import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { BrowserWindow, Tray, app, nativeImage, screen } from 'electron'
import { STATES } from './states.js'
import type { Menu, Point } from 'electron'
import type { AvatarMessage, HostMessage, HostOptions } from './bridge.js'
import type { Gesture } from './rig.js'
import type { AgentState } from './states.js'

/** Appearance and state of a companion. The window decides its size. */
type CompanionAvatarOptions = Omit<HostOptions, 'size'>

interface AgentCompanionOptions extends CompanionAvatarOptions {
  /** Width and height of the window in device-independent pixels. Defaults to 160. */
  size?: number
  /**
   * Name of the file in the app's data folder that stores the position. Use a different one for
   * each companion. Defaults to `agent-companion`.
   */
  name?: string
}

interface AgentTrayOptions {
  /** What the agent is doing. Defaults to `idle`. */
  state?: AgentState
  /** Tooltips by state. Defaults to English descriptions. */
  labels?: Partial<Record<AgentState, string>>
}

/** Milliseconds between two looks at the cursor when it is near or drags the window, and otherwise. */
const NEAR = 16
const FAR = 40

/** Distance from the edges of the screen at first, in device-independent pixels. */
const MARGIN = 24

const ASSETS = import.meta.dirname

/** Whether a point lies inside an outline of pairs of x and y. */
function surrounds(outline: readonly number[], x: number, y: number): boolean {
  let isInside = false

  for (let i = 0; i < outline.length; i += 2) {
    const [ax, ay] = [outline.at(i - 2)!, outline.at(i - 1)!]
    const [bx, by] = [outline[i]!, outline[i + 1]!]

    if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) {
      isInside = !isInside
    }
  }

  return isInside
}

/**
 * Floats the avatar above other windows. People can drag it anywhere, and its place survives a
 * restart. The eyes follow the cursor across the whole screen, and clicks beside the body reach the
 * window behind it.
 *
 * Create it in the main process once the app is ready.
 *
 * ```js
 * const companion = new AgentCompanion({ state: 'idle' })
 * companion.show()
 * companion.update({ state: 'working', progress: 0.4 })
 * ```
 */
class AgentCompanion {
  /** The window around the avatar. */
  readonly window: BrowserWindow

  /** Called after a click or tap on the character. */
  onTap: (() => void) | null = null

  /** Shown after a secondary click on the character. */
  menu: Menu | null = null

  #options: CompanionAvatarOptions
  #size: number
  #file: string
  #level: number | null = null
  #ready = false
  #shown = false
  #timer: ReturnType<typeof setTimeout> | null = null
  #cursor: Point | null = null

  /** Edge of the character in shares of the window. Empty until the page has loaded. */
  #outline: readonly number[] = []
  #solid = false

  /** Where the character is held, measured from the corner of the window. */
  #grip: Point | null = null
  #dragging = false

  constructor({ size = 160, name = 'agent-companion', ...options }: AgentCompanionOptions = {}) {
    this.#options = options
    this.#size = size
    this.#file = join(app.getPath('userData'), `${name}.json`)
    this.window = new BrowserWindow({
      ...this.#place(),
      width: size,
      height: size,
      show: false,
      frame: false,
      transparent: true,
      hasShadow: false,
      resizable: false,
      fullscreenable: false,
      alwaysOnTop: true,

      // Stay out of the taskbar and the window switcher, and float over full-screen apps on macOS.
      type: process.platform === 'darwin' ? 'panel' : 'toolbar',
      skipTaskbar: true,

      // Keep the keyboard focus where the user is typing.
      focusable: false,
      acceptFirstMouse: true,
      webPreferences: {
        // Chromium shares the zoom level between local pages, so keep away from those of the app.
        partition: 'agent-avatar',
        preload: join(ASSETS, 'electron-preload.cjs'),
      },
    })
    this.window.setIgnoreMouseEvents(true)
    this.window.on('closed', () => this.#rest())

    if (process.platform === 'win32') {
      // The default level puts the window right behind the taskbar. When a full-screen app has sent
      // the taskbar to the back, the companion would go there as well and never return.
      this.window.setAlwaysOnTop(true, 'pop-up-menu')
    }

    const { webContents } = this.window
    webContents.ipc.on('agent-avatar-options', (event) => {
      event.returnValue = this.#options
    })
    webContents.ipc.on('agent-avatar', (_event, message: AvatarMessage) => this.#receive(message))
    webContents.on('render-process-gone', () => {
      this.#ready = false
      this.#rest()

      // Wait a moment, in case the whole system is short of memory.
      setTimeout(() => {
        if (!this.window.isDestroyed()) {
          webContents.reload()
        }
      }, 1000)
    })
    this.window.loadFile(join(ASSETS, 'agent-avatar.html')).catch((error: unknown) => {
      // Closing the window while it loads is no error.
      if (!this.window.isDestroyed()) {
        console.error(error)
      }
    })
  }

  /**
   * Loudness of the microphone or the voice, from 0 to 1. Set it as often as you like while
   * `listening` or `speaking`. `null` imitates a voice.
   */
  get level(): number | null {
    return this.#level
  }

  set level(value: number | null) {
    this.#level = value
    this.#send({ type: 'level', value })
  }

  /** Change some options. Omitted ones keep their value, and `undefined` restores the default. */
  update(options: CompanionAvatarOptions) {
    Object.assign(this.#options, options)
    this.#send({ type: 'update', options })
  }

  /** Play a short reaction over the current state. */
  play(gesture: Gesture) {
    this.#send({ type: 'play', gesture })
  }

  /** Show the companion without taking the focus. It appears once the avatar is drawn. */
  show() {
    this.#shown = true

    if (this.#ready) {
      this.#appear()
    }
  }

  hide() {
    this.#shown = false
    this.#rest()
    this.window.hide()
  }

  /** Close the window for good. */
  destroy() {
    this.#rest()
    this.window.destroy()
  }

  #appear() {
    // The display may have gone since the last time.
    this.#moveTo(this.#place())
    this.window.showInactive()
    this.#cursor = null
    this.#watch()
  }

  #rest() {
    if (this.#timer) {
      clearTimeout(this.#timer)
    }

    this.#timer = null
    this.#grip = null
    this.#dragging = false
  }

  #send(message: HostMessage) {
    if (this.#ready && !this.window.isDestroyed()) {
      this.window.webContents.send('agent-avatar', message)
    }
  }

  #receive(message: AvatarMessage) {
    if (message.type === 'ready') {
      // Repeat what changed while the page was loading.
      this.#ready = true
      this.#send({ type: 'update', options: this.#options })
      this.#send({ type: 'level', value: this.#level })

      if (this.#shown) {
        this.#appear()
      }
    } else if (message.type === 'outline') {
      this.#outline = message.points
    } else if (message.type === 'press') {
      this.#grip = {
        x: message.x,
        y: message.y,
      }
    } else if (message.type === 'drag') {
      this.#dragging = true
      this.#send({ type: 'release' })
      this.#watch()
    } else if (message.type === 'lift') {
      if (this.#dragging) {
        this.#save()
      }

      this.#grip = null
      this.#dragging = false
    } else if (message.type === 'tap') {
      this.onTap?.()
    } else if (message.type === 'menu') {
      this.menu?.popup({ window: this.window })
    }
  }

  /** Follow the cursor. Asking for its position works over other apps and needs no permission. */
  #watch() {
    if (this.#timer) {
      clearTimeout(this.#timer)
    }

    const cursor = screen.getCursorScreenPoint()
    const { x, y } = this.window.getBounds()
    const point = {
      x: cursor.x - x,
      y: cursor.y - y,
    }
    const distance = Math.hypot(point.x - this.#size / 2, point.y - this.#size / 2)

    if (cursor.x !== this.#cursor?.x || cursor.y !== this.#cursor.y) {
      this.#cursor = cursor
      this.#follow(cursor, point)
    }

    this.#timer = setTimeout(() => this.#watch(), this.#dragging || distance < this.#size * 2 ? NEAR : FAR)
  }

  #follow(cursor: Point, point: Point) {
    if (this.#grip && this.#dragging) {
      const before = this.window.getBounds()
      const x = Math.round(cursor.x - this.#grip.x)
      const y = Math.round(cursor.y - this.#grip.y)
      this.#moveTo({ x, y })
      this.#send({ type: 'carry', x: x - before.x, y: y - before.y })

      return
    }

    // A press that slides off the body still belongs to the character.
    if (!this.#grip) {
      const solid = surrounds(this.#outline, point.x / this.#size, point.y / this.#size)

      if (solid !== this.#solid) {
        this.#solid = solid
        this.window.setIgnoreMouseEvents(!solid)
      }
    }

    this.#send({ type: 'look', ...point })
  }

  /** Repeating the size keeps Windows from growing the window at fractional scales. */
  #moveTo({ x, y }: Point) {
    this.window.setBounds({ x, y, width: this.#size, height: this.#size })
  }

  /** The stored position if a display still shows it, or a corner of the main one. */
  #place(): Point {
    const size = this.#size

    try {
      const { x, y } = JSON.parse(readFileSync(this.#file, 'utf8')) as Point
      const isVisible = screen.getAllDisplays().some(({ workArea: area }) => {
        const right = x + size / 2 - area.x
        const down = y + size / 2 - area.y

        return right > 0 && right < area.width && down > 0 && down < area.height
      })

      if (isVisible) {
        return { x, y }
      }
    } catch {
      // Nothing has been stored yet, or the file is damaged.
    }

    const { workArea } = screen.getPrimaryDisplay()

    return {
      x: workArea.x + workArea.width - size - MARGIN,
      y: workArea.y + workArea.height - size - MARGIN,
    }
  }

  #save() {
    const { x, y } = this.window.getBounds()

    try {
      writeFileSync(this.#file, JSON.stringify({ x, y }))
    } catch (error) {
      // The companion still works. It only forgets its place.
      console.warn(error)
    }
  }
}

function loadTrayImage(state: AgentState) {
  if (process.platform === 'win32') {
    return nativeImage.createFromPath(join(ASSETS, `tray/tray-${state}.ico`))
  }

  // macOS recolors template images for light, dark and tinted menu bars.
  const image = nativeImage.createFromPath(join(ASSETS, `tray/menubar-${state}.png`))
  image.setTemplateImage(true)

  return image
}

/** Shows the agent's state in the macOS menu bar or the Windows notification area. */
class AgentTray {
  /** Add a menu or click handlers here. */
  readonly tray: Tray
  #state: AgentState
  #labels: Partial<Record<AgentState, string>>

  constructor({ state = 'idle', labels = {} }: AgentTrayOptions = {}) {
    this.tray = new Tray(loadTrayImage(state))
    this.#labels = labels
    this.#state = state
    this.state = state
  }

  /** What the agent is doing. */
  get state(): AgentState {
    return this.#state
  }

  set state(state: AgentState) {
    this.#state = state
    this.tray.setImage(loadTrayImage(state))
    this.tray.setToolTip(this.#labels[state] ?? STATES[state].label)
  }

  destroy() {
    this.tray.destroy()
  }
}

export { AgentCompanion, AgentTray }
export type { AgentCompanionOptions, AgentTrayOptions, CompanionAvatarOptions }
