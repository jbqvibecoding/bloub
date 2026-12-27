import { describe, expect, it } from 'vitest'
import { DetailControl } from './detail.js'

/** Run frames for some seconds. The device decides how long each one takes. */
function run(control: DetailControl, seconds: number, device: (detail: number) => number, start = 0) {
  let time = start

  while (time < start + seconds) {
    const step = device(control.detail)
    time += step
    control.measure(time * 1000, step, 60)
  }

  return time
}

/** Every frame waits for the next refresh of a 60 Hz display. */
function display(cost: number) {
  return Math.ceil(cost * 60 - 1e-9) / 60
}

describe('DetailControl', () => {
  it('thins the coat on a slow device until frames arrive on time', () => {
    const control = new DetailControl()
    run(control, 10, (detail) => display(0.03 * detail))

    expect(control.detail).toBeLessThan(0.5)
    expect(display(0.03 * control.detail)).toBeCloseTo(1 / 60)
  })

  it('helps a device that takes most of a second for each frame', () => {
    const control = new DetailControl()
    run(control, 20, (detail) => 0.7 * detail)

    expect(control.detail).toBeLessThan(0.4)
  })

  it('keeps the coat when the system limits the frame rate', () => {
    const control = new DetailControl()
    let thin = 0
    run(control, 120, () => {
      thin += control.detail < 1 ? 1 / 30 : 0

      return 1 / 30
    })

    expect(control.detail).toBe(1)
    expect(thin).toBeLessThan(8)
  })

  it('ignores frames that other work holds up', () => {
    const control = new DetailControl()
    run(control, 10, () => {
      control.skip()

      return 0.3
    })
    expect(control.detail).toBe(1)

    // Only the next frame is left out.
    control.skip()
    run(control, 10, (detail) => display(0.03 * detail))
    expect(control.detail).toBeLessThan(0.5)
  })

  it('ignores pauses and frames that several avatars share', () => {
    const control = new DetailControl()
    let time = run(control, 2, () => 1 / 60)

    for (let i = 0; i < 40; i++) {
      control.measure(time * 1000, 5, 60)
    }

    time = run(control, 2, () => 1 / 60, time)
    control.measure((time + 3) * 1000, 3, 60)
    expect(control.detail).toBe(1)
  })

  it('restores the coat after the load has passed', () => {
    const control = new DetailControl()
    const time = run(control, 5, (detail) => display(0.05 * detail))
    expect(control.detail).toBeLessThan(0.5)

    run(control, 240, () => 1 / 60, time)
    expect(control.detail).toBe(1)
  })
})
