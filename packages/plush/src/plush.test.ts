import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { BotEngine, DEFAULT_EXPRESSION, EXPRESSIONS } from '@meowsora/bloub-core'
import {
  EXPRESSION_BY_ID,
  blinkScale,
  SHAPE_BY_ID,
  dotPulse,
  STATE_BY_ID,
} from '@meowsora/bloub-core/internal'
import { ASSET_URLS } from './assets.js'
import {
  BALL,
  GENERIC_PAD,
  PLUSH_CHARACTERS,
  PLUSH_CHARACTER_BY_ID,
  PLUSH_SHAPES,
  PLUSH_STATES,
  shapeBody,
} from './catalogue'
import type { PlushState } from './catalogue'
import {
  ASLEEP_FACE,
  ASLEEP_LOOK,
  NO_DOTS,
  REST_LOOK,
  SHAKE,
  SHAKE_YAW,
  THINK_LOOK,
  Z_LIFE,
  dotsToggle,
  dotsVisibility,
  engineState,
  enter,
  faceGrowth,
  faceOf,
  failedPads,
  NO_PAD_FADE,
  padFadeLevel,
  padFadeToggle,
  FAILED_ASPECT,
  openEye,
  glide,
  LID_BANDS,
  LID_FRINGE,
  LID_SOFT,
  lidMask,
  restCapsule,
  unsquash,
  morphOf,
  shake,
  sleepZs,
  thinkingDots,
} from './motion'
import type { PadFade, DotsTrack } from './motion'
import { STRIP_LENGTH, STRIP_COUNT, TEXTURE_UNITS, padPieces, layoutPad } from './slices'
import type { PadPiece } from './slices'

function filePath(name: string) {
  return fileURLToPath(new URL(`./assets/${name}`, import.meta.url))
}

