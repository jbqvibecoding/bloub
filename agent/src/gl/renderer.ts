import { TAU, clamp, createRng, radiusAtAngle } from '@meowsora/bloub-core/internal'
import { SKIN_STRIDE, createSkin, growFur } from '../body.js'
import { dyePalette } from '../doodle/dyes.js'
import { WIRE_POINTS } from '../pose.js'
import { Atlas } from './atlas.js'
import { RecentCache } from './cache.js'
import { adaptToClay } from './clay.js'
import { fiberVertex, skinVertex } from './fibers.js'
import { blendTones, isShown, measureWire, passBody, passEyes, passForces, useProgram } from './pass.js'
import { link } from './program.js'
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
import { StyleStage } from './stage.js'
import { ROD_VERTEX, SPOTS, SURFACES, SURFACE_VERTEX } from './surface.js'
import type { Figure } from '../figure.js'
import type { InkName } from '../looks.js'
import type { Pile } from '../materials.js'
import type { Pose, WirePose } from '../pose.js'
import type { Ramp, Rgb } from '../ramp.js'
import type { Locate } from './pass.js'
import type { Program } from './program.js'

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
  /** Further colors of the art style. */
  inks: Readonly<Partial<Record<InkName, Rgb>>>
  /** Whether the app chose the coat. The art style brings its own colors otherwise. */
  chosen: boolean
  /** Shades of every dye of a drawing. */
  dyes?: readonly Ramp[]
}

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

interface CoatMesh extends Mesh {
  /** Fibers that the default body would have. Their width depends on it. */
  density: number
}

/** Fiber counts of long fur to choose from as the avatar grows. */
const FUR_LEVELS = [900, 1800, 3600, 6500, 11000, 17000] as const

const WIRE_LEVELS = [220, 500, 1100, 2200] as const

/** Point on the way from the middle of a body to its edge. A drawing uses the largest ball in it. */
function placeInside({ clay, radii, y }: Figure, angle: number, share: number): [x: number, y: number] {
  const radius = (clay ? clay.disc.radius : radiusAtAngle(radii, angle)) * share

  return [
    Math.cos(angle) * radius + (clay?.disc.x ?? 0),
    Math.sin(angle) * radius + (clay?.disc.y ?? 0) + y,
  ]
}

/** Leave fingerprints on the brow, the cheek and the foot: place, size and angle. */
function placeMarks(figure: Figure) {
  return [
    { angle: -2.35, share: 0.68, size: 0.17, turn: 0.7 },
    { angle: 0.62, share: 0.7, size: 0.15, turn: -0.5 },
    { angle: 2.25, share: 0.72, size: 0.13, turn: 1.9 },
  ].flatMap(({ angle, share, size, turn }) => [
    ...placeInside(figure, angle, share),
    size * Math.min(1, (figure.clay?.disc.radius ?? 1) / 0.75),
    turn,
  ])
}

