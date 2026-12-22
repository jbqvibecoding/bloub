import type { AvatarProps } from './types.js'
import { BotEngine } from '../engine/engine.js'
import type { BotFrame } from '../engine/engine.js'
import { clamp, easings } from '../engine/math.js'
import { lookTarget, TURN_TIME } from '../engine/gaze.js'
import { DEFAULT_EXPRESSION, EXPRESSION_BY_ID } from '../engine/expressions.js'
import { DEFAULT_SHAPE, SHAPE_BY_ID } from '../engine/shapes.js'
import type { Block } from '../engine/cycles.js'
import { blockAt, defaultCycle, offsetOf, TIME_EPSILON } from '../engine/cycles.js'
import { HALF_VIEWBOX, BODY_RADIUS } from '../engine/geometry.js'
import { STATE_BY_ID } from '../engine/states.js'
import type { StateId } from '../engine/states.js'
import { equalContent } from './equal.js'
import { subscribeFrames } from './scheduler.js'
import { PIXEL_TOLERANCE, observeWidth, stabilizeEyes } from './subpixel.js'

const defaultBlocks = defaultCycle().blocks

/**
 * Read each block inside the adapter's reactive scope. Copy the fields so later
 * edits to a proxy cannot change the player's previous cycle before comparison.
 */
function snapshotCycle(cycle: readonly Block[] | undefined) {
  return cycle?.map(({ state, duration }) => ({ state, duration }))
}

function settings(props: AvatarProps) {
  const value = props.expression ?? DEFAULT_EXPRESSION

  return {
    ...props,
    standalone: !props.cycle && !props.playing && props.block === undefined,
    cycle: props.cycle ?? defaultBlocks,
    radii: SHAPE_BY_ID.get(props.shape ?? DEFAULT_SHAPE)?.radii ?? null,
    face: typeof value === 'string' ? (EXPRESSION_BY_ID.get(value) ?? null) : value,
  }
}

function enterBlock(engine: BotEngine, state: StateId, start: number) {
  if (state === engine.state) {
    engine.reset(state, start)
  } else {
    engine.setState(state, start)
  }
}

/**
 * Create a player with its own clock. Mount it on the root SVG and update it when props change.
 * Adapters that forward events can use `hasStateListener` to check whether the app listens for state changes.
 */
