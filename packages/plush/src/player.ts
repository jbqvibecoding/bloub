import { createPlayer, equalContent } from '@meowsora/bloub-core/runtime'
import type { AvatarProps } from '@meowsora/bloub-core/runtime'
import { BotEngine, inkColor } from '@meowsora/bloub-core'
import type { Look, BotExpression, ExpressionId, GazeScript } from '@meowsora/bloub-core'
import { NOTIF_BLUE, SHAPE_BY_ID } from '@meowsora/bloub-core/internal'
import { NEUTRAL, plushExpression } from './appearance.js'
import type { BodyChange, PlushBodyView } from './body.js'
import { BALL, GENERIC_PAD, PLUSH_CHARACTER_BY_ID, shapeBody } from './catalogue.js'
import type { PlushCharacterId, PlushPad, PlushShapeId, PlushState } from './catalogue.js'
import { loadImage } from './image.js'
import {
  EMERGE,
  NO_DOTS,
  NO_PAD_FADE,
  SHAKE,
  dotsToggle,
  engineState,
  enter,
  faceOf,
  failedPads,
  lookOf,
  morphOf,
  padFadeToggle,
} from './motion.js'
import type { DotsTrack, PadFade } from './motion.js'
import { tinted } from './tintImage.js'
import { DEFAULT_TRANSITION, DURATION, transitionFrame } from './transition.js'
import type { PlushTransition } from './transition.js'

/** Appearance, texture loading and playback controls for `PlushBot`. */
interface PlushProps {
  /** Preset that overrides `shape` and `color` and supplies the default face. */
  character?: PlushCharacterId
  /** Body shape when no character is selected. Defaults to `circle`. */
  shape?: PlushShapeId
  /** Tint for a custom shape as a palette name or `#RRGGBB`. Defaults to `ink`. */
  color?: string
  /** Plush animation to display. Defaults to `idle`. */
  state?: PlushState
  /** Preset ID or custom face for `idle` and `thinking`. Other states supply their own expressions. */
  expression?: ExpressionId | BotExpression
  /** How to switch characters, shapes or colors. Defaults to `flip`. Use `cut` to skip the animation. */
  transition?: PlushTransition
  /** Set eye size and spacing manually. Omit to adapt narrow eyes to size, use 1 for no widening or 0 to hide. */
  eyeScale?: number
  /** Width and height of the SVG in CSS pixels. Defaults to 320. */
  size?: number
  /** Maximum frames per second. Omit or pass zero to use the browser's refresh rate. */
  fps?: number
  /** Suspend playback offscreen or in a hidden tab. Defaults to `true`. */
  autoPause?: boolean
  /** Stop at rest after transitions settle. Active pointer tracking keeps the clock running. */
  paused?: boolean
  /** Sample at a fixed time in seconds. Body changes skip their transition while frozen. */
  frozenAt?: number
  /** Follow a non-touch pointer while `idle`. Other states keep their own gaze. */
  follow?: boolean
  /** Starting offset in seconds, read once on mount and ignored when `frozenAt` is set. */
  initialPhase?: number
  /**
   * Public URL prefix for the WebP files. Include the trailing slash, as in `/images/`.
   * This lets the server render preset character images. Custom colors still require browser tinting.
   */
  assetBase?: string
  /** Accessible name for the SVG. Defaults to "Animated plush Bloub avatar". */
  ariaLabel?: string
}

interface BodySpec extends PlushBodyView {
  key: string
  ink: string
  href: (file: string) => string
  shape: PlushShapeId
  pads: readonly [PlushPad, PlushPad]
  face: BotExpression | null
}

interface Change extends BodyChange {
  before: BodySpec
  after: BodySpec
  transition: PlushTransition
  switched: boolean
}

/** Snapshot of the textures, animation state and presentation for a plush frame. */
type PlushView = ReturnType<ReturnType<typeof createPlushPlayer>['frame']>['view']

const genericPads = [GENERIC_PAD, GENERIC_PAD] as const

function settled(body: BodySpec, transition: PlushTransition): Change {
  return {
    before: body,
    after: body,
    transition,
    startTime: -Infinity,
    switched: true,
  }
}

function track(on: boolean): DotsTrack {
  return on
    ? {
        ...NO_DOTS,
        from: 1,
        on: true,
      }
    : NO_DOTS
}

// Only the most recent request may change the avatar. An old request can still
// finish after a newer one or after the avatar has been removed.
function resource<T>(refresh: () => void) {
  let pending: Promise<T> | undefined
  let key: string | undefined
  let result: T | null | undefined

  function clear() {
    pending = undefined
    key = undefined
    result = undefined
  }

  // Keep successful images for reuse and fade-out. Retry failures only on re-entry.
  function deactivate() {
    if (result == null) {
      clear()
    }

    return result
  }

  function get(id: string, load: () => Promise<T>) {
    if (id !== key) {
      key = id
      result = undefined
      const request = load()
      pending = request

      function finish(value: T | null) {
        if (pending === request) {
          result = value
          pending = undefined
          refresh()
        }
      }

      void request.then(finish, () => finish(null))
    }

    return result
  }

  return { get, clear, deactivate }
}