describe('plush catalogue', () => {
  it('provides a body image for each supported shape', () => {
    expect(PLUSH_SHAPES).toHaveLength(14)
    expect(Object.keys(ASSET_URLS)).toHaveLength(45)

    for (const shape of PLUSH_SHAPES) {
      expect(existsSync(filePath(shapeBody(shape))), shapeBody(shape)).toBe(true)
      expect(ASSET_URLS[shapeBody(shape)], shapeBody(shape)).toBeTruthy()
    }

    expect(existsSync(filePath(BALL))).toBe(true)
  })

  it('provides a body, two pads and a face for each character', () => {
    for (const c of PLUSH_CHARACTERS) {
      expect(SHAPE_BY_ID.has(c.shape), c.id).toBe(true)
      expect(c.ink).toMatch(/^#[0-9a-f]{6}$/)

      for (const name of [c.body, ...c.pads.map((p) => p.file)]) {
        expect(existsSync(filePath(name)), name).toBe(true)
        expect(ASSET_URLS[name], name).toBeTruthy()
      }

      for (const p of c.pads) {
        for (const v of [p.kw, p.kh]) {
          expect(v > 0 && Number.isFinite(v), `${c.id} ${p.file}`).toBe(true)
        }
      }

      expect(c.face.eyes).toHaveLength(2)

      expect(EXPRESSIONS.some((e) => e.id === c.face.id)).toBe(false)
    }

    expect(GENERIC_PAD.dx).toBe(0)
    expect(GENERIC_PAD.dy).toBe(0)
  })

  it('only exposes states that preserve the body', () => {
    for (const s of PLUSH_STATES) {
      const def = STATE_BY_ID.get(engineState(s))!
      expect(def.baseBody, s).toBe(true)
    }
  })
})

describe('plush timings', () => {
  it('match the engine states', () => {
    const source = { asleep: 'sleep', failed: 'idle' } as const

    for (const s of PLUSH_STATES) {
      const id = s === 'asleep' || s === 'failed' ? source[s] : s
      expect(morphOf(s), s).toBe(STATE_BY_ID.get(id)!.morph)
    }
  })

  it('reach the gaze target at the end of the transition', () => {
    const g = glide(REST_LOOK, THINK_LOOK, morphOf('thinking'))
    expect(g(morphOf('thinking'))).toEqual(THINK_LOOK)
    const middle = g(morphOf('thinking') * 0.5)
    expect(middle.mix).toBeGreaterThan(0)
    expect(middle.mix).toBeLessThan(1)
    expect(middle.pitch * middle.mix).toBeCloseTo(THINK_LOOK.pitch * middle.mix)
    expect(g(0)).toEqual(REST_LOOK)
  })

  it('use the thinking state pulse for the dots', () => {
    const track: DotsTrack = {
      ...NO_DOTS,
      phase: 2,
      at: 2,
      from: 0,
      on: true,
    }

    for (let t = 3; t < 6; t += 0.05) {
      const a = thinkingDots(track, t)
      const b = thinkingDots(track, t + 1.5)
      a.forEach((d, i) => {
        expect(b[i]!.r).toBeCloseTo(d.r, 9)
        expect(d.opacity).toBeCloseTo(0.55 + 0.45 * dotPulse(t - 2, i), 9)
      })
    }

    expect(dotsVisibility(track, 2.3)).toBe(1)
  })
})

describe('plush transitions', () => {
  it('keeps the eyes continuous through interrupted states and face changes', () => {
    const faces = [...EXPRESSIONS, ...PLUSH_CHARACTERS.map((c) => c.face)]
    // Short runs interrupt the previous motion. Longer runs include a full shake and sleep.
    const changes: [PlushState, number][] = [
      ['thinking', 24],
      ['failed', 36],
      ['asleep', 18],
      ['wide', 30],
      ['wink', 24],
      ['notify', 120],
      ['failed', 240],
      ['asleep', 240],
      ['idle', 120],
    ]

    for (const shape of ['circle', 'capsule', 'triangle', 'cloud', 'diamond']) {
      const engine = new BotEngine(100, 'idle', SHAPE_BY_ID.get(shape)!.radii)
      const neutral = EXPRESSION_BY_ID.get(DEFAULT_EXPRESSION)!
      let time = 0
      let look = REST_LOOK

      function eyes() {
        return engine
          .sample(time)
          .eyes.flatMap(({ coefficients: [, , , , x, y], w, h, alpha }) => [x, y, w, h, alpha * 100])
      }

      let previous = eyes()

      function advance(state: PlushState, frames: number) {
        const gaze = enter(look, state)
        let maxStep = 0

        for (let i = 1; i <= frames; i++) {
          time += 1 / 240
          look = gaze(i / 240)
          engine.setLook(look, time, 0)
          const current = eyes()
          maxStep = Math.max(maxStep, ...previous.map((value, j) => Math.abs(value - current[j]!)))
          previous = current
        }

        // Bound per-frame displacement independently of the transitions under test.
        expect(maxStep, `${shape} entering ${state} at ${time}s`).toBeLessThan(8)
      }

      for (const [state, frames] of changes) {
        engine.setState(engineState(state), time)
        engine.setExpression(faceOf(state, neutral) ?? neutral, time)
        advance(state, frames)
      }

      for (const face of faces) {
        engine.setExpression(face, time)
        advance('idle', 24)
      }
    }
  })

  it('reverses the thinking fade without resetting dot position or pulse', () => {
    const shown = dotsToggle(NO_DOTS, true, 1, 'thinking')
    const fading = dotsToggle(shown, false, 1.1, 'idle')
    const resumed = dotsToggle(fading, true, 1.15, 'thinking')
    const before = thinkingDots(fading, 1.15)

    expect(before).toHaveLength(3)
    expect(thinkingDots(fading, 1.1)).toEqual(thinkingDots(shown, 1.1))
    expect(thinkingDots(resumed, 1.15)).toEqual(before)
    expect(thinkingDots(resumed, 2)).toEqual(thinkingDots(shown, 2))
  })
})

describe('asleep and failed', () => {
  it('preserve the resting body', () => {
    expect(engineState('asleep')).toBe('idle')
    expect(engineState('failed')).toBe('idle')
  })

  it('use closed eyes without blinks during sleep', () => {
    expect(ASLEEP_FACE.eyes.every((e) => e.w > e.h * 3)).toBe(true)
    const engine = new BotEngine(100, 'idle', null, ASLEEP_FACE)
    engine.setLook(ASLEEP_LOOK, 0, 1 / 60)
    const heights: number[] = []

    for (let t = 0.1; t < 20; t += 1 / 120) {
      for (const e of engine.sample(t).eyes) {
        const [, , c, d] = e.coefficients
        heights.push(Math.hypot(c, d))
      }
    }

    expect(Math.min(...heights) / Math.max(...heights)).toBeGreaterThan(0.85)
  })

  it('preserve the original frame when blink is omitted', () => {
    const implicit = new BotEngine()
    const explicit = new BotEngine()
    implicit.setLook(REST_LOOK, 0)
    explicit.setLook({ ...REST_LOOK, blink: 1 }, 0)

    for (const time of [0, 0.1, 1, 1.481, 1.58, 8]) {
      expect(implicit.sample(time)).toEqual(explicit.sample(time))
    }
  })

  it('start and finish the failure shake at zero', () => {
    expect(shake(0)).toBe(0)
    expect(shake(SHAKE)).toBe(0)
    let maxChange = 0

    for (let t = 0; t < SHAKE; t += 0.005) {
      maxChange = Math.max(maxChange, Math.abs(shake(t)))
    }

    expect(maxChange).toBeGreaterThan(SHAKE_YAW * 0.6)
    expect(maxChange).toBeLessThanOrEqual(SHAKE_YAW)

    const g = enter(REST_LOOK, 'failed')
    expect(g(SHAKE + 1)).toEqual(glide(REST_LOOK, REST_LOOK, morphOf('failed'))(SHAKE + 1))
  })

  it('preserve eye pad proportions on failure', () => {
    const sad = EXPRESSION_BY_ID.get('sad')!
    const bases = [...PLUSH_CHARACTERS.map((c) => c.face), EXPRESSION_BY_ID.get('neutral')!]

    for (const base of bases) {
      const face = faceOf('failed', base)!
      const source = base.eyes[openEye(base)]
      expect(face).toBe(faceOf('failed', base))
      expect(face.split).toBe(base.split)
      expect(face.gaze).toEqual(sad.gaze)
      face.eyes.forEach((eye, i) => {
        expect(eye.w).toBe(source.w)
        const round = source.w / source.h > 0.6 && source.w / source.h < 1.7
        expect(eye.h).toBeCloseTo(round ? source.w / FAILED_ASPECT : source.h, 12)

        expect(eye.w / eye.h < 0.6 || eye.w / eye.h > 1.7).toBe(true)
        expect(eye.tilt).toBe(sad.eyes[i]!.tilt)
        expect(source.w * source.h).toBeGreaterThanOrEqual(base.eyes[i]!.w * base.eyes[i]!.h)
      })
    }

    for (const c of PLUSH_CHARACTERS) {
      const [a, b] = failedPads(c.pads, c.face)
      const p = c.pads[openEye(c.face)]
      expect([a.file, b.file]).toEqual([p.file, p.file])
      expect([a.dx, b.dx]).toEqual([c.pads[0].dx, c.pads[1].dx])
    }
  })

  it('crossfade pads continuously even on interruption', () => {
    const vita = PLUSH_CHARACTER_BY_ID.get('vita')!
    const originalPads = vita.pads
    const sadPads = failedPads(originalPads, vita.face)
    expect(sadPads[1].file).not.toBe(originalPads[1].file)

    const frame = 1 / 240
    // The maximum slope of easeOutQuint is 5.
    const maxStep = (5 * frame) / BotEngine.SHAPE_MORPH
    let fade: PadFade = NO_PAD_FADE

    for (const [time, pads] of [
      [1, originalPads],
      [1.15, sadPads],
      [1.2, originalPads],
    ] as const) {
      const visible = padFadeLevel(fade, time)
      fade = padFadeToggle(fade, pads, time)
      expect(fade.from).toBe(pads)
      expect(padFadeLevel(fade, time)).toBeCloseTo(1 - visible, 10)
      const step = padFadeLevel(fade, time + frame) - (1 - visible)
      expect(step).toBeGreaterThan(0)
      expect(step).toBeLessThanOrEqual(maxStep + 1e-9)
    }

    expect(padFadeLevel(fade, 2.5)).toBe(1)
  })

  it('move sleep symbols upwards within the frame and wrap smoothly', () => {
    const track: DotsTrack = {
      ...NO_DOTS,
      phase: 0,
      at: 0,
      from: 1,
      on: true,
    }

    let previousPads = sleepZs(track, 0)

    for (let t = 1 / 240; t < Z_LIFE * 2; t += 1 / 240) {
      const zs = sleepZs(track, t)

      for (const z of zs) {
        expect(Math.abs(z.x) + z.size / 2 + 0.05).toBeLessThan(1.58)
        expect(Math.abs(z.y) + z.size / 2 + 0.05).toBeLessThan(1.58)
      }

      function sum(l: typeof zs) {
        return l.reduce((a, z) => a + z.opacity, 0)
      }

      expect(Math.abs(sum(zs) - sum(previousPads))).toBeLessThan(0.05)
      previousPads = zs
    }

    const a = sleepZs(track, 7.3)
    const b = sleepZs(track, 7.3 + Z_LIFE)
    expect(b).toHaveLength(a.length)
    a.forEach((z, i) => {
      for (const k of ['x', 'y', 'size', 'opacity'] as const) {
        expect(b[i]![k]).toBeCloseTo(z[k], 9)
      }
    })
  })

  it('scale both the face and the eye gap with eyeScale', () => {
    const engine = new BotEngine(100, 'idle', SHAPE_BY_ID.get('squircle')!.radii)
    const scale = 1.35

    for (let t = 0.5; t < 12; t += 0.37) {
      const eyes = engine.sample(t).eyes.map(({ coefficients: m, w, h }) => ({ m, w, h }))
      expect(eyes).toHaveLength(2)
      expect(faceGrowth(eyes, 1)).toEqual([
        { x: 0, y: 0 },
        { x: 0, y: 0 },
      ])

      const [, , , , x1, y1] = eyes[0]!.m
      const [, , , , x2, y2] = eyes[1]!.m
      const shift = faceGrowth(eyes, scale)
      const dx = x1 - x2 + shift[0]!.x - shift[1]!.x
      const dy = y1 - y2 + shift[0]!.y - shift[1]!.y
      expect(Math.hypot(dx, dy)).toBeCloseTo(scale * Math.hypot(x1 - x2, y1 - y2), 6)

      // The outer edge stays fixed along the direction from the avatar center to the face.
      const angle = Math.atan2(y1 + y2, x1 + x2)
      const ux = Math.cos(angle)
      const uy = Math.sin(angle)

      function edge(k: number, offsets: typeof shift) {
        return Math.max(
          ...eyes.map(({ m: [a, b, c, d, x, y], w, h }, i) => {
            const center = (x + offsets[i]!.x) * ux + (y + offsets[i]!.y) * uy
            return center + (k * Math.hypot(w * (a * ux + b * uy), h * (c * ux + d * uy))) / 2
          }),
        )
      }

      expect(edge(scale, shift)).toBeCloseTo(edge(1, faceGrowth(eyes, 1)), 6)
    }
  })
})

describe('pad slices', () => {
  const R = 100
  const eyePads = [GENERIC_PAD, ...PLUSH_CHARACTERS.flatMap((c) => c.pads)]

  const sizes = new Map<string, [number, number]>()

  for (const face of [...EXPRESSIONS, ...PLUSH_CHARACTERS.map((c) => c.face)]) {
    for (const { w, h } of face.eyes) {
      for (const height of [h * R, h * R * 0.05]) {
        sizes.set(`${w * R}x${height}`, [w * R, height])
      }
    }
  }

  function extent(ms: readonly PadPiece[]): number[] {
    return [
      Math.min(...ms.map((m) => m.x)),
      Math.max(...ms.map((m) => m.x + m.w)),
      Math.min(...ms.map((m) => m.y)),
      Math.max(...ms.map((m) => m.y + m.h)),
    ]
  }

  it('reuses only the latest layout for each pad at the same dimensions and resolution', () => {
    const pad = GENERIC_PAD
    const layout = layoutPad(pad, 20, 42, 1)
    expect(layoutPad(pad, 20, 42, 1)).toBe(layout)
    expect(layoutPad({ ...pad }, 20, 42, 1)).not.toBe(layout)
    expect(layoutPad(pad, 20, 42, 2).pieces).not.toEqual(layout.pieces)
    expect(layoutPad(pad, 20, 42, 1)).not.toBe(layout)
    expect(layoutPad(pad, 21, 42, 1).extent).not.toEqual(layout.extent)
    expect(layoutPad(pad, 21, 21, 1).pieces[0]?.src).toBe('x')
  })

  it('overlaps adjacent paint clips without moving the outer bounds or stretching the texture', () => {
    for (const pad of eyePads) {
      for (const [w, h] of [
        [32, 11],
        [20, 20],
        [8, 56],
      ] as const) {
        const pieces = padPieces(pad, w, h)
        const clips = [...layoutPad(pad, w, h, 1).pieces]
        const axis = w >= h ? 'x' : 'y'
        const length = w >= h ? 'w' : 'h'
        const index = w >= h ? 2 : 3
        expect(extent(clips)).toEqual(extent(pieces).map((value) => expect.closeTo(value, 9)))
        for (const [i, clip] of clips.entries()) {
          const original = pieces[i]!
          const boundary = Number(original.viewBox.split(' ')[index - 2]) / TEXTURE_UNITS
          const first = clip.style!.clipPath.slice('polygon('.length).split(',')[0]!
          const coordinate = first.split(' ')[index - 2]!
          expect(parseFloat(coordinate) / 100).toBeCloseTo(boundary, 5)
          expect(clip.style!.clipPath).toMatch(/fill-box$/)
          const scale = (piece: PadPiece) => piece[length] / Number(piece.viewBox.split(' ')[index])
          expect(scale(clip)).toBeCloseTo(scale(original), 8)
        }

        clips.sort((a, b) => a[axis] - b[axis])
        for (let i = 1; i < clips.length; i++) {
          const previous = clips[i - 1]!
          expect(clips[i]![axis]).toBeLessThan(previous[axis] + previous[length])
        }
      }
    }
  })

  it('use two mirrored halves on round eyes', () => {
    for (const p of eyePads) {
      for (const c of [p.shortSide * R, 37]) {
        const ms = padPieces(p, c, c)
        const Sx = p.kw * c
        const T = Sx + 2 * STRIP_LENGTH * c

        const expected = [
          ['x', -Sx / 2, (-p.kh * c) / 2, Sx / 2, p.kh * c, 0, 0, Sx / 2 / T, 1],
          ['x', 0, (-p.kh * c) / 2, Sx / 2, p.kh * c, (T - Sx / 2) / T, 0, Sx / 2 / T, 1],
        ] as const
        expect(ms).toHaveLength(2)
        ms.forEach((m, i) => {
          const [src, ...v] = expected[i]!
          expect(m.src).toBe(src)
          const vu = [m.x, m.y, m.w, m.h, ...m.viewBox.split(' ').map((v) => Number(v) / TEXTURE_UNITS)]
          v.forEach((x, j) => expect(vu[j]).toBeCloseTo(x, 9))
        })
      }
    }
  })

  it('tiles each eye with continuous texture at every seam', () => {
    for (const pad of eyePads) {
      for (const [size, [w, h]] of sizes) {
        const label = `${pad.file} ${size}`
        const horizontal = w >= h
        const short = Math.min(w, h)
        const extra = Math.abs(w - h)
        const endWidth = (horizontal ? pad.kw : pad.kh) * short
        const cross = (horizontal ? pad.kh : pad.kw) * short
        const texture = endWidth + 2 * STRIP_LENGTH * short
        const stretch = Math.max(1, extra / (2 * STRIP_COUNT * STRIP_LENGTH * short))
        const pieces = padPieces(pad, w, h).sort((a, b) => (horizontal ? a.x - b.x : a.y - b.y))
        expect(pieces.length, label).toBeLessThanOrEqual(2 + 2 * STRIP_COUNT)

        // Full cross-axis coverage and adjacent endpoints rule out both gaps and overlaps.
        let edge = -(endWidth + extra) / 2
        let previous = 0

        for (const piece of pieces) {
          const { x, y, w, h, src, viewBox } = piece
          const [vx, vy, vw, vh] = viewBox.split(' ').map((v) => Number(v) / TEXTURE_UNITS) as [
            number,
            number,
            number,
            number,
          ]
          const start = horizontal ? vx : vy
          const length = horizontal ? vw : vh
          const width = horizontal ? w : h

          expect(src, label).toBe(horizontal ? 'x' : 'y')
          expect(horizontal ? x : y, label).toBeCloseTo(edge, 9)
          expect(horizontal ? y : x, label).toBeCloseTo(-cross / 2, 9)
          expect(horizontal ? h : w, label).toBeCloseTo(cross, 9)
          expect(horizontal ? [vy, vh] : [vx, vw], label).toEqual([0, 1])
          expect(width, label).toBeGreaterThan(0)

          const scale = width / (length * texture)
          expect(Math.min(Math.abs(scale - 1), Math.abs(scale - stretch)), label).toBeLessThan(1e-9)

          // Mirrored strips meet at the same distance from the center of the texture.
          expect(Math.abs(start - 0.5), label).toBeCloseTo(Math.abs(previous - 0.5), 9)
          if (piece !== pieces[0]) {
            expect(Math.min(start, 1 - start) * texture, label).toBeGreaterThanOrEqual(endWidth / 2 - 1e-9)
          }

          previous = start + length
          edge += width
        }

        expect(edge, label).toBeCloseTo((endWidth + extra) / 2, 9)
        expect(previous, label).toBeCloseTo(1, 9)
      }
    }
  })

  it('keeps the outer bounds continuous during expression changes', () => {
    for (const pad of eyePads) {
      const side = pad.shortSide * R

      for (const [size, [w, h]] of sizes) {
        const steps = 100
        const step = Math.max(Math.abs(w - side), Math.abs(h - side)) / steps
        let before = extent(padPieces(pad, side, side))
        let largest = 0

        for (let i = 1; i <= steps; i++) {
          const after = extent(
            padPieces(pad, side + ((w - side) * i) / steps, side + ((h - side) * i) / steps),
          )
          largest = Math.max(largest, ...after.map((v, j) => Math.abs(v - before[j]!)))
          before = after
        }

        expect(largest, `${pad.file} ${size}`).toBeLessThan(2 * step * Math.max(pad.kw, pad.kh) + 1e-9)
      }
    }
  })

  function dimensions(name: string): [number, number] {
    const b = readFileSync(filePath(name))
    const type = b.toString('ascii', 12, 16)

    if (type === 'VP8X') {
      return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)]
    }

    if (type === 'VP8L') {
      const v = b.readUInt32LE(21)

      return [1 + (v & 0x3fff), 1 + ((v >> 14) & 0x3fff)]
    }

    return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]
  }

  it('match the catalogue dimensions of every bitmap', () => {
    for (const p of eyePads) {
      expect(p.file).toBe(p.images.x)

      for (const [name, fw, fh] of [
        [p.images.x, p.kw + 2 * STRIP_LENGTH, p.kh],
        [p.images.y, p.kw, p.kh + 2 * STRIP_LENGTH],
      ] as const) {
        expect(existsSync(filePath(name)), name).toBe(true)
        expect(ASSET_URLS[name], name).toBeTruthy()
        const [W, H] = dimensions(name)
        expect(Math.abs(fw / fh - W / H) * H, name).toBeLessThan(1)
      }
    }
  })
})

