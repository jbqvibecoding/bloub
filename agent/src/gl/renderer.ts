import { TAU, clamp, createRng, radiusAtAngle } from '@meowsora/bloub-core/internal'
import { FIBER_STRIDE, SKIN_STRIDE, createSkin, growFur } from '../body.js'
import { MAX_STROKES, WIRE_POINTS } from '../pose.js'
import { RecentCache } from './cache.js'
import { fiberVertex, skinVertex } from './fibers.js'
import {
  EYE_FRAGMENT,
  EYE_SHADOW_FRAGMENT,
  EYE_VERTEX,
  RIBBON_FRAGMENT,
  SHADOW_FRAGMENT,
  SHADOW_VERTEX,
  SKIN_FRAGMENT,
  WIRE_CORE_FRAGMENT,
  WIRE_CORE_VERTEX,
  WIRE_SEGMENTS,
  WIRE_VERTEX,
} from './shaders.js'
import { ROD_VERTEX, SPOTS, SURFACES, SURFACE_VERTEX } from './surface.js'
import type { Figure } from '../figure.js'
import type { AgentMaterial, Pile } from '../materials.js'
import type { Pose, WirePose } from '../pose.js'
import type { Ramp, Rgb } from '../ramp.js'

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

/** Looks up a uniform of the current program. Unused ones have no location. */
type Locate = (uniform: string) => WebGLUniformLocation | null

/** Programs that differ between materials. */
interface Kit {
  body: Program
  eye: Program
  /** Fibers of a furry material. */
  fiber?: Program
  /** Antenna of a smooth material. */
  rod?: Program
}

/** Geometry on the graphics card. */
interface Mesh {
  array: WebGLVertexArrayObject
  buffers: readonly WebGLBuffer[]
  count: number
}

interface SkinMesh extends Mesh {
  /** Places and sizes of the fingerprints or the bubbles. */
  spots: Float32Array
}

/** Fiber counts of long fur to choose from as the avatar grows. */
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

/** Leave fingerprints on the brow, the cheek and the foot: place, size and angle. */
function placeMarks({ radii, y }: Figure) {
  return [
    { angle: -2.35, share: 0.68, size: 0.17, turn: 0.7 },
    { angle: 0.62, share: 0.7, size: 0.15, turn: -0.5 },
    { angle: 2.25, share: 0.72, size: 0.13, turn: 1.9 },
  ].flatMap(({ angle, share, size, turn }) => {
    const radius = radiusAtAngle(radii, angle) * share

    return [Math.cos(angle) * radius, Math.sin(angle) * radius + y, size, turn]
  })
}

/** Scatter bubbles inside the body and away from the outline: place, depth and radius. */
function placeBubbles({ radii, y }: Figure) {
  const random = createRng(0xb0b)

  return Array.from({ length: SPOTS.jelly }, (_, i) => {
    const angle = TAU * ((i * 0.618 + 0.13) % 1)
    const share = Math.sqrt(random()) * 0.8
    const radius = radiusAtAngle(radii, angle) * share
    const depth = Math.sqrt(1 - share * share) * 0.7 * (random() * 1.4 - 0.6)

    return [Math.cos(angle) * radius, Math.sin(angle) * radius + y, depth, 0.018 + random() ** 2 * 0.05]
  }).flat()
}