function createPlayer(initial: AvatarProps, hasStateListener?: () => boolean) {
  let props = settings(initial)
  const initialPhase = props.frozenAt === undefined ? (props.initialPhase ?? 0) : 0
  const start = props.standalone ? { index: 0, elapsed: initialPhase } : blockAt(props.cycle, initialPhase)
  let index = props.block !== undefined && props.cycle[props.block] ? props.block : start.index
  let elapsed = props.cycle.length ? (props.elapsed ?? (props.block === undefined ? start.elapsed : 0)) : 0
  const firstState = props.state ?? props.cycle[index]?.state ?? 'idle'
  const fromCycle =
    !props.standalone &&
    props.cycle.length > 0 &&
    props.state === undefined &&
    props.block === undefined &&
    props.elapsed === undefined
  const phase = fromCycle ? offsetOf(props.cycle, index) + elapsed : initialPhase
  const engine = engineAt(firstState, fromCycle ? index : undefined)

  if (!fromCycle) {
    engine.reset(firstState, phase - elapsed)
  }

  let gazeSince = fromCycle ? 0 : phase

  if (props.frozenAt === undefined && props.gaze && !props.follow) {
    engine.setLook(props.gaze(phase - gazeSince), phase, 0)
  }

  // Live starts and previews must reconstruct the same interrupted entry transitions.
  function engineAt(state: StateId, block?: number) {
    const first = block === undefined ? state : props.cycle[0]!.state
    const sample = new BotEngine(BODY_RADIUS, first, props.radii, props.face)

    if (block !== undefined) {
      let at = 0

      for (let i = 1; i <= block; i++) {
        at += props.cycle[i - 1]!.duration
        enterBlock(sample, props.cycle[i]!.state, at)
      }
    }

    return sample
  }

  // Still frames never change the running transition or clock.
  function snapshot(state: StateId, seconds: number, block?: number) {
    const sample = engineAt(state, block)

    if (props.gaze) {
      sample.setLook(props.gaze(seconds), seconds, 0)
    }

    return sample.sample(seconds)
  }

  let frameAt = props.frozenAt ?? phase
  let currentFrame = props.frozenAt === undefined ? engine.sample(phase) : snapshot(firstState, frameAt)
  const subscribers = new Set<() => void>()

  function subscribe(notify: () => void) {
    subscribers.add(notify)

    return () => {
      subscribers.delete(notify)
    }
  }

  let unitsPerPixel = 0
  let mountedSize: ResizeObserver | null = null

  function measurePixels(width: number) {
    unitsPerPixel = width > 0 ? (HALF_VIEWBOX * 2) / width : 0
  }

  function draw(seconds: number, still?: BotFrame) {
    frameAt = seconds

    const next = still ?? engine.sample(seconds)

    if (!still) {
      lastReportedBlock = -1
      previewState = undefined
      next.eyes = stabilizeEyes(currentFrame.eyes, next.eyes, unitsPerPixel * PIXEL_TOLERANCE)
    }

    currentFrame = next

    for (const notify of subscribers) {
      notify()
    }
  }

  // Allow controls before the first mount. A null root marks a disconnected player until remount.
  let svg: SVGSVGElement | null | undefined
  let unsubscribe: (() => void) | undefined
  let last: number | undefined
  let clock = phase
  let blockStart = clock - elapsed
  let lastReportedBlock = -1
  let previewState: StateId | undefined
  let revision = 0
  let onscreen = true
  let stirring = true
  let redraw = false
  let heldUntil = -Infinity

  function sync() {
    const live =
      svg &&
      props.frozenAt === undefined &&
      (!props.paused || tracking() || stirring) &&
      (props.autoPause === false || (onscreen && document.visibilityState !== 'hidden'))

    if (live && !unsubscribe && typeof requestAnimationFrame !== 'undefined') {
      last = undefined
      unsubscribe = subscribeFrames(props.fps, tick, measure)
    } else if (!live) {
      halt()
    }
  }

  function halt() {
    unsubscribe?.()
    unsubscribe = undefined
  }

  // Ask for another frame, even while the current one is being drawn.
  function requestRedraw() {
    stirring = true
    redraw = true
    sync()
  }

  // A layer can call this on every draw, even after the player settles. Ignore durations
  // that do not move the clock, or a finished transition would keep a paused avatar running.
  function hold(seconds: number) {
    const end = clock + seconds

    if (end > clock) {
      heldUntil = Math.max(heldUntil, end)
      requestRedraw()
    }
  }

  // A callback can synchronously move playback or unmount the avatar.
  function report(state: StateId, moved = false) {
    const active = revision

    if (moved) {
      props.onBlockChange?.(index)
    }

    if (active === revision) {
      props.onElapsedChange?.(elapsed)
    }

    if (active === revision) {
      props.onStateChange?.(state)
    }
  }

  function setPosition(i: number, from: number) {
    revision++
    index = i
    elapsed = Math.max(0, from)
    blockStart = clock - elapsed
    lastReportedBlock = -1
    previewState = undefined
  }

  function apply(i: number, from = 0) {
    const block = props.cycle[i]

    if (!block || !Number.isFinite(from)) {
      return
    }

    setPosition(i, from)
    enterBlock(engine, block.state, blockStart)
    requestRedraw()
    return block.state
  }

  function seek(i: number, offset = 0) {
    if (svg === null) {
      return
    }

    const moved = index !== i
    const state = apply(i, offset)

    if (state) {
      report(state, moved)
    }
  }

  function renderAt(seconds: number) {
    const blocks = props.cycle

    if (svg === null || !blocks.length || !Number.isFinite(seconds)) {
      return
    }

    const position = blockAt(blocks, seconds)
    const state = blocks[position.index]!.state
    const time = offsetOf(blocks, position.index) + position.elapsed
    const preview = ++revision
    const frozenAt = props.frozenAt
    const before = currentFrame
    const frame = snapshot(state, time, position.index)

    // A gaze callback can also redraw the appearance without changing playback.
    if (preview !== revision || frozenAt !== props.frozenAt || currentFrame !== before) {
      return
    }

    // Only a preview reported to a listener can come back as a state update.
    const notify = hasStateListener?.() === false ? undefined : props.onStateChange
    const reported = notify ? position.index : -1

    if (reported !== lastReportedBlock) {
      lastReportedBlock = reported
      notify?.(state)
    }

    if (preview === revision && lastReportedBlock === reported) {
      draw(seconds, frame)
    }
  }

  let pointer: { x: number; y: number } | null = null
  let bounds: DOMRect | undefined
  let halfWidth = 1
  let halfHeight = 1
  let aiming = false
  let releaseUntil = -Infinity
  let turnSince = 0
  let liveGaze = props.gaze

  function onPointerMove(event: PointerEvent) {
    if (event.pointerType === 'touch') {
      return
    }

    pointer = { x: event.clientX, y: event.clientY }
  }

  function onPointerLeave() {
    pointer = null
  }

  function release() {
    if (!aiming) {
      return
    }

    releaseUntil = clock + TURN_TIME

    if (!props.gaze) {
      engine.setLook(null, clock, TURN_TIME)
    }

    hold(TURN_TIME)
    aiming = false
  }

  function tracking() {
    return props.follow && STATE_BY_ID.get(engine.state)?.baseFace
  }

  function measure() {
    bounds = tracking() ? svg?.getBoundingClientRect() : undefined

    if (bounds) {
      halfWidth = Math.max(1, window.innerWidth / 2)
      halfHeight = Math.max(1, window.innerHeight / 2)
    }
  }

  function aim() {
    // A cycle can enter a tracking state after this frame's measurements.
    if (!bounds) {
      measure()
    }

    const box = bounds

    if (!box || box.width === 0 || box.height === 0) {
      return
    }

    if (!aiming) {
      // Continue an active gaze or release from its current pose.
      turnSince = clock < releaseUntil || (props.gaze && clock > phase) ? -Infinity : clock
    }

    engine.setLook(
      lookTarget({
        nx: pointer ? clamp((pointer.x - (box.left + box.width / 2)) / halfWidth, -1, 1) : 0,
        ny: pointer ? clamp((pointer.y - (box.top + box.height / 2)) / halfHeight, -1, 1) : 0,
        turnProgress: easings.easeOutQuint(clamp((clock - turnSince) / TURN_TIME)),
        pointer: pointer !== null,
      }),
      clock,
      // The first 360° target already faces forward. Only smooth subsequent samples.
      clock === turnSince ? 0 : BotEngine.LOOK_MORPH,
    )

    aiming = true
  }

  function detach() {
    pointer = null
    window.removeEventListener('pointermove', onPointerMove)
    document.removeEventListener('pointerleave', onPointerLeave)
  }

  // Allow time spent waiting for the next capped frame, but clamp long stalls.
  function tick(ms: number) {
    const budget = props.fps && props.fps > 0 ? 1 / props.fps : 0

    // Keep the latest timestamp so the next frame counts only new time.
    const previous = last ?? ms
    last = Math.max(previous, ms)
    clock += Math.min((last - previous) / 1000, 0.064 + budget)

    const current = props.cycle[index]

    if (props.playing && !props.paused && current && current.duration > 0) {
      const before = currentFrame
      elapsed = clock - blockStart

      if (elapsed + TIME_EPSILON >= current.duration) {
        const { cycle } = props
        const position = blockAt(cycle, offsetOf(cycle, index) + elapsed)

        // Count boundaries by time, even across laps. Bound the work for tiny durations.
        const end = clock - position.elapsed
        const limit = Math.max(cycle.length, 256)
        let at = blockStart + current.duration

        for (let step = 1; step <= limit && at < end - TIME_EPSILON; step++) {
          const block = cycle[(index + step) % cycle.length]!
          enterBlock(engine, block.state, at)
          at += block.duration
        }

        seek(position.index, position.elapsed)
      } else {
        props.onElapsedChange?.(elapsed)
      }

      // Keep a preview or frozen frame drawn by a playback callback until the next live tick.
      if (!svg || currentFrame !== before) {
        return
      }
    }

    // This frame covers earlier requests. A gaze or layer callback below can ask for another.
    redraw = false

    if (tracking()) {
      aim()
    } else {
      release()

      const { gaze } = props

      if (gaze) {
        const active = revision
        const look = gaze(clock - gazeSince)

        if (active !== revision || props.frozenAt !== undefined) {
          return
        }

        // A script can replace or remove itself. Its last look must not override that change.
        if (props.gaze === gaze) {
          const remaining = Math.max(0, releaseUntil - clock)
          engine.setLook(look, clock, Math.min(remaining, BotEngine.LOOK_MORPH))
        }
      }
    }

    draw(clock)

    if (props.paused && !redraw && !tracking() && clock >= heldUntil && engine.quiet(clock)) {
      stirring = false
      sync()
    }
  }

  function follow() {
    if (props.follow && props.frozenAt === undefined) {
      window.addEventListener('pointermove', onPointerMove)
      document.addEventListener('pointerleave', onPointerLeave)
    } else {
      detach()
      release()
    }
  }

  function updateGaze() {
    if (props.gaze) {
      gazeSince = clock
      requestRedraw()
    } else {
      engine.setLook(null, clock)
      hold(BotEngine.LOOK_MORPH)
    }
  }

  function update(next: AvatarProps) {
    const previous = props
    props = settings(next)

    if (props.fps !== previous.fps) {
      halt()
    }

    if (props.frozenAt === undefined && props.gaze !== liveGaze) {
      liveGaze = props.gaze
      updateGaze()
    }

    const changedFrozenAt = props.frozenAt !== previous.frozenAt

    if (props.follow !== previous.follow || changedFrozenAt) {
      follow()
    }

    // A seek can be echoed back through controlled props. Keep its fractional offset.
    const blocks = props.cycle
    const block = props.block !== undefined && blocks[props.block] ? props.block : undefined
    const moved = block !== undefined && block !== index && block !== previous.block
    const changedCycle = !equalContent(blocks, previous.cycle)
    const leavingCycle = changedCycle && (props.standalone || !blocks.length)
    const refilled = !previous.cycle.length && blocks.length > 0 && !props.standalone

    if (leavingCycle) {
      index = 0
      elapsed = 0
      blockStart = clock
    }

    const current = blocks[index]
    const selected = props.state ?? current?.state ?? 'idle'

    // A parent can render with its old state before echoing the preview from renderAt().
    const preview = blocks[lastReportedBlock]
    const echoed = preview && !changedCycle && !changedFrozenAt && props.state === preview.state
    const changedState = leavingCycle || (props.state !== previous.state && !echoed)
    const resetPreview = changedCycle || changedState || changedFrozenAt

    // A controlled preview can select a different still state without seeking the live player.
    // An update that leaves the state prop alone is not an echo, even if it matches the preview.
    if (changedState) {
      previewState = undefined
    } else if (echoed && props.state !== previous.state) {
      previewState = props.state
    }

    // A new selection cancels pending seek notifications. Redraws and state echoes preserve them.
    // apply() handles the revision change when selecting another block.
    if (leavingCycle || (changedState && engine.state !== selected)) {
      revision++
    }

    if (resetPreview) {
      lastReportedBlock = -1
    }

    // The current pose keeps animating while the cycle is stopped.
    const resuming = props.playing && !props.paused && (!previous.playing || previous.paused)
    const changedBlockState =
      changedCycle && !props.standalone && current && current.state !== previous.cycle[index]?.state
    const selectCurrent = changedBlockState || (resuming && !previous.playing)
    const independentState = changedBlockState && changedState && selected !== current.state

    // Retiming an edited block also applies when playback resumes in this update.
    const requested = resuming ? (props.elapsed ?? elapsed) : elapsed
    const offset =
      changedBlockState && Number.isFinite(requested)
        ? blockAt([current], Math.max(0, requested)).elapsed
        : requested

    let clipped = false
    let applied: StateId | undefined

    if (refilled || moved) {
      applied = apply(block ?? 0)
    } else if (changedCycle && blocks.length && index >= blocks.length) {
      clipped = true
      applied = apply(blocks.length - 1)
    } else if (
      current &&
      !independentState &&
      (offset !== elapsed || (selectCurrent && current.state !== engine.state))
    ) {
      applied = apply(index, offset)
    } else if (changedState) {
      // Retiming the block must not start its animation over a new explicit selection.
      if (independentState && offset !== elapsed && Number.isFinite(offset)) {
        setPosition(index, offset)
        applied = selected
      }

      if (engine.state !== selected) {
        if (props.frozenAt === undefined) {
          engine.setState(selected, clock)
        } else {
          engine.reset(selected, clock)
        }
      }

      // A paused preview can differ from the live pose even when the state already matches.
      requestRedraw()
    }

    // The clock keeps advancing while transitions settle, but block time stays put.
    if (resuming && current && Math.abs(clock - blockStart - elapsed) > TIME_EPSILON) {
      blockStart = clock - elapsed
      engine.setPoseTime(elapsed, clock)
    }

    // Swap the face with its texture, even when the next animation frame is far away.
    const cut = props.cut !== undefined && props.cut !== previous.cut
    const morphAt = cut || props.frozenAt !== undefined ? clock - BotEngine.SHAPE_MORPH : clock

    const changedShape = props.radii !== previous.radii
    const changedFace = !equalContent(props.face, previous.face)

    if (changedShape) {
      engine.setShape(props.radii, morphAt)
    }

    if (changedFace) {
      engine.setExpression(props.face, morphAt)
    }

    if (
      (!cut && (changedShape || changedFace)) ||
      (props.paused && !previous.paused) ||
      (props.frozenAt === undefined && previous.frozenAt !== undefined)
    ) {
      requestRedraw()
    }

    const active = revision
    const frozenAt = props.frozenAt

    if (
      frozenAt !== undefined &&
      (resetPreview || props.gaze !== previous.gaze || changedFace || changedShape || moved)
    ) {
      // A frozen redraw invalidates a preview without superseding a seek in progress.
      lastReportedBlock = -1
      const before = currentFrame

      // Playback can leave the state prop behind, so only an echoed preview overrides the engine.
      const frame = snapshot(previewState ?? engine.state, frozenAt)

      if (active === revision && frozenAt === props.frozenAt && currentFrame === before) {
        draw(frozenAt, frame)
      }
    } else if (cut && frozenAt === undefined) {
      draw(clock)
    }

    sync()

    // A layer can synchronously change playback or destroy the avatar during draw.
    if (active !== revision) {
      return
    }

    if (applied) {
      report(applied, clipped)
    } else if (leavingCycle && !blocks.length && props.frozenAt === undefined) {
      report(selected)
    }
  }

  // Some adapters can dispose their owner before mount returns its cleanup.
  function disconnect() {
    if (svg === null) {
      return
    }

    revision++
    mountedSize?.disconnect()
    mountedSize = null

    if (svg) {
      halt()
      detach()
    }

    svg = null
  }

  function mount(element: SVGSVGElement, onDisplaySize?: (size: number) => void) {
    svg = element

    try {
      // Pixel-dependent layers must also resize while the animation is frozen.
      if (onDisplaySize) {
        mountedSize = observeWidth(element, (width, size) => {
          if (svg === element) {
            measurePixels(width)
            onDisplaySize(size)
          }
        })
      }

      follow()

      if (
        props.frozenAt === undefined &&
        (props.cycle !== defaultBlocks || props.playing || !props.state)
      ) {
        report(engine.state)
      }

      sync()
      return disconnect
    } catch (error) {
      disconnect()
      throw error
    }
  }

  function observe(element: SVGSVGElement) {
    onscreen = true
    sync()

    const observer =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver((entries) => {
            const latest = entries.at(-1)

            if (latest) {
              onscreen = latest.isIntersecting
            }

            sync()
          })

    let size: ResizeObserver | null = null

    function stop() {
      document.removeEventListener('visibilitychange', sync)
      observer?.disconnect()
      size?.disconnect()
    }

    try {
      observer?.observe(element)
      if (!mountedSize) {
        size = observeWidth(element, measurePixels)
      }

      document.addEventListener('visibilitychange', sync)
      return stop
    } catch (error) {
      stop()
      throw error
    }
  }

  return {
    mount,
    disconnect,
    observe,
    update,
    seek,
    renderAt,
    subscribe,
    frame: () => currentFrame,

    clock: () => clock,

    time: () => frameAt,
    hold,
  }
}

export { createPlayer, snapshotCycle }
