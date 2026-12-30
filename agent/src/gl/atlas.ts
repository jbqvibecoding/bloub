import { display, listColors } from './colors.js'
import { RecentCache } from './cache.js'
import { DYE_COLUMNS, DYE_ROWS, PALETTE_ROW } from './clay.js'
import { createBodyMap, measureHull } from './map.js'
import { filterTexture } from './targets.js'
import type { Figure } from '../figure.js'
import type { Locate } from './pass.js'
import type { Palette } from './renderer.js'

interface MapTextures {
  form: WebGLTexture
  lap: WebGLTexture
  hull: Float32Array
}

/** Holds the textures that tell shaders about a body: its relief, its outline and its colors. */
class Atlas {
  #gl: WebGL2RenderingContext
  #maps = new RecentCache<MapTextures>(({ form, lap }) => {
    this.#gl.deleteTexture(form)
    this.#gl.deleteTexture(lap)
  })
  #dyes: WebGLTexture

  /** What the texture with the colors holds now. */
  #worn: Palette | null = null

  constructor(gl: WebGL2RenderingContext) {
    this.#gl = gl
    this.#dyes = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, this.#dyes)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, DYE_COLUMNS, DYE_ROWS)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  }

  /** Let the current program look up the relief of a body. */
  passMap(at: Locate, figure: Figure) {
    const gl = this.#gl
    gl.activeTexture(gl.TEXTURE0)
    const { form, lap, hull } = this.#map(figure)
    gl.bindTexture(gl.TEXTURE_2D, form)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, lap)
    gl.uniform1i(at('uMap'), 0)
    gl.uniform1i(at('uLap'), 1)
    gl.uniform1f(at('uCenter'), figure.y)
    gl.uniform4fv(at('uHull'), hull)
  }

  /** Let the current program look up the colors of a drawing. Other bodies need nothing. */
  passDyes(at: Locate, figure: Figure, palette: Palette) {
    const gl = this.#gl
    const { clay, face } = figure

    if (!clay) {
      return
    }

    gl.activeTexture(gl.TEXTURE3)
    gl.bindTexture(gl.TEXTURE_2D, this.#dyes)
    gl.uniform1i(at('uDyes'), 3)
    gl.uniform4f(at('uSpot'), face.drawn!.x, clay.crown, ...clay.gauge)

    if (this.#worn !== palette) {
      this.#worn = palette
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        DYE_COLUMNS,
        DYE_ROWS,
        gl.RGBA,
        gl.FLOAT,
        listDyes(figure, palette),
      )
    }
  }

  /** Measure a body once and upload the result. */
  #map(figure: Figure): MapTextures {
    return this.#maps.get(`${figure.outline} ${figure.material}`, () => {
      const gl = this.#gl
      const { form, lap, size } = createBodyMap(figure)
      const upload = (data: Float32Array) => {
        const texture = gl.createTexture()!
        gl.bindTexture(gl.TEXTURE_2D, texture)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, size, size, 0, gl.RGBA, gl.FLOAT, data)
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
}

/** Arrange the shades of every dye below each other: for materials, for art styles and for pixels. */
function listDyes({ look }: Figure, palette: Palette): Float32Array {
  const data = new Float32Array(DYE_COLUMNS * DYE_ROWS * 4)

  for (const [column, ramp] of (palette.dyes ?? []).entries()) {
    const shades = [ramp.deep, ramp.base, ramp.tip, ramp.rim]
    const cells =
      look?.engine === 'pixel'
        ? listColors(look, {
            ...palette,
            coat: ramp,
          })
        : []

    for (const [row, color] of [...shades, ...shades.map(display)].entries()) {
      data.set(color, (row * DYE_COLUMNS + column) * 4)
    }

    for (const [i, color] of cells.entries()) {
      data.set(color, ((PALETTE_ROW + i) * DYE_COLUMNS + column) * 4)
    }
  }

  return data
}

export { Atlas }
