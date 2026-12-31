import { FurRenderer } from './renderer.js'

/** The part of a renderer that the pool manages. */
type Resource = Pick<FurRenderer, 'lost' | 'dispose'>

/** Milliseconds before the first attempt to replace a lost renderer. */
const RETRY = 1000

/** Milliseconds without trouble after which the wait starts over. */
const CALM = 600_000

/** Milliseconds between two attempts while the browser refuses to create a renderer. */
const REFUSED = 30_000

/** Share one renderer, and replace it after the browser has taken its context away. */
class RendererPool<T extends Resource = FurRenderer> {
  #create: () => T | null
  #renderer: T | null = null
  #born = 0
  #next = -Infinity
  #wait = RETRY

  constructor(create: () => T | null) {
    this.#create = create
  }

  /** The renderer to use now, or `null` while WebGL 2 is unavailable. Ask again for every frame. */
  get(now = performance.now()): T | null {
    if (this.#renderer?.lost) {
      this.release()

      if (now - this.#born > CALM) {
        this.#wait = RETRY
      }

      // Wait longer after every loss. Drawing must not bring down the graphics process in a loop.
      this.#next = now + this.#wait
      this.#wait *= 4
    }

    if (!this.#renderer && now >= this.#next) {
      this.#renderer = this.#create()
      this.#born = now
      this.#next = now + REFUSED
    }

    return this.#renderer
  }

  /** Milliseconds until `get` tries again after a failure. */
  delay(now = performance.now()) {
    return this.#renderer ? 0 : Math.max(0, this.#next - now)
  }

  /** Give the context back. Browsers limit how many can exist at once. */
  release() {
    if (this.#renderer) {
      this.#renderer.dispose()
      this.#renderer = null
      this.#next = -Infinity
    }
  }
}

/** Create the pool that all avatars on a page share. */
function createFurPool() {
  return new RendererPool(() => FurRenderer.create())
}

export { RendererPool, createFurPool }
