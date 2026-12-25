import './style.css'
import { AgentAvatar, COATS, COAT_IDS, STATE_IDS } from '../src/index.js'
import { createPalette } from '../src/coats.js'
import { drawFlat, flatSvg, framePeek } from '../src/flat.js'
import { Rig } from '../src/rig.js'
import { COAT_NAMES, STATES, TEXT, describe } from './labels.js'
import type { AgentAvatarOptions, AgentState, CoatId, Gesture } from '../src/index.js'

interface Demo {
  state: AgentState
  progress: number | null
  level: number | null
  coat: CoatId
}

/** One part of the sample task. */
interface Step {
  state: AgentState
  /** Length of the step. Without it, the task waits for an answer. */
  seconds?: number
  /** Progress at the start and at the end. */
  progress?: readonly [number, number]
}

const TASK: readonly Step[] = [
  { state: 'listening', seconds: 3 },
  { state: 'thinking', seconds: 2.4 },
  { state: 'working', seconds: 3.6, progress: [0, 0.6] },
  { state: 'asking' },
  { state: 'working', seconds: 2.6, progress: [0.6, 1] },
  { state: 'success', seconds: 2.6 },
  { state: 'speaking', seconds: 3.4 },
]

const DECLINED: readonly Step[] = [{ state: 'failed', seconds: 3.4 }]

/** States that send a notification while the app is in the background. */
const NOTICES: ReadonlySet<AgentState> = new Set(['asking', 'notify', 'success', 'failed'])

const SIZES = [160, 96, 64, 40, 24, 18]

/** App icons by the width at which they are shown. */
const ICONS = [
  [128, new URL('../icons/AppIcon.appiconset/mac-256.png', import.meta.url).href],
  [64, new URL('../icons/AppIcon.appiconset/mac-128.png', import.meta.url).href],
  [32, new URL('../icons/AppIcon.appiconset/mac-64.png', import.meta.url).href],
  [16, new URL('../icons/AppIcon.appiconset/mac-32.png', import.meta.url).href],
] as const

/** Both layers of the Android icon. The launcher cuts them to the shape it wants. */
const LAUNCHER_ICON = [
  new URL('../native/android/src/main/res/drawable-nodpi/agent_launcher_foreground.webp', import.meta.url),
  new URL('../native/android/src/main/res/drawable-nodpi/agent_launcher_background.webp', import.meta.url),
]

const demo: Demo = {
  state: 'idle',
  progress: null,
  level: null,
  coat: 'blue',
}

const avatars: AgentAvatar[] = []

/** Functions that redraw the parts of the page around the avatars. */
const views: (() => void)[] = []

function get<T extends HTMLElement>(id: string) {
  return document.getElementById(id) as T
}

function create<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const element = document.createElement(tag)
  element.className = className
  element.textContent = text

  return element
}

function mount(target: Element, options: Partial<AgentAvatarOptions> = {}) {
  const avatar = new AgentAvatar({
    target,
    color: demo.coat,
    ...options,
  })
  avatars.push(avatar)

  return avatar
}

/** Draw the still icon of a state as the menu bar and the tray show it. */
function drawIcon(state: AgentState, mono: boolean, size: number) {
  const { pose } = new Rig({
    state,
    progress: state === 'working' ? 0.7 : null,
    level: null,
    look: null,
    press: null,
    reduced: true,
    optics: {
      eyes: 1.4,
      wires: 1.3,
      peek: 1,
    },
  })
  const shapes = drawFlat(pose, createPalette(COATS[demo.coat]), mono ? { mono: 'currentColor' } : {})

  return flatSvg(shapes, framePeek(pose.figure), size)
}

function show(change: Partial<Demo>) {
  Object.assign(demo, change)

  for (const avatar of avatars) {
    avatar.update({
      state: demo.state,
      progress: demo.progress,
      color: demo.coat,
      ariaLabel: describe(demo.state),
    })
    avatar.level = demo.level
  }

  for (const view of views) {
    view()
  }
}

/** Change the loudness alone. It moves too often to redraw the page with it. */
function speak(level: number | null) {
  demo.level = level

  for (const avatar of avatars) {
    avatar.level = level
  }
}

// Sample task

let steps: Step[] = []
let stepStart = 0
let stepFrame = 0

function runStep() {
  const step = steps[0]
  stepStart = 0

  if (step) {
    show({
      state: step.state,
      progress: step.progress?.[0] ?? null,
      level: null,
    })
  }
}

