import { TAU, clamp, createRng } from '@meowsora/bloub-core/internal'
import { BODY_RADII, FIBER_STRIDE, createSkin, growFur } from '../body.js'
import { MAX_STROKES, WIRE_POINTS } from '../pose.js'
import {
  EYE_FRAGMENT,
  EYE_SHADOW_FRAGMENT,
  EYE_VERTEX,
  FIBER_SEGMENTS,
  FIBER_VERTEX,
  RIBBON_FRAGMENT,
  SHADOW_FRAGMENT,
  SHADOW_VERTEX,
  SKIN_FRAGMENT,
  SKIN_VERTEX,
  WIRE_CORE_FRAGMENT,
  WIRE_CORE_VERTEX,
  WIRE_SEGMENTS,
  WIRE_VERTEX,
} from './shaders.js'
import type { Ramp, Rgb } from '../ramp.js'
import type { Pose, WirePose } from '../pose.js'

/** Mapping from body units to device pixels. */
interface View {
  /** Drawing size in device pixels. */
  width: number
  height: number
  /** Device pixels per body unit. */
  scale: number
  /** Position of the center of the body, in device pixels from the top left. */
  x: number
  y: number
}

/** Colors for one frame. */
interface Palette {
  coat: Ramp
  /** Shades for the wires: the coat first, then each accent. */
  tones: readonly Ramp[]
  felt: Rgb
  feltShade: Rgb
  /** Direction toward the light. */
  light: readonly [number, number, number]
}

interface Program {
  handle: WebGLProgram
  uniforms: Map<string, WebGLUniformLocation>
}

interface FiberSet {
  array: WebGLVertexArrayObject
  buffer: WebGLBuffer
  count: number
}

/** Fiber counts to choose from as the avatar grows. */
const FUR_LEVELS = [900, 1800, 3600, 6500, 11000, 17000] as const

const WIRE_LEVELS = [220, 500, 1100, 2200] as const

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)!
  gl.shaderSource(shader, source)
  gl.compileShader(shader)

  return shader
}

function link(gl: WebGL2RenderingContext, vertex: string, fragment: string): Program {
  const handle = gl.createProgram()!
  const shaders = [compile(gl, gl.VERTEX_SHADER, vertex), compile(gl, gl.FRAGMENT_SHADER, fragment)]

  for (const shader of shaders) {
    gl.attachShader(handle, shader)
  }

  gl.linkProgram(handle)

  if (!gl.getProgramParameter(handle, gl.LINK_STATUS) && !gl.isContextLost()) {
    const log = shaders.map((shader) => gl.getShaderInfoLog(shader)).join('\n')
    throw new Error(`Avatar shader failed: ${gl.getProgramInfoLog(handle)}\n${log}`)
  }

  for (const shader of shaders) {
    gl.deleteShader(shader)
  }

  const uniforms = new Map<string, WebGLUniformLocation>()
  const count = gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS) as number

  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(handle, i)

    if (info) {
      uniforms.set(info.name.replace('[0]', ''), gl.getUniformLocation(handle, info.name)!)
    }
  }

  return { handle, uniforms }
}

// A position along the wire, two directions around it and a per-fiber twist, sorted back to front.
function growWire(count: number, ball: boolean): Float32Array {
  const random = createRng(0x51f1)
  const fibers = Array.from({ length: count }, (_, i) => {
    const angle = TAU * ((0.5 + i * 0.5698402909980532) % 1)

    return [
      (0.5 + i * 0.7548776662466927) % 1,
      Math.cos(angle),
      Math.sin(angle),
      (random() - 0.5) * 0.9,
      random() * 2 - 1,
      random() * 2 - 1,
      random(),
      0.72 + random() * 0.56 + (random() < 0.05 ? 0.4 : 0),
    ]
  })

  function facing(fiber: number[]) {
    return ball ? fiber[2]! * Math.sqrt(1 - (fiber[0]! * 2 - 1) ** 2) : fiber[2]!
  }

  fibers.sort((a, b) => facing(a) - facing(b))

  return new Float32Array(fibers.flat())
}