function placeSpots(figure: Figure) {
  if (figure.surface === 'clay') {
    return placeMarks(figure)
  }

  return figure.surface === 'jelly' ? placeBubbles(figure) : []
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

/** Draw frames with one WebGL context that every avatar on the page shares. */
class FurRenderer {
  /** The surface that holds the latest frame in its lower-left corner. */
  readonly canvas: HTMLCanvasElement
  #gl: WebGL2RenderingContext
  #shadow: Program
  #eyeShadow: Program
  #eye: Program
  #core: Program
  #wire: Program

  /** Programs by material, or `null` for a material that the graphics driver rejects. */
  #kits = new Map<AgentMaterial, Kit | null>()

  #skins = new RecentCache<SkinMesh>((mesh) => this.#delete(mesh))
  #coats = new RecentCache<Mesh>((mesh) => this.#delete(mesh))
  #wires = new RecentCache<Mesh>((mesh) => this.#delete(mesh))
  #empty: WebGLVertexArrayObject

  private constructor(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
    this.canvas = canvas
    this.#gl = gl
    this.#shadow = link(gl, SHADOW_VERTEX, SHADOW_FRAGMENT)
    this.#eyeShadow = link(gl, EYE_VERTEX, EYE_SHADOW_FRAGMENT)
    this.#eye = link(gl, EYE_VERTEX, EYE_FRAGMENT)
    this.#core = link(gl, WIRE_CORE_VERTEX, WIRE_CORE_FRAGMENT)
    this.#wire = link(gl, WIRE_VERTEX, RIBBON_FRAGMENT)
    this.#empty = gl.createVertexArray()!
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

  /**
   * Whether the browser has taken the context away, for example because the graphics driver
   * restarted. Create another renderer then. A restored context would not help, because Chromium
   * keeps copying the last frame from before the loss.
   */
  get lost() {
    return this.#gl.isContextLost()
  }

  /**
   * Compile the shaders and grow the coat of a figure ahead of its first frame, which can take a
   * tenth of a second. The other parameters match those of `draw`.
   */
  prepare(figure: Figure, scale: number, detail = 1) {
    if (this.#kit(figure)) {
      this.#skin(figure)

      if (figure.pile) {
        this.#coat(figure, figure.pile, scale, detail)
      }
    }
  }

  /**
   * Draw one frame. `detail` from 0 to 1 thins the coat on slow devices.
   *
   * @returns `false` when the graphics driver cannot draw this material.
   */
  draw(pose: Pose, palette: Palette, view: View, detail = 1): boolean {
    const gl = this.#gl
    const { canvas } = this
    const { figure } = pose
    const kit = this.#kit(figure)

    if (!kit) {
      return false
    }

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
      this.#drawShadow(pose, palette, view)
    }

    for (const wire of pose.wires) {
      if (wire.alpha > 0.01 && wire.radius > 0.002) {
        if (figure.pile) {
          this.#drawWire(wire, figure.pile, palette, view, detail)
        } else {
          this.#drawRod(wire, kit, palette, view)
        }
      }
    }

    this.#drawBody(pose, kit, palette, view)

    if (figure.pile) {
      this.#drawCoat(pose, figure.pile, kit, palette, view, detail)
    }

    this.#drawEyes(pose, kit, palette, view)
    gl.bindVertexArray(null)

    return true
  }

  /** Release the graphics context. */
  dispose() {
    this.#gl.getExtension('WEBGL_lose_context')?.loseContext()
  }

  #kit({ material, pile, surface }: Figure): Kit | null {
    const known = this.#kits.get(material)

    if (known !== undefined) {
      return known
    }

    const gl = this.#gl
    let kit: Kit | null = null

    try {
      kit = surface
        ? {
            body: link(gl, SURFACE_VERTEX, SURFACES[surface].body),
            eye: link(gl, EYE_VERTEX, SURFACES[surface].eye),
            rod: link(gl, ROD_VERTEX, SURFACES[surface].rod),
          }
        : {
            body: link(gl, skinVertex(pile), SKIN_FRAGMENT),
            eye: this.#eye,
            fiber: link(gl, fiberVertex(pile), RIBBON_FRAGMENT),
          }
    } catch (error) {
      console.error(error)
    }

    this.#kits.set(material, kit)

    return kit
  }

  #upload(target: number, data: Float32Array | Uint16Array) {
    const gl = this.#gl
    const buffer = gl.createBuffer()!
    gl.bindBuffer(target, buffer)
    gl.bufferData(target, data, gl.STATIC_DRAW)

    return buffer
  }

  #delete({ array, buffers }: Mesh) {
    this.#gl.deleteVertexArray(array)

    for (const buffer of buffers) {
      this.#gl.deleteBuffer(buffer)
    }
  }

  #skin(figure: Figure): SkinMesh {
    return this.#skins.get(`${figure.shape} ${figure.material}`, () => {
      const gl = this.#gl
      const { data, indices } = createSkin(figure)
      const stride = SKIN_STRIDE * Float32Array.BYTES_PER_ELEMENT
      const array = gl.createVertexArray()!
      gl.bindVertexArray(array)
      const buffers = [this.#upload(gl.ARRAY_BUFFER, data), this.#upload(gl.ELEMENT_ARRAY_BUFFER, indices)]
      gl.enableVertexAttribArray(0)
      gl.vertexAttribPointer(0, 4, gl.FLOAT, false, stride, 0)
      gl.enableVertexAttribArray(1)
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 16)
      gl.bindVertexArray(null)

      return {
        array,
        buffers,
        count: indices.length,
        spots: new Float32Array(placeSpots(figure)),
      }
    })
  }

  /** Upload fibers with groups of four numbers each. */
  #fibers(data: Float32Array, stride: number): Mesh {
    const gl = this.#gl
    const array = gl.createVertexArray()!
    gl.bindVertexArray(array)
    const buffer = this.#upload(gl.ARRAY_BUFFER, data)

    for (let slot = 0; slot < stride / 4; slot++) {
      gl.enableVertexAttribArray(slot)
      gl.vertexAttribPointer(slot, 4, gl.FLOAT, false, stride * 4, slot * 16)
      gl.vertexAttribDivisor(slot, 1)
    }

    gl.bindVertexArray(null)

    return {
      array,
      buffers: [buffer],
      count: data.length / stride,
    }
  }

  #coat(figure: Figure, pile: Pile, scale: number, detail: number): Mesh {
    const wanted = clamp(scale * scale * 0.8, FUR_LEVELS[0], FUR_LEVELS.at(-1)!) * detail
    const level = FUR_LEVELS.find((each) => each >= wanted * 0.8) ?? FUR_LEVELS.at(-1)!
    const count = Math.round(level * pile.density)

    return this.#coats.get(`${figure.shape} ${figure.material} ${count}`, () =>
      this.#fibers(growFur(figure, pile, count).data, FIBER_STRIDE),
    )
  }

  #use(program: Program, view: View): Locate {
    const gl = this.#gl
    const at = (uniform: string) => program.uniforms.get(uniform) ?? null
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

  #place(at: Locate, { body }: Pose) {
    const gl = this.#gl
    gl.uniform4f(at('uBody'), body.x, body.y, body.roll, body.lean)
    gl.uniform4f(at('uSquash'), body.sx, body.sy, body.bend, body.dip)
    gl.uniform2f(at('uTurn'), body.turnX, body.turnY)
  }

  /** Pass everything that parts the fur or dents a smooth body. */
  #push(at: Locate, { fur, figure }: Pose) {
    const gl = this.#gl
    gl.uniform4f(at('uRipple'), fur.ripple, 9.5, fur.ripplePhase, figure.y)
    gl.uniform4f(at('uSwirl'), fur.swirl, fur.swirlAngle, 2.4, 0)
    gl.uniform4f(at('uPress'), fur.pressX, fur.pressY, fur.press, 16)
    gl.uniform4fv(at('uStrokes'), fur.strokes, 0, MAX_STROKES * 4)
  }

  #shade(at: Locate, ramp: Ramp, { light }: Palette, exposure: number) {
    const gl = this.#gl
    gl.uniform3fv(at('uLight'), light)
    gl.uniform3fv(at('uDeep'), ramp.deep)
    gl.uniform3fv(at('uBase'), ramp.base)
    gl.uniform3fv(at('uTip'), ramp.tip)
    gl.uniform3fv(at('uRim'), ramp.rim)
    gl.uniform1f(at('uExposure'), exposure)
  }

  #drawShadow({ shadow, figure }: Pose, { coat }: Palette, view: View) {
    const gl = this.#gl
    const at = this.#use(this.#shadow, view)
    const [r, g, b] = coat.base

    // Light that passes a pale body would hide its shadow on a white page.
    const luminance = r * 0.2126 + g * 0.7152 + b * 0.0722
    const strength = figure.tint * Math.min(1, 0.3 / Math.max(luminance, 0.01))
    const tint = (channel: number) => (channel * strength) ** (1 / 2.2)
    gl.uniform4f(at('uShadow'), shadow.x, shadow.width, shadow.alpha, 0)
    gl.uniform3f(at('uTint'), tint(r), tint(g), tint(b))
    gl.bindVertexArray(this.#empty)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }

  #drawBody(pose: Pose, kit: Kit, palette: Palette, view: View) {
    const gl = this.#gl
    const { array, count, spots } = this.#skin(pose.figure)
    const at = this.#use(kit.body, view)
    this.#place(at, pose)
    this.#shade(at, palette.coat, palette, pose.fur.exposure)

    if (pose.figure.surface) {
      this.#push(at, pose)
      gl.uniform4fv(at('uSpots'), spots)
    }

    gl.bindVertexArray(array)
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0)
  }

  #drawCoat(pose: Pose, pile: Pile, kit: Kit, palette: Palette, view: View, detail: number) {
    const gl = this.#gl
    const { fur, figure } = pose
    const { array, count } = this.#coat(figure, pile, view.scale, detail)
    const at = this.#use(kit.fiber!, view)
    this.#place(at, pose)
    this.#push(at, pose)
    this.#shade(at, palette.coat, palette, fur.exposure)

    // Fewer fibers must each cover more of the skin.
    const width = clamp(1.0 / Math.sqrt(count), 0.0082 / Math.sqrt(pile.density), 0.05) * pile.width
    gl.uniform4f(at('uFur'), fur.length, fur.lay, fur.clump, width)
    gl.uniform4f(at('uSway'), fur.swayX, fur.swayY, fur.wind, fur.windPhase)

    // Small and thinned coats show more roots than tips. Lighten the roots to keep the same color.
    gl.uniform1f(at('uSoft'), clamp(Math.max((110 - view.scale) / 70, 1 - detail)))
    gl.bindVertexArray(array)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (pile.segments + 1) * 2, count)
  }

  #drawEyes(pose: Pose, kit: Kit, palette: Palette, view: View) {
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

    for (const program of [this.#eyeShadow, kit.eye]) {
      const at = this.#use(program, view)
      this.#place(at, pose)
      gl.uniform4fv(at('uAxes'), axes)
      gl.uniform4fv(at('uPlace'), place)
      gl.uniform4fv(at('uShape'), shape)
      gl.uniform3fv(at('uLight'), palette.light)
      gl.uniform1f(at('uMargin'), program === this.#eyeShadow ? 0.18 : 0.04)
      gl.uniform3fv(at('uDeep'), palette.coat.deep)
      gl.uniform4fv(at('uSocket'), pose.figure.socket)
      gl.uniform3fv(at('uFelt'), palette.felt)
      gl.uniform3fv(at('uFeltShade'), palette.feltShade)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 2)
    }
  }

  /** Draw a wire as a pipe cleaner. */
  #drawWire(wire: WirePose, pile: Pile, palette: Palette, view: View, detail: number) {
    const gl = this.#gl
    const ramp = blendTones(wire, palette)

    // The spiral and the lean along the wire fade out as it closes into a ball.
    const stretch = clamp(wire.length / (wire.radius * 3))

    for (const program of [this.#core, this.#wire]) {
      const at = this.#use(program, view)
      this.#shade(at, ramp, palette, 1)
      gl.uniform4fv(at('uPoints'), wire.points)
      gl.uniform4f(at('uWire'), wire.length, wire.radius, wire.alpha, stretch)

      if (program === this.#core) {
        gl.bindVertexArray(this.#empty)
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, WIRE_POINTS - 1)
      } else {
        // Match the density of the coat over the area the wire covers.
        const area = (wire.length + wire.radius * 3) * wire.radius * view.scale * view.scale
        const wanted = clamp(area * 5 * detail, WIRE_LEVELS[0], WIRE_LEVELS.at(-1)!)
        const count = WIRE_LEVELS.find((level) => level >= wanted * 0.8) ?? WIRE_LEVELS.at(-1)!
        const ball = stretch < 0.5
        const { array } = this.#wires.get(`${count} ${ball}`, () => this.#fibers(growWire(count, ball), 8))
        const width = clamp(6.5 / Math.sqrt(count), 0.13, 0.42)
        gl.uniform4f(at('uTuft'), wire.swayX, wire.swayY, width, pile.wire)
        gl.bindVertexArray(array)
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (WIRE_SEGMENTS + 1) * 2, count)
      }
    }
  }

  /** Draw a wire as a smooth rod. */
  #drawRod(wire: WirePose, kit: Kit, palette: Palette, view: View) {
    const gl = this.#gl
    const at = this.#use(kit.rod!, view)
    const margin = wire.radius * 1.1 + 1.5 / view.scale
    let left = Infinity
    let top = Infinity
    let right = -Infinity
    let bottom = -Infinity

    for (let i = 0; i < WIRE_POINTS; i++) {
      const x = wire.points[i * 4]!
      const y = wire.points[i * 4 + 1]!
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }

    gl.uniform4f(at('uBox'), left - margin, top - margin, right + margin, bottom + margin)
    gl.uniform4fv(at('uPoints'), wire.points)
    gl.uniform4f(at('uWire'), wire.length, wire.radius, wire.alpha, wire.rooted)
    this.#shade(at, blendTones(wire, palette), palette, 1)
    gl.bindVertexArray(this.#empty)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }
}

export { FurRenderer }
export type { Palette, View }
