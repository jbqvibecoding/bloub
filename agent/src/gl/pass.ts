import { MAX_STROKES, WIRE_POINTS } from '../pose.js'
import type { Pose, WirePose } from '../pose.js'
import type { Ramp } from '../ramp.js'
import type { Program } from './program.js'
import type { Palette, View } from './renderer.js'

/** Looks up a uniform of the current program. Unused ones have no location. */
type Locate = (uniform: string) => WebGLUniformLocation | null

/** Empty the corner of the current framebuffer that a picture takes, and draw only there from now on. */
function openCorner(gl: WebGL2RenderingContext, { width, height }: View) {
  gl.viewport(0, 0, width, height)
  gl.enable(gl.SCISSOR_TEST)
  gl.clearColor(0, 0, 0, 0)

  // Enlarging the picture later blends its edge with what lies beyond, so empty that as well.
  gl.scissor(0, 0, width + 2, height + 2)
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.scissor(0, 0, width, height)
}

/** Lay each part of a picture over the ones before. */
function overlay(gl: WebGL2RenderingContext) {
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
}

/** Make a program current and tell it how body units map to the picture. */
function useProgram(gl: WebGL2RenderingContext, program: Program, view: View): Locate {
  const at: Locate = (uniform) => program.uniforms.get(uniform) ?? null
  gl.useProgram(program.handle)
  gl.uniform4f(
    at('uView'),
    (2 * view.scale) / view.width,
    (-2 * view.scale) / view.height,
    (2 * view.x) / view.width - 1,
    1 - (2 * view.y) / view.height,
  )
  gl.uniform1f(at('uPx'), view.scale)

  return at
}

/** Pass the stretch, the bend and the placement of the body. */
function passBody(gl: WebGL2RenderingContext, at: Locate, { body }: Pose) {
  gl.uniform4f(at('uBody'), body.x, body.y, body.roll, body.lean)
  gl.uniform4f(at('uSquash'), body.sx, body.sy, body.bend, body.dip)
  gl.uniform2f(at('uTurn'), body.turnX, body.turnY)
}

/** Pass everything that parts the fur or dents a smooth body. */
function passForces(gl: WebGL2RenderingContext, at: Locate, { fur, figure }: Pose) {
  gl.uniform4f(at('uRipple'), fur.ripple, 9.5, fur.ripplePhase, figure.y)
  gl.uniform4f(at('uSwirl'), fur.swirl, fur.swirlAngle, 2.4, 0)
  gl.uniform4f(at('uPress'), fur.pressX, fur.pressY, fur.press, 16)
  gl.uniform4fv(at('uStrokes'), fur.strokes, 0, MAX_STROKES * 4)
}

/** Pass the place, the size and the expression of both eyes. */
function passEyes(gl: WebGL2RenderingContext, at: Locate, { eyes }: Pose) {
  const axes = new Float32Array(8)
  const place = new Float32Array(8)
  const shape = new Float32Array(8)

  for (const [i, eye] of eyes.entries()) {
    axes.set([eye.ax, eye.ay, eye.bx, eye.by], i * 4)
    place.set([eye.x, eye.y, eye.width, eye.height], i * 4)
    shape.set([eye.bend, eye.alpha, eye.lid, eye.slant], i * 4)
  }

  gl.uniform4fv(at('uAxes'), axes)
  gl.uniform4fv(at('uPlace'), place)
  gl.uniform4fv(at('uShape'), shape)
}

/** Whether a wire is large and clear enough to draw. */
function isShown(wire: WirePose) {
  return wire.alpha > 0.01 && wire.radius > 0.002
}

/** Box around the middle line of a wire: left, top, right and bottom. */
function measureWire({ points }: WirePose): [number, number, number, number] {
  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity

  for (let i = 0; i < WIRE_POINTS; i++) {
    const x = points[i * 4]!
    const y = points[i * 4 + 1]!
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y)
  }

  return [left, top, right, bottom]
}

/** Mix the shades of a wire from its shares of every tone. */
function blendTones(wire: WirePose, palette: Palette): Ramp {
  const ramp = {
    deep: [0, 0, 0] as [number, number, number],
    base: [0, 0, 0] as [number, number, number],
    tip: [0, 0, 0] as [number, number, number],
    rim: [0, 0, 0] as [number, number, number],
  }

  for (const [i, tone] of palette.tones.entries()) {
    const share = wire.tones[i] ?? 0

    for (const shade of ['deep', 'base', 'tip', 'rim'] as const) {
      for (let channel = 0; channel < 3; channel++) {
        ramp[shade][channel]! += tone[shade][channel]! * share
      }
    }
  }

  return ramp
}

export { blendTones, isShown, measureWire, openCorner, overlay, passBody, passEyes, passForces, useProgram }
export type { Locate }
