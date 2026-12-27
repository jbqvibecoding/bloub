import { clamp } from '@meowsora/bloub-core/internal'
import { countCells, measureEyes } from '../cells.js'
import { EXPOSURE, FIRST_SNORE, POM, STALK } from '../pose.js'
import { fit, mixRgb, parseHex, toLch } from '../ramp.js'
import { TONES } from '../states.js'
import { RecentCache } from './cache.js'
import { MAP_SIZE, createBodyMap, measureHull } from './map.js'
import { blendTones, isShown, measureWire, passBody, passEyes, passForces, useProgram } from './pass.js'
import { draftProgram, finishProgram, isBuilt } from './program.js'
import { BLOCK_STRIDE, FACET_STRIDE, cutFacets, findBlast, findFloor, stackBlocks } from './solids.js'
import { listPrograms } from './styles/index.js'
import { Targets, filterTexture } from './targets.js'
import type { EyeSpan } from '../cells.js'
import type { Figure } from '../figure.js'
import type { Look } from '../looks.js'
import type { Pose, WirePose } from '../pose.js'
import type { Ramp, Rgb } from '../ramp.js'
import type { Locate } from './pass.js'
import type { Draft, Program } from './program.js'
import type { Palette, View } from './renderer.js'
import type { Source, Step } from './styles/index.js'
import type { Target } from './targets.js'

/** Draws a pose with its material into the current framebuffer. */
type PaintMaterial = (pose: Pose, palette: Palette, view: View, detail: number) => boolean

type Kit = Partial<Record<Step, Program>>

/** Everything that belongs to one frame. */
interface Shot {
  pose: Pose
  look: Look
  palette: Palette
  /** Mapping to the canvas. */
  view: View
  /** From 0 to 1. Thins the coat on slow devices. */
  detail: number
  kit: Kit
}

interface MapTextures {
  form: WebGLTexture
  lap: WebGLTexture
  hull: Float32Array
}

interface Mesh {
  array: WebGLVertexArrayObject
  buffer: WebGLBuffer
  count: number
}

/** What a scene shader draws in one rectangle. */
const PARTS = {
  body: 0,
  wire: 1,
  shadow: 2,
  back: 3,
  sheet: 3,
  wireSheet: 5,
} as const

const INKS = {
  ink: 'uInk',
  paper: 'uPaper',
  accent: 'uAccent',
  glow: 'uGlow',
} as const

/** Tone of a pom-pom that is only an ornament, while nothing needs attention. */
const OWN = TONES.indexOf('pom')

/** Angle from which the viewer sees blocks: from above and from the right. */
const LEAN = {
  x: -0.17,
  y: 0.26,
} as const

/** Colors that a coarse palette takes from the seven shades of a coat. */
const SHADES = {
  3: [1, 3, 5],
  4: [1, 2, 3, 5],
  5: [1, 2, 3, 4, 5],
  7: [0, 1, 2, 3, 4, 5, 6],
} as const

/** Lightness of the four shades of an old display in a color that the app chooses. */
const DISPLAY_SHADES = [0.84, 0.68, 0.46, 0.27] as const

/** Style shaders work with colors as a screen shows them, not with linear light. */
function display([r, g, b]: Rgb): Rgb {
  return [r ** (1 / 2.2), g ** (1 / 2.2), b ** (1 / 2.2)]
}

/** Draws art styles. Some of them look at a picture of the character in its material. */
class StyleStage {
  #gl: WebGL2RenderingContext
  #paint: PaintMaterial
  #targets: Targets
  #empty: WebGLVertexArrayObject

  /** Programs by source text, because styles share some of them. */
  #drafts = new Map<string, Draft>()
  #programs = new Map<string, Program>()

  /** What the browser still builds for a style. */
  #waiting = new Map<Look, readonly Draft[]>()

  /** Programs by style, or `null` for a style that the graphics driver rejects. */
  #kits = new Map<Look, Kit | null>()