/** Draw furry frames with one WebGL context that every avatar on the page shares. */
class FurRenderer {
  /** The surface that holds the latest frame in its lower-left corner. */
  readonly canvas: HTMLCanvasElement
  #gl: WebGL2RenderingContext
  #programs = new Map<string, Program>()
  #skin: { array: WebGLVertexArrayObject; count: number } | null = null
  #furs = new Map<number, FiberSet>()
  #wires = new Map<number, FiberSet>()
  #balls = new Map<number, FiberSet>()
  #empty: WebGLVertexArrayObject | null = null
  #ready = false

  private constructor(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
    this.canvas = canvas
    this.#gl = gl
    this.#prepare()
    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault()
      this.#ready = false
    })
    canvas.addEventListener('webglcontextrestored', () => this.#prepare())
  }

  /** Create a renderer, or return `null` when WebGL 2 is unavailable. */
  static create(): FurRenderer | null {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: true,
      powerPreference: 'low-power',
    })

    if (!gl) {
      return null
    }

    try {
      return new FurRenderer(canvas, gl)
    } catch (error) {
      gl.getExtension('WEBGL_lose_context')?.loseContext()
      console.error(error)

      return null
    }
  }

  /** Whether the browser has taken the context away. It may come back later. */
  get lost() {
    return !this.#ready || this.#gl.isContextLost()
  }

  #prepare() {
    const gl = this.#gl
    this.#furs.clear()
    this.#wires.clear()
    this.#balls.clear()
    this.#programs = new Map([
      ['shadow', link(gl, SHADOW_VERTEX, SHADOW_FRAGMENT)],
      ['skin', link(gl, SKIN_VERTEX, SKIN_FRAGMENT)],
      ['fiber', link(gl, FIBER_VERTEX, RIBBON_FRAGMENT)],
      ['eyeShadow', link(gl, EYE_VERTEX, EYE_SHADOW_FRAGMENT)],
      ['eye', link(gl, EYE_VERTEX, EYE_FRAGMENT)],
      ['core', link(gl, WIRE_CORE_VERTEX, WIRE_CORE_FRAGMENT)],
      ['wire', link(gl, WIRE_VERTEX, RIBBON_FRAGMENT)],
    ])
    this.#empty = gl.createVertexArray()
    const skin = createSkin(BODY_RADII)
    const array = gl.createVertexArray()!
    gl.bindVertexArray(array)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, skin.data, gl.STATIC_DRAW)

    for (const slot of [0, 1]) {
      gl.enableVertexAttribArray(slot)
      gl.vertexAttribPointer(slot, 3, gl.FLOAT, false, 24, slot * 12)
    }

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, skin.indices, gl.STATIC_DRAW)
    gl.bindVertexArray(null)
    this.#skin = { array, count: skin.indices.length }
    this.#ready = true
  }

  #fibers(cache: Map<number, FiberSet>, count: number, stride: number, grow: () => Float32Array): FiberSet {
    const cached = cache.get(count)

    if (cached) {
      return cached
    }

    const gl = this.#gl
    const array = gl.createVertexArray()!
    const buffer = gl.createBuffer()!
    gl.bindVertexArray(array)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, grow(), gl.STATIC_DRAW)

    for (let slot = 0; slot < stride / 4; slot++) {
      gl.enableVertexAttribArray(slot)
      gl.vertexAttribPointer(slot, 4, gl.FLOAT, false, stride * 4, slot * 16)
      gl.vertexAttribDivisor(slot, 1)
    }

    gl.bindVertexArray(null)
    const set = { array, buffer, count }
    cache.set(count, set)

    return set
  }

  #use(name: string, view: View) {
    const gl = this.#gl
    const program = this.#programs.get(name)!
    gl.useProgram(program.handle)
    const at = (uniform: string) => program.uniforms.get(uniform) ?? null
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

  #body(at: (uniform: string) => WebGLUniformLocation | null, { body }: Pose) {
    const gl = this.#gl
    gl.uniform4f(at('uBody'), body.x, body.y, body.roll, body.lean)
    gl.uniform4f(at('uSquash'), body.sx, body.sy, body.bend, body.dip)
    gl.uniform2f(at('uTurn'), body.turnX, body.turnY)
  }

  /** Draw one frame. `detail` from 0 to 1 thins the coat on slow devices. */
  draw(pose: Pose, palette: Palette, view: View, detail = 1) {
    const gl = this.#gl
    const { canvas } = this

    if (canvas.width < view.width || canvas.height < view.height) {
      canvas.width = Math.max(canvas.width, view.width)
      canvas.height = Math.max(canvas.height, view.height)
    }

    gl.viewport(0, 0, view.width, view.height)
    gl.enable(gl.SCISSOR_TEST)
    gl.scissor(0, 0, view.width, view.height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

    if (pose.shadow.alpha > 0.002) {
      const at = this.#use('shadow', view)
      gl.bindVertexArray(this.#empty)
      gl.uniform4f(at('uShadow'), pose.shadow.x, pose.shadow.width, pose.shadow.alpha, 0)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }

    for (const wire of pose.wires) {
      if (wire.alpha > 0.01 && wire.radius > 0.002) {
        this.#drawWire(wire, palette, view, detail)
      }
    }

    this.#drawSkin(pose, palette, view)
    this.#drawFur(pose, palette, view, detail)
    this.#drawEyes(pose, palette, view)
    gl.bindVertexArray(null)
  }

  #drawSkin(pose: Pose, palette: Palette, view: View) {
    const gl = this.#gl
    const at = this.#use('skin', view)
    this.#body(at, pose)
    gl.uniform3fv(at('uLight'), palette.light)
    gl.uniform3fv(at('uDeep'), palette.coat.deep)
    gl.uniform3fv(at('uBase'), palette.coat.base)
    gl.uniform1f(at('uExposure'), pose.fur.exposure)
    gl.bindVertexArray(this.#skin!.array)
    gl.drawElements(gl.TRIANGLES, this.#skin!.count, gl.UNSIGNED_SHORT, 0)
  }

  #drawFur(pose: Pose, palette: Palette, view: View, detail: number) {
    const gl = this.#gl
    const { fur } = pose
    const wanted = clamp(view.scale * view.scale * 0.8, FUR_LEVELS[0], FUR_LEVELS.at(-1)!) * detail
    const count = FUR_LEVELS.find((level) => level >= wanted * 0.8) ?? FUR_LEVELS.at(-1)!
    const set = this.#fibers(this.#furs, count, FIBER_STRIDE, () => growFur(BODY_RADII, count).data)
    const at = this.#use('fiber', view)
    this.#body(at, pose)

    // Fewer fibers must each cover more of the skin.
    const width = clamp(1.0 / Math.sqrt(count), 0.0082, 0.05)
    gl.uniform4f(at('uFur'), fur.length, fur.lay, fur.clump, width)
    gl.uniform4f(at('uSway'), fur.swayX, fur.swayY, fur.wind, fur.windPhase)
    gl.uniform4f(at('uRipple'), fur.ripple, 9.5, fur.ripplePhase, 0)
    gl.uniform4f(at('uSwirl'), fur.swirl, fur.swirlAngle, 2.4, 0)
    gl.uniform4f(at('uPress'), fur.pressX, fur.pressY, fur.press, 16)
    gl.uniform4fv(at('uStrokes'), fur.strokes, 0, MAX_STROKES * 4)
    gl.uniform3fv(at('uLight'), palette.light)
    gl.uniform3fv(at('uDeep'), palette.coat.deep)
    gl.uniform3fv(at('uBase'), palette.coat.base)
    gl.uniform3fv(at('uTip'), palette.coat.tip)
    gl.uniform3fv(at('uRim'), palette.coat.rim)
    gl.uniform1f(at('uExposure'), fur.exposure)

    // Small and thinned coats show more roots than tips. Lighten the roots to keep the same color.
    gl.uniform1f(at('uSoft'), clamp(Math.max((110 - view.scale) / 70, 1 - detail)))
    gl.bindVertexArray(set.array)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (FIBER_SEGMENTS + 1) * 2, count)
  }

  #drawEyes(pose: Pose, palette: Palette, view: View) {
    const gl = this.#gl
    const axes = new Float32Array(8)
    const place = new Float32Array(8)
    const shape = new Float32Array(8)

    for (const [i, eye] of pose.eyes.entries()) {
      axes.set([eye.ax, eye.ay, eye.bx, eye.by], i * 4)
      place.set([eye.x, eye.y, eye.width, eye.height], i * 4)
      shape.set([eye.bend, eye.alpha, eye.lid, eye.slant], i * 4)
    }

    gl.bindVertexArray(this.#empty)

    for (const name of ['eyeShadow', 'eye']) {
      const at = this.#use(name, view)
      this.#body(at, pose)
      gl.uniform4fv(at('uAxes'), axes)
      gl.uniform4fv(at('uPlace'), place)
      gl.uniform4fv(at('uShape'), shape)
      gl.uniform3fv(at('uLight'), palette.light)
      gl.uniform1f(at('uMargin'), name === 'eye' ? 0.04 : 0.18)
      gl.uniform3fv(at('uDeep'), palette.coat.deep)
      gl.uniform3fv(at('uFelt'), palette.felt)
      gl.uniform3fv(at('uFeltShade'), palette.feltShade)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 2)
    }
  }

  #drawWire(wire: WirePose, palette: Palette, view: View, detail: number) {
    const gl = this.#gl
    const deep = [0, 0, 0]
    const base = [0, 0, 0]
    const tip = [0, 0, 0]

    for (const [i, tone] of palette.tones.entries()) {
      const share = wire.tones[i] ?? 0

      for (let channel = 0; channel < 3; channel++) {
        deep[channel]! += tone.deep[channel]! * share
        base[channel]! += tone.base[channel]! * share
        tip[channel]! += tone.tip[channel]! * share
      }
    }

    for (const name of ['core', 'wire']) {
      const at = this.#use(name, view)
      gl.uniform4fv(at('uPoints'), wire.points)
      // The spiral and the lean along the wire fade out as it closes into a ball.
      const stretch = clamp(wire.length / (wire.radius * 3))
      gl.uniform4f(at('uWire'), wire.length, wire.radius, wire.alpha, stretch)
      gl.uniform3fv(at('uDeep'), deep)
      gl.uniform3fv(at('uBase'), base)

      if (name === 'core') {
        gl.bindVertexArray(this.#empty)
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, WIRE_POINTS - 1)
      } else {
        // Match the density of the coat over the area the wire covers.
        const area = (wire.length + wire.radius * 3) * wire.radius * view.scale * view.scale
        const wanted = clamp(area * 5 * detail, WIRE_LEVELS[0], WIRE_LEVELS.at(-1)!)
        const count = WIRE_LEVELS.find((level) => level >= wanted * 0.8) ?? WIRE_LEVELS.at(-1)!
        const ball = stretch < 0.5
        const set = this.#fibers(ball ? this.#balls : this.#wires, count, 8, () => growWire(count, ball))
        gl.uniform4f(at('uTuft'), wire.swayX, wire.swayY, clamp(6.5 / Math.sqrt(count), 0.13, 0.42), 0)
        gl.uniform3fv(at('uLight'), palette.light)
        gl.uniform3fv(at('uTip'), tip)
        gl.bindVertexArray(set.array)
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (WIRE_SEGMENTS + 1) * 2, count)
      }
    }
  }

  /** Release the graphics context. */
  dispose() {
    this.#gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}

export { FurRenderer }
export type { Palette, View }
