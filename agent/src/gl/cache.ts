interface Entry<T> {
  value: T
  used: number
}

/** Entries to keep however old they are. */
const SPARE = 8

/** Milliseconds without use after which an entry may make room for another. */
const REST = 10_000

/** Reuse what is expensive to create, and drop what nobody has drawn for a while. */
class RecentCache<T> {
  #entries = new Map<string, Entry<T>>()
  #drop: (value: T) => void

  constructor(drop: (value: T) => void) {
    this.#drop = drop
  }

  get(key: string, create: () => T, now = performance.now()): T {
    const known = this.#entries.get(key)

    if (known) {
      known.used = now

      return known.value
    }

    if (this.#entries.size >= SPARE) {
      for (const [other, { value, used }] of this.#entries) {
        if (now - used > REST) {
          this.#entries.delete(other)
          this.#drop(value)
        }
      }
    }

    const value = create()
    this.#entries.set(key, {
      value,
      used: now,
    })

    return value
  }
}

export { RecentCache }