  #maps = new RecentCache<MapTextures>(({ form, lap }) => {
    this.#gl.deleteTexture(form)
    this.#gl.deleteTexture(lap)
  })
  #meshes = new RecentCache<Mesh>(({ array, buffer }) => {
    this.#gl.deleteVertexArray(array)
    this.#gl.deleteBuffer(buffer)
  })

  constructor(gl: WebGL2RenderingContext, paint: PaintMaterial) {
    this.#gl = gl
    this.#paint = paint
    this.#targets = new Targets(gl)
    this.#empty = gl.createVertexArray()!
  }

  /** Start to build the programs of a style, and tell whether they are ready. */
  prepare(look: Look): boolean {
    if (this.#kits.has(look)) {
      return true
    }

    let drafts = this.#waiting.get(look)

    if (!drafts) {
      drafts = Object.values(listPrograms(look))
        .filter((source) => !this.#programs.has(source.join('')))
        .map((source) => this.#draft(source))
      this.#waiting.set(look, drafts)
    }

    return drafts.every((draft) => isBuilt(this.#gl, draft))
  }

  /**
   * Draw one frame on the canvas, which must be large enough for it.
   *
   * @returns `false` when the graphics driver cannot draw this style.
   */
  draw(pose: Pose, look: Look, palette: Palette, view: View, detail: number): boolean {
    const gl = this.#gl
    const kit = this.#kit(look)

    if (!kit) {
      return false
    }

    const shot: Shot = { pose, look, palette, view, detail, kit }
    let done = true

    if (look.engine === 'pixel') {
      done = this.#drawPixels(shot)
    } else if (look.engine === 'facet' || look.engine === 'block') {
      this.#drawSolid(shot)
    } else {
      done = this.#drawScene(shot)
    }

    gl.bindVertexArray(null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)

    return done
  }

  #draft([vertex, fragment]: Source): Draft {
    const key = vertex + fragment
    const draft = this.#drafts.get(key) ?? draftProgram(this.#gl, vertex, fragment)
    this.#drafts.set(key, draft)

    return draft
  }

  #program(source: Source): Program {
    const key = source.join('')
    const known = this.#programs.get(key)

    if (known) {
      return known
    }

    const draft = this.#draft(source)
    this.#drafts.delete(key)
    const program = finishProgram(this.#gl, draft)
    this.#programs.set(key, program)

    return program
  }

  #kit(look: Look): Kit | null {
    const known = this.#kits.get(look)

    if (known !== undefined) {
      return known
    }

    let kit: Kit | null = null

    try {
      // Let the browser build all of them at once before waiting for the first one.
      this.prepare(look)
      kit = Object.fromEntries(
        Object.entries(listPrograms(look)).map(([step, source]) => [step, this.#program(source)]),
      )
    } catch (error) {
      console.error(error)
    }

    this.#kits.set(look, kit)
    this.#waiting.delete(look)

    return kit
  }

  /** Draw the character and what surrounds it with one shader for every part. */
  #drawScene(shot: Shot): boolean {
    const gl = this.#gl
    const { pose, look, palette, view, detail, kit } = shot
    let picture: Target | undefined

    if (look.lens) {
      picture = this.#targets.open('picture', view.width, view.height)

      if (!this.#paint(pose, palette, view, detail)) {
        return false
      }
    }

    this.#open(view)
    const at = this.#use(kit.scene!, shot, view)
    const whole = [
      -view.x / view.scale,
      -view.y / view.scale,
      (view.width - view.x) / view.scale,
      (view.height - view.y) / view.scale,
    ] as const
    this.#shade(at, palette.coat)

    if (picture) {
      this.#read(at, picture)
      gl.uniform2f(at('uCanvas'), view.width, view.height)
    }

    if (look.back) {
      gl.uniform1f(at('uPart'), PARTS.back)
      this.#box(at, ...whole)
    }

    if (!picture) {
      this.#drawShadow(at, pose)
      this.#drawSheets(at, shot, whole)
      this.#drawWires(at, shot, PARTS.wire)
      this.#shade(at, palette.coat)
    }

    gl.uniform1f(at('uPart'), PARTS.body)
    this.#box(at, ...whole)

    return true
  }

  /** Lay down the paper of a sticker. It is one piece, so all of it lies behind the character. */
  #drawSheets(at: Locate, shot: Shot, whole: readonly [number, number, number, number]) {
    const { STICKER, EDGE } = shot.look.settings ?? {}

    if (!STICKER) {
      return
    }

    // A dark edge belongs to the paper and lies below all of it.
    for (const layer of EDGE ? [0, 1] : [1]) {
      this.#gl.uniform1f(at('uPart'), PARTS.sheet + layer)
      this.#box(at, ...whole)
      this.#drawWires(at, shot, PARTS.wireSheet + layer)
    }
  }

  #drawShadow(at: Locate, { shadow }: Pose) {
    if (shadow.alpha > 0.002) {
      const gl = this.#gl
      const reach = shadow.width * 1.15
      gl.uniform1f(at('uPart'), PARTS.shadow)
      gl.uniform4f(at('uShadow'), shadow.x, shadow.width, shadow.alpha, 0)
      this.#box(at, shadow.x - reach, 0.975 - reach * 0.2, shadow.x + reach, 0.975 + reach * 0.2)
    }
  }

  #drawWires(at: Locate, { pose, look, palette, view }: Shot, part: number) {
    this.#gl.uniform1f(at('uPart'), part)

    for (const wire of pose.wires) {
      if (isShown(wire)) {
        const [left, top, right, bottom] = measureWire(wire)
        const margin = wire.radius * 1.3 + (look.reach ?? 0.08) + 2 / view.scale
        this.#passWire(at, wire, palette)
        this.#box(at, left - margin, top - margin, right + margin, bottom + margin)
      }
    }
  }

  /** Draw the character in large pixels that all have a color of one small palette. */
  #drawPixels(shot: Shot): boolean {
    const gl = this.#gl
    const { pose, look, palette, view, detail, kit } = shot
    const cell = Math.max(1, Math.round(view.width / look.grid!))
    const width = Math.ceil(view.width / cell)
    const height = Math.ceil(view.height / cell)
    const fine = cell > 2 ? 3 : 2

    // The eyes and the antenna follow on their own, in whole cells.
    const picture = this.#targets.open('picture', width * fine, height * fine)
    const bare: Pose = {
      ...pose,
      eyes: [
        { ...pose.eyes[0], alpha: 0 },
        { ...pose.eyes[1], alpha: 0 },
      ],
      wires: [],
    }

    if (!this.#paint(bare, palette, resize(view, width * fine, height * fine, fine / cell), detail)) {
      return false
    }

    const cells = this.#targets.open('cells', width, height)
    gl.disable(gl.BLEND)
    this.#drawCellWires(shot, resize(view, width, height, 1 / cell))

    // Average, and pick the closest color of the palette.
    let at = this.#use(kit.cells!, shot, view)
    this.#read(at, picture)
    this.#shade(at, palette.coat)
    gl.uniform1f(at('uCellSize'), cell)
    this.#countEyes(at, look, measureEyes(pose, view.scale / cell))
    gl.uniform2f(at('uOrigin'), view.x, view.height - view.y)
    gl.uniform1i(at('uFine'), fine)
    const colors = listColors(look, palette)
    gl.uniform1i(at('uCount'), colors.length)
    gl.uniform3fv(at('uColors'), colors.flat())
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

    const edges = this.#targets.open('edges', width, height)
    at = this.#use(kit.edges!, shot, view)
    this.#read(at, cells)
    this.#shade(at, palette.coat)
    gl.uniform2f(at('uCells'), width, height)
    gl.uniform1f(at('uCellSize'), cell)
    gl.uniform2f(at('uOrigin'), view.x, view.height - view.y)
    const shades = look.shades && listShades(look.shades, palette).flat()

    if (shades) {
      gl.uniform3fv(at('uShades'), shades)
    }

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

    this.#open(view)
    at = this.#use(kit.show!, shot, view)
    this.#read(at, edges)
    gl.uniform2f(at('uCanvas'), view.width, view.height)
    gl.uniform2f(at('uCells'), width, height)
    gl.uniform1f(at('uCellSize'), cell)

    if (shades) {
      gl.uniform3fv(at('uShades'), shades)
    }

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

    return true
  }

  /** Draw the antenna in whole cells. All parts move together, so glyphs keep their form. */
  #drawCellWires(shot: Shot, coarse: View) {
    const gl = this.#gl
    const { pose, palette, view, kit } = shot
    const { scale } = coarse
    const at = this.#use(kit.wires!, shot, coarse)
    gl.uniform1f(at('uPx'), view.scale)
    gl.uniform1f(at('uCellSize'), view.scale / scale)
    gl.uniform2f(at('uOrigin'), view.x, view.height - view.y)
    const stalk = pose.wires[STALK]!
    const pom = pose.wires[POM]!
    const [x, y] = (pom.alpha > 0.5 ? pom : stalk).points
    const snap = (place: number, origin: number) =>
      (Math.floor(place * scale + origin) + 0.5 - origin) / scale - place

    // On a coarse grid, snores are letters of five by five cells, and only the clearest one fits.
    const spelled = scale < 40
    const snores = pose.wires.slice(FIRST_SNORE).map(({ alpha }) => alpha)
    const loudest = FIRST_SNORE + snores.indexOf(Math.max(...snores))
    const shown = pose.wires.flatMap((wire, i) => {
      const letter = spelled && i >= FIRST_SNORE

      return isShown(wire) && (!letter || i === loudest)
        ? [
            {
              wire,
              box: measureWire(wire),
              letter,
            },
          ]
        : []
    })

    // The parts of a glyph need a gap between them and the body.
    const rough = scale < 17
    const top = Math.min(...shown.map(({ wire, box }) => box[1] - wire.radius))
    const room = Math.floor(top * scale + coarse.y) - 2
    const lift = rough && stalk.rooted < 0.5 ? clamp(room, 0, 2) : 0

    for (const { wire, box, letter } of shown) {
      const [left, up, right, down] = box
      const rise = letter ? 0 : wire === pom ? Math.max(lift - 1, 0) : lift
      const margin = wire.radius + (letter ? 6 : 4) / scale
      gl.uniform2f(at('uShift'), snap(x!, coarse.x), snap(y!, coarse.y) - rise / scale)
      gl.uniform3f(
        at('uLetter'),
        Math.floor(((left + right) / 2) * scale + coarse.x),
        Math.floor(coarse.height - ((up + down) / 2) * scale - coarse.y) + 1,
        letter ? 1 : 0,
      )
      this.#passWire(at, wire, palette)
      this.#box(at, left - margin, up - margin, right + margin, down + margin)
    }
  }

  /** Draw a body of facets or blocks with real geometry. */
  #drawSolid(shot: Shot) {
    const gl = this.#gl
    const { pose, look, view, kit } = shot
    const cell = look.grid ? Math.max(1, Math.round(view.width / look.grid)) : 1

    // Without several samples per pixel, the picture is twice as large to get smooth edges.
    const fine = look.grid || this.#targets.samples > 1 ? 1 : 2
    const width = Math.ceil(view.width / cell) * fine
    const height = Math.ceil(view.height / cell) * fine
    const small = resize(view, width, height, fine / cell)
    const picture = this.#targets.open(look.grid ? 'cells' : 'solid', width, height, !look.grid)
    this.#overlay()

    if (pose.shadow.alpha > 0.002) {
      const at = this.#use(kit.shadow!, shot, small)
      gl.uniform4f(at('uShadow'), pose.shadow.x, pose.shadow.width, pose.shadow.alpha, 0)
      gl.uniform3f(at('uTint'), 0, 0, 0)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }

    // The antenna stands on top of a body of blocks and behind one of facets.
    if (look.engine === 'block') {
      this.#drawBlocks(shot, small)
      this.#drawBlockWires(shot, small)
    } else {
      this.#drawFacetWires(shot, small)
      this.#drawFacets(shot, small)
    }

    this.#targets.merge(picture, width, height)
    this.#open(view)
    const at = this.#use(kit.show!, shot, view)
    this.#read(at, picture)
    gl.uniform1f(at('uCellSize'), cell)
    gl.uniform1i(at('uFine'), fine)
    gl.uniform2f(at('uCanvas'), view.width, view.height)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }

  #drawFacets(shot: Shot, small: View) {
    const gl = this.#gl
    const { pose, look, palette, kit } = shot
    const body = this.#use(kit.body!, shot, small)
    const { array, count } = this.#mesh(pose.figure, FACET_STRIDE, false, () =>
      cutFacets(pose.figure, look.facets!),
    )
    gl.uniform1f(body('uPart'), PARTS.body)
    this.#shade(body, palette.coat)
    gl.bindVertexArray(array)
    gl.drawArrays(gl.TRIANGLES, 0, count)

    const eyes = this.#use(kit.eyes!, shot, small)
    this.#shade(eyes, palette.coat)
    this.#box(eyes, -1.2, pose.figure.top - 0.2, 1.2, 1)
  }

  #drawBlocks(shot: Shot, small: View) {
    const gl = this.#gl
    const { pose, look, palette, kit } = shot
    const body = this.#use(kit.body!, shot, small)
    const { array, count } = this.#mesh(pose.figure, BLOCK_STRIDE, true, () =>
      stackBlocks(pose.figure, look.blocks!),
    )
    gl.uniform1f(body('uPart'), PARTS.body)
    this.#shade(body, palette.coat)
    this.#passSquares(body, shot)
    gl.bindVertexArray(array)
    gl.drawArraysInstanced(gl.TRIANGLES, 0, look.studs ? 24 : 18, count)
  }

  /** Choose the squares that draw the eyes on blocks. Where they would be tiny, eyes are smooth. */
  #passSquares(at: Locate, { pose, look, view }: Shot) {
    const { cell, square } = look.blocks!

    if (square * view.scale < 1.6) {
      this.#gl.uniform2f(at('uSquare'), 0, 0)

      return
    }

    const [width, height] = cell
    const least = Math.max(square, 2 / view.scale)
    const w = width / Math.max(Math.round(width / least), 1)
    const h = height / Math.max(Math.round(height / least), 1)
    this.#gl.uniform2f(at('uSquare'), w, h)
    this.#countEyes(
      at,
      look,
      pose.eyes.map((eye) => ({
        x: eye.x / w,
        width: eye.width * Math.hypot(eye.ax / w, eye.ay / h),
        height: eye.height * Math.hypot(eye.bx / w, eye.by / h),
      })),
    )
  }

  /** Pass how many cells each eye covers. */
  #countEyes(at: Locate, { growth = 0.1 }: Look, eyes: readonly EyeSpan[]) {
    this.#gl.uniform2fv(at('uEyeCells'), countCells(eyes, growth).flat())
  }

  #drawFacetWires(shot: Shot, small: View) {
    const { ROD_STEPS: steps = 0, ROD_CASE: rim = 0 } = shot.look.settings ?? {}
    const at = this.#use(shot.kit.wires!, shot, small)
    const wires = listSolidWires(shot.pose)

    // Dark things get a pale case first, all of them before the first dark one.
    for (const [part, extra] of rim
      ? [[PARTS.wire + 1, rim] as const, [PARTS.wire, 0] as const]
      : [[PARTS.wire, 0] as const]) {
      this.#gl.uniform1f(at('uPart'), part)

      for (const wire of wires) {
        this.#passWire(at, { ...wire, radius: wire.radius + extra }, shot.palette)
        this.#gl.drawArrays(this.#gl.TRIANGLES, 0, 18 * (steps + 2))
      }
    }
  }

  #drawBlockWires(shot: Shot, small: View) {
    const at = this.#use(shot.kit.wires!, shot, small)
    this.#gl.uniform1f(at('uPart'), PARTS.wire)

    for (const wire of listSolidWires(shot.pose)) {
      const { length, radius } = wire
      const count = length < radius * 0.6 ? 1 : Math.max(2, Math.round(length / (radius * 1.45)) + 1)
      this.#passWire(at, wire, shot.palette)
      this.#gl.uniform1f(at('uCount'), count)
      this.#gl.drawArraysInstanced(this.#gl.TRIANGLES, 0, 18, count)
    }
  }

  /** Upload corners, or blocks as instances, in groups of four numbers each. */
  #mesh(figure: Figure, stride: number, instanced: boolean, create: () => Float32Array): Mesh {
    return this.#meshes.get(`${figure.shape} ${figure.artStyle}`, () => {
      const gl = this.#gl
      const data = create()
      const array = gl.createVertexArray()!
      const buffer = gl.createBuffer()!
      gl.bindVertexArray(array)
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)

      for (let slot = 0; slot < stride / 4; slot++) {
        gl.enableVertexAttribArray(slot)
        gl.vertexAttribPointer(slot, 4, gl.FLOAT, false, stride * 4, slot * 16)
        gl.vertexAttribDivisor(slot, instanced ? 1 : 0)
      }

      gl.bindVertexArray(null)

      return {
        array,
        buffer,
        count: data.length / stride,
      }
    })
  }

  /** Measure a body once and upload the result. */
  #map(figure: Figure): MapTextures {
    return this.#maps.get(`${figure.shape} ${figure.material}`, () => {
      const gl = this.#gl
      const { form, lap } = createBodyMap(figure)
      const upload = (data: Float32Array) => {
        const texture = gl.createTexture()!
        gl.bindTexture(gl.TEXTURE_2D, texture)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, MAP_SIZE, MAP_SIZE, 0, gl.RGBA, gl.FLOAT, data)
        filterTexture(gl)

        return texture
      }

      return {
        form: upload(form),
        lap: upload(lap),
        hull: measureHull(figure),
      }
    })
  }

  /** Empty the canvas and draw on it from now on. */
  #open({ width, height }: View) {
    const gl = this.#gl
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, width, height)
    gl.enable(gl.SCISSOR_TEST)
    gl.clearColor(0, 0, 0, 0)

    // Enlarging the picture later blends its edge with what lies beyond, so empty that as well.
    gl.scissor(0, 0, width + 2, height + 2)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.scissor(0, 0, width, height)
    this.#overlay()
  }

  /** Lay each part of the picture over the ones before. */
  #overlay() {
    const gl = this.#gl
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  }

  /** Make a program current and pass everything that a style can ask for. */
  #use(program: Program, { pose, look, palette }: Shot, view: View): Locate {
    const gl = this.#gl
    const { fur, figure } = pose
    const at = useProgram(gl, program, view)
    const pom = pose.wires[POM]!
    passBody(gl, at, pose)
    passForces(gl, at, pose)
    passEyes(gl, at, pose)
    gl.uniform4f(
      at('uFrame'),
      -view.x / view.scale,
      -view.y / view.scale,
      (view.width - view.x) / view.scale,
      (view.height - view.y) / view.scale,
    )
    gl.uniform4f(at('uPom'), pom.points[0]!, pom.points[1]!, pom.radius, pom.alpha)

    if (at('uMark')) {
      gl.uniform4f(at('uMark'), ...display(blendTones(pom, palette).base), pom.tones[OWN]!)
    }

    const { face } = figure
    gl.uniform1f(at('uCenter'), figure.y)
    gl.uniform1f(at('uTop'), figure.top)
    gl.uniform4f(at('uFace'), face.y, face.width, face.height, face.eyes)
    gl.uniform1f(at('uTime'), fur.windPhase)
    gl.uniform1f(at('uBeat'), Math.floor(fur.windPhase * (look.boil ?? 0)) % 997)
    gl.uniform1f(at('uDim'), Math.min(1.1, fur.exposure / EXPOSURE))
    gl.uniform3fv(at('uLight'), palette.light)
    gl.uniform3fv(at('uFelt'), display(palette.felt))
    gl.uniform3fv(at('uFeltShade'), display(palette.feltShade))
    gl.uniform3fv(at('uCoat'), display(palette.coat.base))
    gl.uniform1f(at('uChosen'), palette.chosen ? 1 : 0)

    // Styles can share a program, so missing colors must not stay as another style left them.
    for (const name of ['ink', 'paper', 'accent', 'glow'] as const) {
      gl.uniform3fv(at(INKS[name]), display(palette.inks[name] ?? [0, 0, 0]))
    }

    if (look.blocks) {
      gl.uniform3fv(at('uCell'), look.blocks.cell)
      gl.uniform2f(at('uCorner'), -look.blocks.cell[0] / 2, findFloor(figure))
      gl.uniform2f(at('uLean'), LEAN.x, LEAN.y)
      gl.uniform3f(at('uBlast'), ...findBlast(figure), look.blocks.blast ?? 0)
    }

    if (at('uMap')) {
      this.#passMap(at, pose, look)
    }

    gl.bindVertexArray(this.#empty)

    return at
  }

  #passMap(at: Locate, { figure }: Pose, look: Look) {
    const gl = this.#gl
    gl.activeTexture(gl.TEXTURE0)
    const { form, lap, hull } = this.#map(figure)
    gl.bindTexture(gl.TEXTURE_2D, form)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, lap)
    gl.uniform1i(at('uMap'), 0)
    gl.uniform1i(at('uLap'), 1)
    gl.uniform4fv(at('uHull'), hull)
    gl.uniform4fv(at('uFringe'), measureFringe(figure, look))
  }

  /** Let the current program read a picture. */
  #read(at: Locate, { texture, width, height }: Target) {
    const gl = this.#gl
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.uniform1i(at('uPicture'), 2)
    gl.uniform2f(at('uPictureSize'), width, height)
  }

  #passWire(at: Locate, wire: WirePose, palette: Palette) {
    this.#gl.uniform4fv(at('uPoints'), wire.points)
    this.#gl.uniform4f(at('uWire'), wire.length, wire.radius, wire.alpha, wire.rooted)
    this.#shade(at, blendTones(wire, palette))
  }

  #shade(at: Locate, ramp: Ramp) {
    const gl = this.#gl
    gl.uniform3fv(at('uDeep'), display(ramp.deep))
    gl.uniform3fv(at('uBase'), display(ramp.base))
    gl.uniform3fv(at('uTip'), display(ramp.tip))
    gl.uniform3fv(at('uRim'), display(ramp.rim))
  }

  /** Draw a rectangle in body units. */
  #box(at: Locate, left: number, top: number, right: number, bottom: number) {
    this.#gl.uniform4f(at('uBox'), left, top, right, bottom)
    this.#gl.drawArrays(this.#gl.TRIANGLE_STRIP, 0, 4)
  }
}