function describe(props: PlushProps, assets: Readonly<Record<string, string>>) {
  const character = props.character ? PLUSH_CHARACTER_BY_ID.get(props.character) : undefined
  const shape = character?.shape ?? props.shape ?? 'circle'
  const ink = character?.ink ?? inkColor(props.color).toLowerCase()
  const base = props.assetBase
  const href = (file: string) => (base ? `${base}${file}` : (assets[file] ?? ''))
  const source = href(character?.body ?? shapeBody(shape))
  const body: BodySpec = {
    key: `${ink}|${source}`,
    ink,
    href,
    url: character ? source : null,
    shape,
    radii: SHAPE_BY_ID.get(shape)?.radii ?? [],
    pads: character?.pads ?? genericPads,
    face: character?.face ?? null,
  }

  return { body, source, character }
}

/** A single animation clock coordinates the face, texture requests and body transitions. */
function createPlushPlayer(initial: PlushProps, assets: Readonly<Record<string, string>>) {
  const subscribers = new Set<() => void>()
  const tint = resource<string>(refresh)
  const eyes = resource<HTMLImageElement[]>(refresh)
  const bodies = resource<HTMLImageElement[]>(refresh)
  const dot = resource<string>(refresh)
  const notif = resource<string>(refresh)

  let props = { ...initial }
  let state = props.state ?? 'idle'
  let lastLook: Look = lookOf(state)
  let gaze: GazeScript = () => lastLook
  let dots = track(state === 'thinking')
  let zs = track(state === 'asleep')
  let padFade: PadFade = NO_PAD_FADE
  let mounted = false
  let failed: BodySpec | undefined
  let change = settled(describe(props, assets).body, props.transition ?? DEFAULT_TRANSITION)
  let fallback: BodySpec | undefined
  let syncing = false
  let view = appearance()
  const player = createPlayer(view.avatar)
  let snapshot = sample()

  function current() {
    return change.switched ? change.after : change.before
  }

  function appearance() {
    const body = current()
    const base = body.face ?? NEUTRAL
    const autoSize = props.eyeScale === undefined ? props.size : undefined
    const frozen = props.frozenAt !== undefined
    const avatar: AvatarProps = {
      cut: change.transition === 'cut' ? body.key : undefined,
      size: props.size,
      shape: fallback?.shape ?? body.shape,
      color: fallback?.ink ?? body.ink,
      expression: faceOf(state, base) ?? plushExpression(body.face, props.expression, autoSize),
      state: fallback && state === 'thinking' ? state : engineState(state),
      fps: props.fps,
      autoPause: props.autoPause,
      paused: props.paused,
      frozenAt: props.frozenAt,
      follow: props.follow && state === 'idle',
      gaze,
      initialPhase: props.initialPhase,
      ariaLabel: props.ariaLabel ?? 'Animated plush Bloub avatar',
    }
    const ball = body.href(BALL)
    const ink = body.ink
    const active = mounted && !fallback
    const thinking = active && state === 'thinking'
    const notifying = active && state === 'notify'

    return {
      avatar,
      ready: mounted || !!props.assetBase,
      // Replace server images whose error event may have preceded hydration.
      layerKey: mounted && body.url ? body.key : undefined,
      fallback: !!fallback,
      change,
      frozen,
      pads: state === 'failed' ? failedPads(body.pads, base) : body.pads,
      padHref: body.href,
      padFade: frozen ? NO_PAD_FADE : padFade,
      eyeScale: props.eyeScale,
      dot: thinking ? dot.get(ink + ball, () => tinted(ball, ink, 'ball')) : dot.deactivate(),
      notif: notifying ? notif.get(ball, () => tinted(ball, NOTIF_BLUE, 'ball')) : notif.deactivate(),
      dots: frozen ? track(state === 'thinking') : dots,
      zs: frozen ? track(state === 'asleep') : zs,
      // Ignore an error from the outgoing texture or an already replaced avatar.
      onImageError({ target }: Pick<Event, 'target'>) {
        if (!mounted || current() !== body) {
          return
        }

        if (
          change.before.url !== change.after.url &&
          target instanceof Element &&
          target.getAttribute('href') === change.before.url
        ) {
          return
        }

        failed = body
        refresh()
      },
    }
  }

  function sample() {
    const frame = player.frame()

    return {
      view,
      frame: view.eyeScale === 0 ? { ...frame, eyes: [] } : frame,
    }
  }

  function publish() {
    snapshot = sample()

    for (const notify of subscribers) {
      notify()
    }
  }

  function prepare() {
    const { body, source, character } = describe(props, assets)
    const transition = props.transition ?? DEFAULT_TRANSITION
    const frozen = props.frozenAt !== undefined
    const showEyes = state !== 'asleep' && props.eyeScale !== 0

    if (!showEyes) {
      eyes.deactivate()
    }

    if (character) {
      tint.deactivate()
    }

    const files = Array.from(new Set(body.pads.flatMap(({ images }) => [images.x, images.y])), body.href)
    const waiting =
      showEyes &&
      !eyes.get(JSON.stringify(files), () => Promise.all(files.map((file) => loadImage(file, null))))
    const url = character ? source : tint.get(body.key, () => tinted(source, body.ink, 'body'))
    body.url = url ?? null
    const previous = change.after
    const retry = failed === previous && previous.crossOrigin && (frozen || transition !== 'warp')
    const replacing = body.key !== previous.key || url !== previous.url || retry

    if (!replacing || !url) {
      bodies.clear()

      if (!replacing && !change.switched && waiting) {
        // Eyes may be enabled while a flip is in flight. Keep the last complete avatar.
        change = settled(change.before, change.transition)
      }
    } else {
      const mode = frozen || failed === previous || !previous.url ? 'cut' : transition
      const warp = mode === 'warp'
      const urls = warp && previous.url ? [previous.url, url] : [url]
      const images = previous.url
        ? bodies.get(JSON.stringify(urls), () =>
            Promise.all(urls.map((file) => loadImage(file, warp ? 'anonymous' : null))),
          )
        : undefined

      if (!previous.url || (images && !waiting)) {
        if (mode === 'cut') {
          change = settled(body, mode)
        } else if (change.startTime === -Infinity) {
          player.hold(DURATION[mode])
          change = {
            before: previous,
            after: warp ? { ...body, crossOrigin: 'anonymous' } : body,
            textures: warp && images ? { before: images[0]!, after: images[1]! } : undefined,
            transition: mode,
            startTime: player.clock(),
            switched: transitionFrame(mode, 0).switched,
          }
        }
      }
    }

    // Keep the silhouette through subsequent tint requests until a texture is ready.
    const missing = !change.after.url && (url === null || !!fallback)
    fallback = failed === change.after || missing ? body : undefined
  }

  function refresh() {
    if (mounted) {
      prepare()
    }

    view = appearance()
    syncing = true
    try {
      player.update(view.avatar)
    } finally {
      syncing = false
    }

    publish()
  }

  function tick() {
    if (syncing) {
      return
    }

    if (change.startTime !== -Infinity) {
      const step = transitionFrame(change.transition, player.clock() - change.startTime)

      if (step.finished || step.switched !== change.switched) {
        change = step.finished
          ? settled(change.after, change.transition)
          : { ...change, switched: step.switched }
        refresh()
        return
      }
    }

    publish()
  }

  function updateMotion(previous?: PlushState) {
    const frozen = props.frozenAt !== undefined
    const time = player.clock()
    const script = enter(lastLook, state)
    gaze = (elapsed) => (lastLook = script(elapsed))

    if (frozen) {
      lastLook = lookOf(state)
      gaze = () => lastLook
      padFade = NO_PAD_FADE
    } else if (previous !== undefined && (previous === 'failed') !== (state === 'failed')) {
      const body = current()
      const from = previous === 'failed' ? failedPads(body.pads, body.face ?? NEUTRAL) : body.pads
      padFade = padFadeToggle(padFade, from, time)
    }

    dots = frozen ? track(state === 'thinking') : dotsToggle(dots, state === 'thinking', time, state)
    zs = frozen ? track(state === 'asleep') : dotsToggle(zs, state === 'asleep', time, state)
    player.hold(Math.max(morphOf(state), state === 'failed' ? SHAKE : 0, EMERGE, BotEngine.SHAPE_MORPH))
  }

  function update(next: PlushProps) {
    if (equalContent(props, next)) {
      return
    }

    const previous = state
    const freeze = props.frozenAt === undefined && next.frozenAt !== undefined
    props = { ...next }
    state = props.state ?? 'idle'

    if (freeze && change.startTime !== -Infinity) {
      change = settled(change.after, 'cut')
    }

    if (previous !== state || freeze) {
      updateMotion(previous)
    }

    refresh()
  }

  function mount(element: SVGSVGElement) {
    mounted = true
    const unmount = player.mount(element)
    const unsubscribe = player.subscribe(tick)

    if (state === 'failed' && props.frozenAt === undefined) {
      updateMotion()
    }

    refresh()

    return () => {
      mounted = false
      unsubscribe()
      unmount()

      for (const request of [tint, eyes, bodies, dot, notif]) {
        request.clear()
      }
    }
  }

  function subscribe(notify: () => void) {
    subscribers.add(notify)

    return () => {
      subscribers.delete(notify)
    }
  }

  return {
    mount,
    observe: player.observe,
    update,
    subscribe,
    frame: () => snapshot,
    clock: player.clock,
    time: player.time,
    hold: player.hold,
  }
}

export { createPlushPlayer }
export type { PlushProps, PlushView }
