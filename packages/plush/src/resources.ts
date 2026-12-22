import type { RenderedEye } from '@meowsora/bloub-core'
import { NOTIF_BLUE } from '@meowsora/bloub-core/internal'
import type { BodySpec, TextureStatus } from './appearance.js'
import type { PlushState } from './catalogue.js'
import { eyeSize } from './motion.js'
import { loadImage } from './image.js'
import { tinted } from './tintImage.js'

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

  return { get, clear, deactivate, failed: () => result === null }
}

function createResources(refresh: () => void) {
  const tint = resource<string>(refresh)
  const eyes = new Map<string, ReturnType<typeof resource<HTMLImageElement>>>()
  const bodies = resource<HTMLImageElement[]>(refresh)
  const dot = resource<string>(refresh)
  const notif = resource<string>(refresh)
  let eyeBodyKey: string | undefined
  let animated = false

  function bodyUrl(key: string, source: string, ink?: string) {
    if (ink === undefined) {
      tint.deactivate()
      return source
    }

    return tint.get(key, () => tinted(source, ink, 'body'))
  }

  function selectEyes(body: BodySpec, current: BodySpec, visible: boolean, live: boolean) {
    const key = visible ? body.key : undefined

    if (key === eyeBodyKey && live === animated) {
      return
    }

    animated = live
    eyeBodyKey = key
    const keep = new Set<string>()

    for (const { pads, href } of [current, body]) {
      for (const { images } of pads) {
        keep.add(href(images.x))
        keep.add(href(images.y))
      }
    }

    // Preserve shared requests across tints and shapes. Drop obsolete asset bases.
    for (const [url, request] of eyes) {
      if (!keep.has(url)) {
        request.clear()
        eyes.delete(url)
      } else if (request.failed()) {
        request.clear()
      }
    }

    // Morphing can briefly need the opposite axis. Prefetch it without blocking the pose.
    if (visible && live) {
      for (const { images } of body.pads) {
        eyeImage(body.href(images.x))
        eyeImage(body.href(images.y))
      }
    }
  }

  function eyeImage(url: string) {
    let request = eyes.get(url)

    if (!request) {
      request = resource<HTMLImageElement>(refresh)
      eyes.set(url, request)
    }

    return request.get(url, () => loadImage(url, null))
  }

  function eyeStatus(
    body: BodySpec,
    pads: BodySpec['pads'],
    frame: readonly RenderedEye[],
    previous?: BodySpec['pads'] | null,
  ) {
    let status: TextureStatus = 'ready'

    for (const eye of frame) {
      const { w, h } = eyeSize(eye)

      if (w <= 0 || h <= 0) {
        continue
      }

      const axis = w >= h ? 'x' : 'y'
      const pad = pads[eye.side]
      const old = previous?.[eye.side]

      const image = eyeImage(body.href(pad.images[axis]))
      const fading = old && old.file !== pad.file ? eyeImage(body.href(old.images[axis])) : true

      if (image === null || fading === null) {
        return 'error'
      }

      if (!image || !fading) {
        status = 'loading'
      }
    }

    return status
  }

  function loadBodies(after: string, warpFrom: string | null) {
    const urls = warpFrom ? [warpFrom, after] : [after]
    return bodies.get(JSON.stringify(urls), () =>
      Promise.all(urls.map((url) => loadImage(url, warpFrom ? 'anonymous' : null))),
    )
  }

  function decorations(state: PlushState | undefined, ball: string, ink: string) {
    return {
      dot: state === 'thinking' ? dot.get(ink + ball, () => tinted(ball, ink, 'ball')) : dot.deactivate(),
      notif:
        state === 'notify' ? notif.get(ball, () => tinted(ball, NOTIF_BLUE, 'ball')) : notif.deactivate(),
    }
  }

  function clear() {
    for (const request of [tint, ...eyes.values(), bodies, dot, notif]) {
      request.clear()
    }

    eyes.clear()
    eyeBodyKey = undefined
  }

  return {
    bodyUrl,
    selectEyes,
    eyeStatus,
    loadBodies,
    bodyFailed: bodies.failed,
    releaseBodies: bodies.clear,
    decorations,
    clear,
  }
}

export { createResources }