/** Show the same part of the scene on a picture of another size. Its lower left corner stays. */
function resize(view: View, width: number, height: number, share: number): View {
  return {
    width,
    height,
    scale: view.scale * share,
    x: view.x * share,
    y: height - (view.height - view.y) * share,
  }
}

/** Solid pieces cannot fade, so they shrink instead. */
function listSolidWires({ wires }: Pose): WirePose[] {
  return wires
    .filter((wire) => isShown(wire) && wire.alpha >= 0.3)
    .map((wire) => ({ ...wire, radius: wire.radius * clamp(wire.alpha * 1.4), alpha: 1 }))
}

/** Describe the edge of the material: kind, number of tufts or curls, height and steepness. */
function measureFringe({ pile, girth }: Figure, { fringe }: Look): [number, number, number, number] {
  if (!pile || pile.flow === 'nap') {
    return [0, 1, 0, 0]
  }

  if (pile.flow === 'ringlets') {
    const count = Math.round(22 * girth)

    return [2, count, 0.105, count / (6.1 * girth)]
  }

  const long = pile.flow === 'fall'
  const count = Math.round((long ? 25 : 38) * (fringe?.count ?? 1) * girth)

  return [1, count, (long ? 0.16 : 0.09) * (fringe?.height ?? 1), count / (6.1 * girth)]
}

/** Colors that the cells of the body may have. */
function listColors({ tones = 7 }: Look, { coat, felt, feltShade }: Palette): Rgb[] {
  const ramp = [
    mixRgb(coat.deep, [0, 0, 0], 0.45),
    coat.deep,
    mixRgb(coat.deep, coat.base, 0.45),
    coat.base,
    mixRgb(coat.base, coat.tip, 0.5),
    coat.tip,
    coat.rim,
  ]
  const colors = [...SHADES[tones].map((i) => ramp[i]!), felt]

  if (tones > 4) {
    colors.push(feltShade)
  }

  return colors.map(display)
}

/** The four shades of an old display, in the chosen color if there is one. */
function listShades(shades: readonly string[], { coat, chosen }: Palette): Rgb[] {
  if (!chosen) {
    return shades.map((shade) => display(parseHex(shade)))
  }

  const [, chroma, hue] = toLch(coat.base)

  return DISPLAY_SHADES.map((lightness) => {
    const pale = 1 - Math.abs(lightness - 0.6) * 0.7

    return display(fit([lightness, Math.min(chroma, 0.16) * pale, hue]))
  })
}

export { StyleStage }
