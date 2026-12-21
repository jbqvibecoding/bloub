import { NOTIF_BLUE } from '@meowsora/bloub-core/internal'
import type { BodySpec } from './appearance.js'
import type { PlushState } from './catalogue.js'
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

  function get(id: string, load: () => Promise<T>, retryFailed = false) {
    if (id !== key || (retryFailed && result === null)) {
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

function createResources(refresh: () => void) {
  const tint = resource<string>(refresh)
  const eyes = resource<HTMLImageElement[]>(refresh)
  const bodies = resource<HTMLImageElement[]>(refresh)
  const dot = resource<string>(refresh)
  const notif = resource<string>(refresh)
  let eyeBodyKey: string | undefined

  function bodyUrl(key: string, source: string, ink?: string) {
    if (ink === undefined) {
      tint.deactivate()
      return source
    }

    return tint.get(key, () => tinted(source, ink, 'body'))
  }

  function eyesReady({ key, pads, href }: BodySpec, visible: boolean) {
    if (!visible) {
      eyes.deactivate()
      return true
    }

    // Custom bodies share eye files. A new selection retries only failed requests.
    const changedBody = key !== eyeBodyKey
    eyeBodyKey = key
    const names = new Set(pads.flatMap(({ images }) => [images.x, images.y]))
    const files = Array.from(names, href)
    return !!eyes.get(
      JSON.stringify(files),
      () => Promise.all(files.map((file) => loadImage(file, null))),
      changedBody,
    )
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
    for (const request of [tint, eyes, bodies, dot, notif]) {
      request.clear()
    }
  }

  return { bodyUrl, eyesReady, loadBodies, releaseBodies: bodies.clear, decorations, clear }
}

export { createResources }
