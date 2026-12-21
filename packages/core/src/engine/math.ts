type Easing = (t: number) => number

const TAU = Math.PI * 2

function clamp(v: number, lo = 0, hi = 1) {
  return v < lo ? lo : v > hi ? hi : v
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t
}

const easings = {
  easeOutCubic: (t: number) => 1 - (1 - t) ** 3,

  easeInOutCubic: (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),

  easeOutQuint: (t: number) => 1 - (1 - t) ** 5,
} satisfies Record<string, Easing>

function loopNoise(t: number, period: number, seed = 0): number {
  const p = (t / period) * TAU

  return (
    0.55 * Math.sin(p + seed) +
    0.3 * Math.sin(2 * p + seed * 1.7 + 1.1) +
    0.15 * Math.sin(3 * p + seed * 2.3 + 2.4)
  )
}

function createRng(seed: number) {
  let a = seed >>> 0

  return () => {
    a = (a + 0x6d2b79f5) >>> 0

    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function r2(v: number) {
  return Math.round(v * 100) / 100
}

// Keep SVG transforms and opacities stable across server and browser math implementations.
function r4(value: number) {
  return Math.round(value * 10000) / 10000
}

export { TAU, clamp, lerp, easings, loopNoise, createRng, r2, r4 }
