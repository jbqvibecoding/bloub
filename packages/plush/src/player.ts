import { createPlayer, definedOptions, equalContent } from '@meowsora/bloub-core/runtime'
import type { AvatarProps } from '@meowsora/bloub-core/runtime'
import { BODY_RADIUS, BotEngine } from '@meowsora/bloub-core'
import type { BotFrame, GazeScript, Look } from '@meowsora/bloub-core'
import { NEUTRAL, describeBody, plushExpression } from './appearance.js'
import type { BodySpec, PlushProps, TextureStatus } from './appearance.js'
import type { BodyChange } from './body.js'
import { BALL } from './catalogue.js'
import type { PlushState } from './catalogue.js'
import {
  EMERGE,
  NO_DOTS,
  NO_PAD_FADE,
  SHAKE,
  dotsToggle,
  dotsVisibility,
  padFadeLevel,
  engineState,
  enter,
  faceOf,
  failedPads,
  lookOf,
  morphOf,
  padFadeToggle,
} from './motion.js'
import type { DotsTrack, PadFade } from './motion.js'
import { createResources } from './resources.js'
import { hasBodyTint } from './tintImage.js'
import { DEFAULT_TRANSITION, DURATION, transitionFrame } from './transition.js'
import type { PlushTransition } from './transition.js'

interface Change extends BodyChange {
  before: BodySpec
  after: BodySpec
  transition: PlushTransition
  switched: boolean
}

/** Snapshot of the textures, animation state and presentation for a plush frame. */
interface PlushView {
  avatar: AvatarProps
  /** Render the layer once mounted or when a public asset base is available. */
  ready: boolean
  /** Remount the layer on hydration to catch early image errors. */
  layerKey: string | undefined
  /** Draw a flat silhouette when the requested textures are unavailable. */
  fallback: boolean
  change: Change
  frozen: boolean
  pads: BodySpec['pads']
  padHref: BodySpec['href']
  padFade: PadFade
  /** Rendered side in CSS pixels, if measured by the mounted player. */
  displaySize: number | undefined
  eyeScale: number | undefined
  dot: string | null | undefined
  notif: string | null | undefined
  dots: DotsTrack
  zs: DotsTrack
  onImageError(event: Pick<Event, 'target'>): void
}

/** A sampled pose and the textures and presentation for that same instant. */
interface PlushFrame {
  view: PlushView
  frame: BotFrame
}

// A slow encoder must not indefinitely block a more recent uncached choice.
const MAX_PREVIEW_WAIT_MS = 100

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