describe('eyelids', () => {
  function mul(a: readonly number[], b: readonly number[]) {
    return [
      a[0]! * b[0]! + a[2]! * b[1]!,
      a[1]! * b[0]! + a[3]! * b[1]!,
      a[0]! * b[2]! + a[2]! * b[3]!,
      a[1]! * b[2]! + a[3]! * b[3]!,
    ]
  }

  function eyeConfig(tilt: number, ax: number, ay: number, k: number) {
    const t = (tilt * Math.PI) / 180
    const L0 = mul([ax, 0, 0, ay], [Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t)])

    return mul([1, 0, 0, k], L0)
  }

  const G = { x: 12, y: 2 }
  const I = { x: 20, y: 8 }

  it('omit masks and correction when fully open', () => {
    expect(lidMask(eyeConfig(28, 0.9, 1.05, 1), 1, 1, G, I)).toBeNull()
    expect(unsquash(eyeConfig(28, 0.9, 1.05, 1), 1)).toBeUndefined()
  })

  it('preserve the open eye transform beneath the lid', () => {
    for (const tilt of [-35, -26, 0, 3, 17, 28, 35]) {
      for (const [ax, ay] of [
        [1, 1],
        [0.86, 1.04],
        [1.1, 0.93],
      ] as const) {
        const L0 = eyeConfig(tilt, ax, ay, 1)

        for (const k of [0.06, 0.2, 0.455, 0.8, 0.999]) {
          const L = eyeConfig(tilt, ax, ay, k)
          const C = unsquash([...L, 3, -4], k)!
          expect(C).toHaveLength(4)
          mul(L, C).forEach((v, i) => expect(v).toBeCloseTo(L0[i]!, 9))
        }
      }
    }
  })

  function inside(b: { w: number; h: number; r: number }, x: number, y: number) {
    return (
      Math.hypot(Math.max(0, Math.abs(x) - (b.w - b.r)), Math.max(0, Math.abs(y) - (b.h - b.r))) <=
      b.r + 1e-6
    )
  }

  it('cover the eye continuously through the blink', () => {
    function pose(k: number) {
      return lidMask([...eyeConfig(17, 0.9, 1.05, k), 3, -4], k, 1, G, I)!
    }

    expect([pose(0.5).x, pose(0.5).y]).toEqual([3, -4])

    const opened = pose(1 - 1e-9)
    expect(opened.s).toBeCloseTo(1, 6)
    const core = opened.bands.at(-1)!
    expect(core.alpha).toBe(1)
    expect(inside(core, I.x, I.y)).toBe(true)

    expect(pose(blinkScale(0)).s).toBe(0)

    const fringe = LID_FRINGE * 2 * Math.min(G.x, G.y)
    const mi = pose(blinkScale(0.5)).bands.at(-1)!
    expect(mi.w - G.x - fringe).toBeLessThan(0.1 * (I.x - G.x))
    expect(mi.r - Math.min(G.x, G.y)).toBeCloseTo(mi.w - G.x, 9)

    expect(pose(blinkScale(0)).bands.at(-1)!.w - G.x).toBeCloseTo(fringe, 9)

    let before = pose(blinkScale(0))

    for (let k = blinkScale(0) + 0.002; k < 1; k += 0.002) {
      const p = pose(k)
      expect(p.s).toBeGreaterThan(before.s)
      expect(p.s - before.s).toBeLessThan(0.01)
      p.bands.forEach((b, i) => {
        expect(b.w).toBeGreaterThanOrEqual(before.bands[i]!.w)
        expect(b.w - before.bands[i]!.w).toBeLessThan(0.01 * (I.x + I.y))
      })
      before = p
    }
  })

  it('soften edges with evenly spaced opacity bands', () => {
    const { bands } = lidMask(eyeConfig(0, 1, 1, 0.5), 0.5, 1, G, I)!
    expect(bands).toHaveLength(LID_BANDS)

    for (let i = 1; i < bands.length; i++) {
      const o = bands[i - 1]!.w - bands[i]!.w
      expect(o).toBeCloseTo((LID_SOFT * 2 * Math.min(G.x, G.y)) / LID_BANDS, 9)
      expect(bands[i - 1]!.h - bands[i]!.h).toBeCloseTo(o, 9)
      expect(bands[i - 1]!.r - bands[i]!.r).toBeCloseTo(o, 9)
    }

    let remaining = 1
    bands.forEach((b, i) => {
      remaining *= 1 - b.alpha
      expect(1 - remaining).toBeCloseTo((i + 1) / LID_BANDS, 9)
    })
  })

  it('represent sleepy eyes with a shorter capsule at rest', () => {
    const resting = blinkScale(0.42)

    for (const tilt of [0, 17, -26]) {
      const L = eyeConfig(tilt, 0.95, 1.02, resting)

      expect(lidMask(L, resting, resting, G, I)).toBeNull()
      const t = restCapsule(L, resting, resting, 2 * G.x, 2 * G.y)
      const L0 = eyeConfig(tilt, 0.95, 1.02, 1)
      expect(t.w / (2 * G.x)).toBeCloseTo(Math.hypot(L[0]!, L[1]!) / Math.hypot(L0[0]!, L0[1]!), 9)
      expect(t.h / (2 * G.y)).toBeCloseTo(Math.hypot(L[2]!, L[3]!) / Math.hypot(L0[2]!, L0[3]!), 9)

      const exact = lidMask(eyeConfig(tilt, 0.95, 1.02, resting - 1e-9), resting - 1e-9, resting, G, I)!
      expect(exact.s).toBeCloseTo(1, 6)
      expect(inside(exact.bands.at(-1)!, I.x, I.y)).toBe(true)
      expect(lidMask(eyeConfig(tilt, 0.95, 1.02, blinkScale(0)), blinkScale(0), resting, G, I)!.s).toBe(0)
    }

    expect(restCapsule(eyeConfig(17, 1, 1, 1), 1, 1, 24, 4)).toEqual({ w: 24, h: 4 })
  })
})
