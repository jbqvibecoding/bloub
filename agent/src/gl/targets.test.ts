import { describe, expect, it, vi } from 'vitest'
import { Targets } from './targets.js'

/** A context that offers these numbers of samples and remembers what it is asked for. */
function createContext(offers: Int32Array | null) {
  const multisample = vi.fn()
  const known: Record<string, unknown> = {
    getInternalformatParameter: () => offers,
    renderbufferStorageMultisample: multisample,
  }

  // Constants read as numbers, and every other function creates an object.
  const gl = new Proxy(known, {
    get: (target, name: string) => target[name] ?? (/^[A-Z]/.test(name) ? 1 : () => ({})),
  }) as unknown as WebGL2RenderingContext

  return { gl, multisample }
}

describe('Targets', () => {
  it('takes four samples per pixel, or as many as the driver offers', () => {
    for (const [offers, samples] of [
      [[16, 8, 4, 2], 4],
      [[2], 2],
    ] as const) {
      const { gl, multisample } = createContext(Int32Array.from(offers))
      const targets = new Targets(gl)

      expect(targets.samples).toBe(samples)
      expect(targets.open('solid', 80, 60, true).samples).toBeDefined()
      expect(multisample).toHaveBeenCalledWith(1, samples, 1, 80, 60)
    }
  })

  it('draws straight into the texture without several samples', () => {
    for (const offers of [new Int32Array(), null]) {
      const { gl, multisample } = createContext(offers)
      const targets = new Targets(gl)

      expect(targets.samples).toBe(0)
      expect(targets.open('solid', 80, 60, true).samples).toBeUndefined()
      expect(multisample).not.toHaveBeenCalled()
    }
  })

  it('keeps a picture until a larger one is needed', () => {
    const targets = new Targets(createContext(null).gl)
    const small = targets.open('picture', 80, 60)

    expect(targets.open('picture', 40, 60)).toBe(small)

    const large = targets.open('picture', 60, 90)
    expect(large).not.toBe(small)
    expect([large.width, large.height]).toEqual([80, 90])
  })
})