/** A single animation clock coordinates the face, texture requests and body transitions. */
function createPlushPlayer(initial: PlushProps, assets: Readonly<Record<string, string>>) {
  const subscribers = new Set<() => void>()
  const resources = createResources(refresh)

  let props = { ...initial }
  let state = props.state ?? 'idle'
  let lastLook: Look = lookOf(state)
  let gaze: GazeScript = () => lastLook
  let dots = track(state === 'thinking')
  let zs = track(state === 'asleep')
  let padFade: PadFade = NO_PAD_FADE
  let mounted = false
  let displaySize: number | undefined
  let loaded = false
  let status: TextureStatus = 'loading'
  let reported: TextureStatus | undefined
  let previewTimer: ReturnType<typeof setTimeout> | undefined
  let tinting: { source: string; body: BodySpec } | undefined
  let failure: { body: BodySpec; superseded: boolean } | undefined
  let change = settled(describeBody(props, assets).body, props.transition ?? DEFAULT_TRANSITION)
  let padBodyKey = change.after.key
  let fallback: BodySpec | undefined
  let destination: BotFrame['eyes'] | undefined
  let syncing = false
  let view = appearance()
  const player = createPlayer(view.avatar)
  let snapshot = sample()

  function current() {
    return change.switched ? change.after : change.before
  }

  function expressionOf(body: BodySpec) {
    const autoSize = props.eyeScale === undefined ? props.size : undefined
    return faceOf(state, body.face ?? NEUTRAL) ?? plushExpression(body.face, props.expression, autoSize)
  }

  function padsOf(body: BodySpec) {
    return state === 'failed' ? failedPads(body.pads, body.face ?? NEUTRAL) : body.pads
  }

  function appearance(decorations?: Pick<PlushView, 'dot' | 'notif'>): PlushView {
    const body = current()
    const frozen = props.frozenAt !== undefined
    const avatar = definedOptions<AvatarProps>({
      cut: change.transition === 'cut' ? body.key : undefined,
      size: props.size,
      shape: fallback?.shape ?? body.shape,
      color: fallback?.ink ?? body.ink,
      expression: expressionOf(body),
      state: fallback && state === 'thinking' ? state : engineState(state),
      fps: props.fps,
      autoPause: props.autoPause,
      paused: props.paused,
      frozenAt: props.frozenAt,
      follow: props.follow && state === 'idle',
      gaze,
      initialPhase: props.initialPhase,
      ariaLabel: props.ariaLabel ?? 'Animated plush Bloub avatar',
    })

    return {
      avatar,
      ready: mounted || !!props.assetBase,
      layerKey: mounted && body.url ? body.key : undefined,
      fallback: !!fallback,
      change,
      frozen,
      pads: padsOf(body),
      padHref: body.href,
      padFade: frozen ? NO_PAD_FADE : padFade,
      displaySize,
      eyeScale: props.eyeScale,
      dot: decorations?.dot,
      notif: decorations?.notif,
      dots: frozen ? track(state === 'thinking') : dots,
      zs: frozen ? track(state === 'asleep') : zs,
      onImageError: (event) => handleImageError(body, event.target),
    }
  }

  // Ignore errors from the outgoing texture or an already replaced avatar.
  function handleImageError(body: BodySpec, target: EventTarget | null) {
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

    failure = { body, superseded: false }
    refresh()
  }

  function sample(): PlushFrame {
    const frame = player.frame()

    // The live pose may need a different orientation during a morph or a lid fade.
    const waiting =
      mounted &&
      !view.fallback &&
      view.eyeScale !== 0 &&
      dotsVisibility(view.zs, player.time()) < 1 &&
      resources.eyeStatus(
        current(),
        view.pads,
        frame.eyes,
        padFadeLevel(view.padFade, player.clock()) < 1 ? view.padFade.from : null,
      ) !== 'ready'

    return {
      view: waiting ? { ...view, fallback: true } : view,
      frame: view.eyeScale === 0 ? { ...frame, eyes: [] } : frame,
    }
  }

  function publish() {
    snapshot = sample()

    for (const notify of subscribers) {
      notify()
    }
  }

  function replaceBody(body: BodySpec, eyesReady: boolean) {
    const frozen = props.frozenAt !== undefined

    const previous = change.after
    const transition = props.transition ?? DEFAULT_TRANSITION
    const failed = failure?.body === previous ? failure : undefined

    // Switching away allows a retry even if the replacement never loads.
    if (failed && body.key !== previous.key) {
      failed.superseded = true
    }

    const retry =
      failed && (failed.superseded || (previous.crossOrigin && (frozen || transition !== 'warp')))

    if (!body.url || (body.key === previous.key && body.url === previous.url && !retry)) {
      resources.releaseBodies()

      // Eyes may be enabled while a flip is in flight. Keep the last complete avatar.
      if (body.url && !change.switched && !eyesReady) {
        change = settled(change.before, change.transition)
      }

      return
    }

    const mode = frozen || failed ? 'cut' : transition
    const warp = mode === 'warp'
    const images = resources.loadBodies(body.url, warp ? previous.url : null)

    if (!images || !eyesReady) {
      return
    }

    if (mode === 'cut') {
      change = settled(body, mode)
    } else if (change.startTime === -Infinity) {
      player.hold(DURATION[mode])
      change = {
        before: previous,
        after: warp ? { ...body, crossOrigin: 'anonymous' } : body,
        ...(warp && { textures: { before: images[0]!, after: images[1]! } }),
        transition: mode,
        startTime: player.clock(),
        switched: transitionFrame(mode, 0).switched,
      }
    }
  }

  function decorations() {
    const visible = current()
    return resources.decorations(fallback ? undefined : state, visible.href(BALL), visible.ink)
  }

  // Resolve the destination independently of the outgoing face, once per selection.
  function targetEyes(body: BodySpec) {
    if (!destination) {
      const time = props.frozenAt ?? props.initialPhase ?? 0
      const engine = new BotEngine(BODY_RADIUS, engineState(state), body.radii, expressionOf(body))
      engine.setLook(lookOf(state), time, 0)
      destination = engine.sample(time).eyes
    }

    return destination
  }

  function clearPreviewTimer() {
    if (previewTimer !== undefined) {
      clearTimeout(previewTimer)
      previewTimer = undefined
    }
  }

  function skipPreview() {
    previewTimer = undefined
    tinting = undefined
    refresh()
  }

  function prepare() {
    const { body, source, character } = describeBody(props, assets)
    // Blended effects switch their face immediately. Keep the dominant body
    // on interruption, before pruning its textures for the new selection.
    if (change.startTime !== -Infinity) {
      if (body.key !== change.after.key) {
        const { blend } = transitionFrame(change.transition, player.clock() - change.startTime)
        change = settled(blend < 0.5 ? change.before : change.after, 'cut')
      } else if (props.frozenAt !== undefined) {
        change = settled(change.after, 'cut')
      }
    }

    const showEyes = state !== 'asleep' && props.eyeScale !== 0
    resources.selectEyes(body, current(), showEyes, props.frozenAt === undefined)
    const eyes = showEyes ? resources.eyeStatus(body, padsOf(body), targetEyes(body)) : 'ready'
    const eyesReady = eyes === 'ready'
    status = 'loading'

    // Coalesce uncached colors on the same source. A ready tint can be
    // displayed immediately without waiting for an obsolete encoder.
    if (
      !character &&
      tinting?.source === source &&
      tinting.body.key !== body.key &&
      !hasBodyTint(source, body.ink)
    ) {
      const preview = tinting.body
      const url = resources.bodyUrl(preview.key, source, preview.ink)

      // Skip decoding superseded colors before the first textured pose.
      const images = loaded && url ? resources.loadBodies(url, null) : url

      if (images === undefined) {
        if (!loaded) {
          change = settled(body, 'cut')
          fallback = body
        }

        previewTimer ??= setTimeout(skipPreview, MAX_PREVIEW_WAIT_MS)
        return decorations()
      }

      if (loaded && url && images && eyesReady && current().key !== body.key) {
        change = settled({ ...preview, url }, 'cut')
      }
    }

    clearPreviewTimer()
    const url = resources.bodyUrl(body.key, source, character ? undefined : body.ink)
    tinting = !character && url === undefined ? { source, body } : undefined
    body.url = url ?? null

    if (!loaded) {
      // Decode the entire first pose before exposing any of its SVG images.
      // Keep server rendering synchronous when a public asset base is supplied.
      if (!url) {
        resources.releaseBodies()
      }

      const images = url && resources.loadBodies(url, null)
      loaded = !!images && eyesReady
      change = settled(body, 'cut')
      fallback = loaded ? undefined : body

      if (loaded) {
        resources.releaseBodies()
      }
    } else {
      replaceBody(body, eyesReady)
      fallback =
        failure?.body === change.after || (current().key === body.key && !eyesReady) ? body : undefined
    }

    const selected = body.key === change.after.key
    if (
      url === null ||
      eyes === 'error' ||
      resources.bodyFailed() ||
      (selected && failure?.body === change.after)
    ) {
      status = 'error'
    } else if (loaded && selected && url && eyesReady) {
      status = 'ready'
    }

    return decorations()
  }

  function refresh() {
    const decorations = mounted ? prepare() : undefined

    // Eye-pad fades belong to a single character and texture directory.
    const key = current().key
    const changedBody = key !== padBodyKey

    if (changedBody) {
      padBodyKey = key
      padFade = NO_PAD_FADE
    }

    // Only fade out open eyes that were visible on this body.
    const revealed = view.eyeScale === 0 && props.eyeScale !== 0

    if (state === 'asleep' && (changedBody || revealed)) {
      zs = { ...zs, from: 1 }
    }

    view = appearance(decorations)

    // A cut can synchronously emit a frame. Publish once after the player has settled.
    syncing = true
    try {
      player.update(view.avatar)
    } finally {
      syncing = false
    }

    publish()

    if (mounted && reported !== status) {
      reported = status
      props.onTextureStatus?.(status)
    }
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

    if (frozen) {
      lastLook = lookOf(state)
      gaze = () => lastLook
      padFade = NO_PAD_FADE
    } else {
      const script = enter(lastLook, state)
      gaze = (elapsed) => (lastLook = script(elapsed))
    }

    if (!frozen && previous !== undefined && (previous === 'failed') !== (state === 'failed')) {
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
    destination = undefined
    props = { ...next }
    state = props.state ?? 'idle'

    if (previous !== state || freeze) {
      updateMotion(previous)
    }

    refresh()
  }

  function resize(size: number) {
    if (!mounted || !(size > 0) || !Number.isFinite(size)) {
      return
    }

    const previous = displaySize ?? props.size ?? 320
    displaySize = size

    if (size !== previous) {
      view = { ...view, displaySize }
      publish()
    }
  }

  function mount(element: SVGSVGElement) {
    const unmount = player.mount(element, resize)
    const unsubscribe = player.subscribe(tick)
    mounted = true

    function stop() {
      mounted = false
      unsubscribe()
      unmount()
      clearPreviewTimer()
      tinting = undefined
      loaded = false
      displaySize = undefined
      reported = undefined
      resources.clear()
    }

    // A texture listener can throw before the adapter receives its cleanup.
    try {
      if (state === 'failed' && props.frozenAt === undefined) {
        updateMotion()
      }

      refresh()
      return stop
    } catch (error) {
      stop()
      throw error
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
export type { PlushFrame, PlushProps, PlushView }
