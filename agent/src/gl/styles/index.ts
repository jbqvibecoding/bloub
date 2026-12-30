import { adaptToClay } from '../clay.js'
import { SHADOW_FRAGMENT, SHADOW_VERTEX } from '../shaders.js'
import { CRAFT } from './craft.js'
import { LIGHT, POOL } from './light.js'
import { LINE } from './line.js'
import { PAINT } from './paint.js'
import {
  CAVE_FRAGMENT,
  CELLS_FRAGMENT,
  CELL_WIRE_FRAGMENT,
  COPY_FRAGMENT,
  DITHER_FRAGMENT,
  EDGE_FRAGMENT,
  PIXEL_FRAGMENT,
  QUAD_VERTEX,
  SMOKE_FRAGMENT,
} from './pixel.js'
import { SCENE, SCENE_MAIN, SCENE_VERTEX, SOFT_SHADOW } from './scene.js'
import {
  BLOCK_FRAGMENT,
  BLOCK_VERTEX,
  FACET_EYE_FRAGMENT,
  FACET_EYE_VERTEX,
  FACET_FRAGMENT,
  FACET_VERTEX,
  ROD_BLOCK_VERTEX,
  ROD_FACET_VERTEX,
} from './solid.js'
import { TABLEAU } from './tableau.js'
import type { Look } from '../../looks.js'

/** Sources of a program: the vertex shader and the fragment shader. */
type Source = readonly [vertex: string, fragment: string]

/** Steps of drawing a style. Each engine uses some of them. */
type Step = 'scene' | 'shadow' | 'wires' | 'body' | 'eyes' | 'cells' | 'edges' | 'show'

const SCENES: Partial<Record<Look['engine'], string>> = {
  craft: CRAFT,
  light: LIGHT,
  line: LINE,
  paint: PAINT,
  tableau: TABLEAU,
}

/** Put the settings of a style right after the version line of a shader. */
function withSettings(source: string, { settings = {} }: Look): string {
  const at = source.indexOf('\n') + 1
  const lines = Object.entries(settings).map(
    ([name, value]) => `#define ${name} ${Number.isInteger(value) ? `${value}.0` : value}\n`,
  )

  return `${source.slice(0, at)}${lines.join('')}${source.slice(at)}`
}

/** List the programs that draw a style. Drawings have a relief and colors of their own. */
function listPrograms(look: Look, isDrawing = false): Partial<Record<Step, Source>> {
  const adapt = (vertex: string, fragment: string): Source => [
    withSettings(vertex, look),
    withSettings(fragment, look),
  ]

  /** Like `adapt`, for everything that looks at the body. */
  function mold(vertex: string, fragment: string): Source {
    const [a, b] = adapt(vertex, fragment)

    return isDrawing ? [adaptToClay(a, 'style'), adaptToClay(b, 'style')] : [a, b]
  }

  switch (look.engine) {
    case 'pixel':
      return {
        wires: look.settings?.LOGBOOK
          ? adapt(SCENE_VERTEX, CELL_WIRE_FRAGMENT)
          : [SCENE_VERTEX, CELL_WIRE_FRAGMENT],
        cells: mold(QUAD_VERTEX, CELLS_FRAGMENT),
        edges: mold(QUAD_VERTEX, EDGE_FRAGMENT),
        show: adapt(QUAD_VERTEX, PIXEL_FRAGMENT),
      }

    case 'facet':
      return {
        shadow: [SHADOW_VERTEX, SHADOW_FRAGMENT],
        wires: adapt(ROD_FACET_VERTEX, FACET_FRAGMENT),
        body: mold(FACET_VERTEX, FACET_FRAGMENT),
        eyes: adapt(FACET_EYE_VERTEX, FACET_EYE_FRAGMENT),
        show: look.settings?.ALARM
          ? adapt(QUAD_VERTEX, DITHER_FRAGMENT)
          : [QUAD_VERTEX, look.grid ? DITHER_FRAGMENT : COPY_FRAGMENT],
      }

    case 'block':
      return {
        shadow: [SHADOW_VERTEX, SHADOW_FRAGMENT],
        wires: mold(ROD_BLOCK_VERTEX, BLOCK_FRAGMENT),
        body: mold(BLOCK_VERTEX, BLOCK_FRAGMENT),
        show: look.settings?.TORCHLIGHT
          ? mold(QUAD_VERTEX, CAVE_FRAGMENT)
          : [QUAD_VERTEX, look.blocks?.blast ? SMOKE_FRAGMENT : COPY_FRAGMENT],
      }

    default: {
      const own = look.engine === 'tableau'
      const shadow = own ? '' : look.pool ? POOL : SOFT_SHADOW

      return {
        scene: mold(SCENE_VERTEX, `${SCENE}${shadow}${SCENES[look.engine]}${SCENE_MAIN}`),
      }
    }
  }
}

export { listPrograms }
export type { Source, Step }