/** Scatter bubbles inside the body and away from the outline: place, depth and radius. */
function placeBubbles(figure: Figure) {
  const random = createRng(0xb0b)

  return Array.from({ length: SPOTS.jelly }, (_, i) => {
    const angle = TAU * ((i * 0.618 + 0.13) % 1)
    const share = Math.sqrt(random()) * 0.8
    const depth = Math.sqrt(1 - share * share) * 0.7 * (random() * 1.4 - 0.6)

    return [...placeInside(figure, angle, share), depth, 0.018 + random() ** 2 * 0.05]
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
  #atlas: Atlas
  #stage: StyleStage

  /** Programs by material, or `null` for a material that the graphics driver rejects. */
  #kits = new Map<string, Kit | null>()

  #skins = new RecentCache<SkinMesh>((mesh) => this.#delete(mesh))
  #coats = new RecentCache<CoatMesh>((mesh) => this.#delete(mesh))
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
    this.#atlas = new Atlas(gl)
    this.#stage = new StyleStage(gl, this.#atlas, (...frame) => this.#paint(...frame))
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
   * Start to build what a figure needs for its art style, and tell whether it is ready. Browsers do
   * this in the background, so ask again later instead of holding up a frame.
   */
  prepare(figure: Figure): boolean {
    return !figure.look || this.#stage.prepare(figure)
  }

  /**
   * Draw one frame. The first one of a figure takes longer, because its coat has to grow and its
   * shaders have to compile. `detail` from 0 to 1 thins the coat on slow devices.
   *
   * @returns `false` when the graphics driver cannot draw this material or this art style.
   */
  draw(pose: Pose, palette: Palette, view: View, detail = 1): boolean {
    const { canvas } = this
    const { look } = pose.figure

    if (canvas.width < view.width || canvas.height < view.height) {
      canvas.width = Math.max(canvas.width, view.width)
      canvas.height = Math.max(canvas.height, view.height)
    }

    const colors = dyePalette(palette, pose.figure)

    return look
      ? this.#stage.draw(pose, look, colors, view, detail)
      : this.#paint(pose, colors, view, detail)
  }

  /** Wait until the last frame is ready. Browsers draw in the background otherwise. */
  finish() {
    const gl = this.#gl
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
  }

  /** Give back the memory of a large picture. The next one makes room for itself. */
  shrink() {
    this.canvas.width = 1
    this.canvas.height = 1
  }

  /** Release the graphics context. */
  dispose() {
    this.#gl.getExtension('WEBGL_lose_context')?.loseContext()
  }

  /** Draw the character in its material into the current framebuffer. */
  #paint(pose: Pose, palette: Palette, view: View, detail: number): boolean {
    const gl = this.#gl
    const { figure } = pose
    const kit = this.#kit(figure)

    if (!kit) {
      return false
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

    if (!figure.clay?.isCrowded) {
      this.#drawWires(pose, kit, palette, view, detail)
    }

    this.#drawBody(pose, kit, palette, view)

    if (figure.pile) {
      this.#drawCoat(pose, figure.pile, kit, palette, view, detail)
    }

    if (figure.clay?.isCrowded) {
      this.#drawWires(pose, kit, palette, view, detail)
    }

    this.#drawEyes(pose, kit, palette, view)
    gl.bindVertexArray(null)

    return true
  }

  #drawWires({ figure: { pile }, wires }: Pose, kit: Kit, palette: Palette, view: View, detail: number) {
    for (const wire of wires) {
      if (isShown(wire)) {
        if (pile) {
          this.#drawWire(wire, pile, palette, view, detail)
        } else {
          this.#drawRod(wire, kit, palette, view)
        }
      }
    }
  }

  #kit({ clay, material, pile, surface }: Figure): Kit | null {
    const key = clay ? `${material} clay` : material
    const adapt = (source: string) => (clay ? adaptToClay(source, 'material') : source)
    const known = this.#kits.get(key)

    if (known !== undefined) {
      return known
    }

    const gl = this.#gl
    let kit: Kit | null = null

    try {
      kit = surface
        ? {
            body: link(gl, SURFACE_VERTEX, adapt(SURFACES[surface].body)),
            eye: link(gl, EYE_VERTEX, SURFACES[surface].eye),
            rod: link(gl, ROD_VERTEX, SURFACES[surface].rod),
          }
        : {
            body: link(gl, adapt(skinVertex(pile)), SKIN_FRAGMENT),
            eye: this.#eye,
            fiber: link(gl, adapt(fiberVertex(pile)), RIBBON_FRAGMENT),
          }
    } catch (error) {
      console.error(error)
    }

    this.#kits.set(key, kit)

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
    return this.#skins.get(`${figure.outline} ${figure.material}`, () => {
      const gl = this.#gl
      const { data, indices, ...skin } = createSkin(figure)
      const stride = skin.stride * Float32Array.BYTES_PER_ELEMENT
      const array = gl.createVertexArray()!
      gl.bindVertexArray(array)
      const buffers = [this.#upload(gl.ARRAY_BUFFER, data), this.#upload(gl.ELEMENT_ARRAY_BUFFER, indices)]
      gl.enableVertexAttribArray(0)
      gl.vertexAttribPointer(0, 4, gl.FLOAT, false, stride, 0)
      gl.enableVertexAttribArray(1)
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 16)

      if (skin.stride > SKIN_STRIDE) {
        gl.enableVertexAttribArray(2)
        gl.vertexAttribPointer(2, 1, gl.FLOAT, false, stride, SKIN_STRIDE * 4)
      }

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

  #coat(figure: Figure, pile: Pile, scale: number, detail: number): CoatMesh {
    const wanted = clamp(scale * scale * 0.8, FUR_LEVELS[0], FUR_LEVELS.at(-1)!) * detail
    const level = FUR_LEVELS.find((each) => each >= wanted * 0.8) ?? FUR_LEVELS.at(-1)!
    const density = Math.round(level * pile.density)

    return this.#coats.get(`${figure.outline} ${figure.material} ${density}`, () => {
      const { data, stride } = growFur(figure, pile, density)

      return {
        ...this.#fibers(data, stride),
        density,
      }
    })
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
    const at = useProgram(gl, this.#shadow, view)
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
    const at = useProgram(gl, kit.body, view)
    passBody(gl, at, pose)
    this.#shade(at, palette.coat, palette, pose.fur.exposure)

    if (pose.figure.clay) {
      this.#atlas.passMap(at, pose.figure)
      this.#atlas.passDyes(at, pose.figure, palette)
    }

    if (pose.figure.surface) {
      passForces(gl, at, pose)
      gl.uniform4fv(at('uSpots'), spots)
    }

    gl.bindVertexArray(array)
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0)
  }

  #drawCoat(pose: Pose, pile: Pile, kit: Kit, palette: Palette, view: View, detail: number) {
    const gl = this.#gl
    const { fur, figure } = pose
    const { array, count, density } = this.#coat(figure, pile, view.scale, detail)
    const at = useProgram(gl, kit.fiber!, view)
    passBody(gl, at, pose)
    passForces(gl, at, pose)
    this.#shade(at, palette.coat, palette, fur.exposure)
    this.#atlas.passDyes(at, figure, palette)

    // Fewer fibers must each cover more of the skin.
    const width = clamp(1.0 / Math.sqrt(density), 0.0082 / Math.sqrt(pile.density), 0.05) * pile.width
    gl.uniform4f(at('uFur'), fur.length, fur.lay, fur.clump, width)
    gl.uniform4f(at('uSway'), fur.swayX, fur.swayY, fur.wind, fur.windPhase)

    // Small and thinned coats show more roots than tips. Lighten the roots to keep the same color.
    gl.uniform1f(at('uSoft'), clamp(Math.max((110 - view.scale) / 70, 1 - detail)))
    gl.bindVertexArray(array)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (pile.segments + 1) * 2, count)
  }

  #drawEyes(pose: Pose, kit: Kit, palette: Palette, view: View) {
    const gl = this.#gl
    const { deep } = palette.dyes?.[pose.figure.clay?.under ?? 0] ?? palette.coat
    gl.bindVertexArray(this.#empty)

    for (const program of [this.#eyeShadow, kit.eye]) {
      const at = useProgram(gl, program, view)
      passBody(gl, at, pose)
      passEyes(gl, at, pose)
      gl.uniform3fv(at('uLight'), palette.light)
      gl.uniform1f(at('uMargin'), program === this.#eyeShadow ? 0.18 : 0.04)
      gl.uniform3fv(at('uDeep'), deep)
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
      const at = useProgram(gl, program, view)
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
    const at = useProgram(gl, kit.rod!, view)
    const margin = wire.radius * 1.1 + 1.5 / view.scale
    const [left, top, right, bottom] = measureWire(wire)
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