function advance(ms: number) {
  const step = steps[0]
  stepFrame = 0

  if (!step) {
    return
  }

  stepStart ||= ms
  const time = (ms - stepStart) / 1000

  if (step.seconds !== undefined) {
    const share = Math.min(1, time / step.seconds)

    if (step.progress) {
      const [from, to] = step.progress

      // Real tools report progress in uneven jumps.
      const value = Math.round((from + (to - from) * share) * 12) / 12
      const next = share === 1 ? to : Math.min(value, to)

      if (next !== demo.progress) {
        show({ progress: next })
      }
    } else if (step.state === 'listening') {
      const phrase = Math.max(0, Math.sin(time * 2.1 + 0.4)) ** 0.5
      speak(phrase * (0.55 + 0.45 * Math.sin(time * 23) * Math.sin(time * 7.3)))
    }

    if (share === 1) {
      steps.shift()
      runStep()
    }
  }

  if (steps.length > 0) {
    stepFrame = requestAnimationFrame(advance)
  } else {
    rest()
  }
}

function startTask(next: readonly Step[]) {
  cancelAnimationFrame(stepFrame)
  steps = [...next]
  runStep()
  stepFrame = requestAnimationFrame(advance)
}

function stopTask() {
  cancelAnimationFrame(stepFrame)
  steps = []
  speak(null)

  for (const view of views) {
    view()
  }
}

function rest() {
  stopTask()
  show({
    state: 'idle',
    progress: null,
  })
}

/** Continue or cancel after the question. It also works outside of the sample task. */
function answer(allowed: boolean) {
  startTask(allowed ? TASK.slice(TASK.findIndex(({ state }) => state === 'asking') + 1) : DECLINED)
}

function createAnswers() {
  const allow = create('button', 'primary', TEXT.allow)
  const deny = create('button', '', TEXT.deny)
  allow.type = 'button'
  deny.type = 'button'
  allow.addEventListener('click', () => answer(true))
  deny.addEventListener('click', () => answer(false))

  return [allow, deny]
}

// Controls

function choose(state: AgentState) {
  stopTask()
  show({
    state,
    progress: state === 'working' ? Number(get<HTMLInputElement>('progress').value) / 100 : null,
    level: null,
  })
}

function setUpControls() {
  const states = get('states')
  const buttons = STATE_IDS.map((state) => {
    const button = create('button')
    button.type = 'button'
    button.id = `state-${state}`
    button.innerHTML = drawIcon(state, true, 30)
    button.append(create('span', '', STATES[state].name))
    button.addEventListener('click', () => choose(state))

    return button
  })
  states.append(...buttons)

  const coats = COAT_IDS.map((coat) => {
    const { color, tips } = COATS[coat]
    const button = create('button')
    button.type = 'button'
    button.id = `coat-${coat}`
    button.title = COAT_NAMES[coat] ?? coat
    button.setAttribute('aria-label', button.title)
    button.style.setProperty('--coat', color)
    button.style.setProperty('--tips', tips ?? color)
    button.addEventListener('click', () => show({ coat }))

    return button
  })
  get('coats').append(...coats)

  const run = get<HTMLButtonElement>('run')
  run.addEventListener('click', () => {
    if (steps.length > 0) {
      rest()
    } else {
      startTask(TASK)
    }
  })

  const progress = get<HTMLInputElement>('progress')
  const level = get<HTMLInputElement>('level')
  progress.addEventListener('input', () => {
    stopTask()
    show({
      state: 'working',
      progress: Number(progress.value) / 100,
    })
  })
  level.addEventListener('input', () => {
    stopTask()
    speak(Number(level.value) / 100)
    get('level-text').textContent = `${level.value}%`
  })
  get('answer').append(...createAnswers())

  views.push(() => {
    const { state } = demo
    const voiced = state === 'listening' || state === 'speaking'
    get('name').textContent = STATES[state].name
    get('when').textContent = STATES[state].when
    run.textContent = steps.length > 0 ? TEXT.stop : TEXT.run

    // One row holds whatever suits the state, so the page never jumps.
    get('answer').hidden = state !== 'asking'
    get('progress-row').hidden = state !== 'working'
    get('level-row').hidden = !voiced
    get('gestures').hidden = state === 'asking' || state === 'working' || voiced

    if (demo.progress !== null) {
      progress.value = String(Math.round(demo.progress * 100))
      get('progress-text').textContent = `${progress.value}%`
    }

    for (const button of buttons) {
      button.setAttribute('aria-pressed', String(button.id === `state-${state}`))
    }

    for (const button of coats) {
      button.setAttribute('aria-pressed', String(button.id === `coat-${demo.coat}`))
    }
  })
}

// Devices

/** Fill a conversation: the avatar with its status, the request and the reply. */
function setUpChat(parent: HTMLElement) {
  parent.classList.add('chat')
  const head = create('div', 'head')
  const face = create('div', 'face')
  const who = create('div', 'who')
  const status = create('span')
  who.append(create('b', '', TEXT.agent), status)
  head.append(face, who)
  const request = create('p', 'mine', TEXT.request)
  const reply = create('p', 'reply')
  const actions = create('div', 'row')
  actions.append(...createAnswers())
  parent.append(head, request, reply, actions)
  mount(face, {
    size: Number(parent.dataset.chat),
  })

  views.push(() => {
    const { state, progress } = demo
    const percent = state === 'working' && progress !== null ? ` ${Math.round(progress * 100)}%` : ''
    status.textContent = STATES[state].name + percent
    reply.textContent = STATES[state].line
    request.hidden = state === 'asleep' || state === 'listening' || (state === 'idle' && steps.length === 0)
    actions.hidden = state !== 'asking'
  })
}

/** Fill a system notification with the still of the state, as a real app has to do. */
function setUpNotice(parent: HTMLElement) {
  const image = create('img')
  image.alt = ''
  const text = create('div')
  const title = create('b')
  const line = create('span')
  text.append(title, line)
  parent.append(image, text)

  views.push(() => {
    const { state } = demo
    const shown = NOTICES.has(state)
    parent.toggleAttribute('data-shown', shown)
    parent.setAttribute('aria-hidden', String(!shown))

    if (shown) {
      image.src = `data:image/svg+xml,${encodeURIComponent(drawIcon(state, false, 44))}`
      title.textContent = describe(state)
      line.textContent = STATES[state].line
    }
  })
}

/** Let the companion move inside its desktop, in the way the native windows do. */
function setUpPal(pal: HTMLElement) {
  const screen = pal.closest<HTMLElement>('[data-screen]')!
  const avatar = mount(pal, {
    interactive: true,
  })
  let press: { x: number; y: number; left: number; top: number; moved: boolean } | null = null

  pal.addEventListener('pointerdown', (event) => {
    if (event.button === 0 && avatar.contains(event.clientX, event.clientY)) {
      press = {
        x: event.clientX,
        y: event.clientY,
        left: pal.offsetLeft,
        top: pal.offsetTop,
        moved: false,
      }
    }
  })
  pal.addEventListener('pointermove', (event) => {
    if (!press) {
      return
    }

    const dx = event.clientX - press.x
    const dy = event.clientY - press.y

    if (!press.moved && Math.hypot(dx, dy) < 5) {
      return
    }

    press.moved = true
    avatar.release()
    const x = Math.min(Math.max(press.left + dx, -20), screen.clientWidth - pal.offsetWidth + 20)
    const y = Math.min(Math.max(press.top + dy, 0), screen.clientHeight - pal.offsetHeight)
    avatar.carry(x - pal.offsetLeft, y - pal.offsetTop)
    pal.style.left = `${x}px`
    pal.style.top = `${y}px`
    pal.style.right = 'auto'
    pal.style.bottom = 'auto'
  })
  pal.addEventListener('pointerup', () => {
    if (press && !press.moved) {
      avatar.play('hello')
    }

    press = null
  })
  pal.addEventListener('pointercancel', () => {
    press = null
  })
}

function setUpDevices() {
  for (const parent of document.querySelectorAll<HTMLElement>('[data-chat]')) {
    setUpChat(parent)
  }

  for (const parent of document.querySelectorAll<HTMLElement>('[data-notice]')) {
    setUpNotice(parent)
  }

  for (const pal of document.querySelectorAll<HTMLElement>('[data-pal]')) {
    setUpPal(pal)
  }

  for (const image of document.querySelectorAll<HTMLImageElement>('[data-app]')) {
    image.src = ICONS[1][1]
  }

  for (const icon of document.querySelectorAll<HTMLElement>('[data-launcher]')) {
    icon.style.backgroundImage = LAUNCHER_ICON.map(({ href }) => `url("${href}")`).join()
  }

  views.push(() => {
    for (const icon of document.querySelectorAll<HTMLElement>('[data-glyph]')) {
      if (icon.dataset.glyph === 'menu') {
        icon.innerHTML = drawIcon(demo.state, true, 18)
      } else {
        const image = create('img')
        image.alt = ''
        image.src = `data:image/svg+xml,${encodeURIComponent(drawIcon(demo.state, false, 20))}`
        icon.replaceChildren(image)
      }
    }
  })
}

const hero = mount(get('avatar'), {
  interactive: true,
})
setUpControls()
setUpDevices()

for (const size of SIZES) {
  const figure = create('figure')
  mount(figure, { size })
  figure.append(create('figcaption', '', `${size} px`))
  get('scale').append(figure)
}

for (const [size, source] of ICONS) {
  const figure = create('figure')
  const image = create('img')
  image.alt = ''
  image.src = source
  image.width = size
  image.height = size
  figure.append(image, create('figcaption', '', `${size} px`))
  get('icons').append(figure)
}

for (const button of document.querySelectorAll<HTMLElement>('[data-gesture]')) {
  button.addEventListener('click', () => {
    for (const avatar of avatars) {
      avatar.play(button.dataset.gesture as Gesture)
    }
  })
}

show({})
hero.play('hello')
