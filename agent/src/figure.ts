import { createDoodleForm } from './doodle/form.js'
import { RecentCache } from './gl/cache.js'
import { LOOKS } from './looks.js'
import { MATERIALS, isAgentMaterial } from './materials.js'
import { FORMS, isAgentShape } from './shapes.js'
import { isAgentArtStyle } from './styles.js'
import type { Look } from './looks.js'
import type { AgentMaterial, Material } from './materials.js'
import type { AgentShape, Form } from './shapes.js'
import type { AgentArtStyle } from './styles.js'

/**
 * One shape made of one material and drawn in one art style. Lengths are in body units with y
 * pointing down.
 */
type Figure = Readonly<Form> &
  Readonly<Material> & {
    /** Name of the shape or of the drawing that replaces it, for caches. */
    readonly outline: string
    readonly shape: AgentShape
    /** What the body is made of. Some art styles replace the chosen material. */
    readonly material: AgentMaterial
    readonly artStyle: AgentArtStyle
    /** Recipe of the art style. The original look has none. */
    readonly look: Look | null
  }

/** What was made of one drawing. */
interface Drawing {
  /** Forms by the extra radius of the material. They take much longer to make than figures. */
  forms: Map<number, Form | null>
  figures: Map<string, Figure>
}

/** Extra radius of a drawing in every material without a coat, in body units. */
const BARE = 0.07

const figures = new Map<string, Figure>()

const drawings = new RecentCache<Drawing>(() => {})

function openDrawing(doodle: string): Drawing {
  return drawings.get(doodle, () => ({
    forms: new Map(),
    figures: new Map(),
  }))
}

/** Make the form of a drawing for a material, or `null` when the text holds none. */
function formDoodle(doodle: string, material: AgentMaterial): Form | null {
  const { forms } = openDrawing(doodle)

  // Two sizes are enough, because every other one takes as long again.
  const swell = MATERIALS[material].swell > 0.04 ? BARE : 0
  const known = forms.get(swell)

  if (known !== undefined) {
    return known
  }

  const form = createDoodleForm(doodle, swell)
  forms.set(swell, form)

  return form
}

/**
 * Combine a shape, a material and an art style. A saved drawing replaces the shape. The same ones always
 * give the same object.
 */
function createFigure(
  shape: AgentShape = 'round',
  material: AgentMaterial = 'fur',
  artStyle: AgentArtStyle = 'original',
  doodle?: string,
): Figure {
  const look = artStyle === 'original' ? null : LOOKS[artStyle]
  const made = look?.material ?? material
  const drawn = doodle ? formDoodle(doodle, made) : null
  const known = drawn ? openDrawing(doodle!).figures : figures
  const key = `${shape} ${made} ${artStyle}`
  const same = known.get(key)

  if (same) {
    return same
  }

  const form = drawn ?? FORMS[shape]
  const { swell } = MATERIALS[made]
  const figure: Figure = {
    ...form,
    ...MATERIALS[made],
    outline: drawn ? `${doodle}` : shape,
    shape,
    material: made,
    artStyle,
    look,
    radii: drawn ? drawn.radii : form.radii.map((radius) => radius + swell),
  }
  known.set(key, figure)

  return figure
}

/** Read options that may hold anything. Unknown values give the default. */
function resolveFigure(shape: unknown, material: unknown, artStyle: unknown, doodle?: unknown): Figure {
  return createFigure(
    isAgentShape(shape) ? shape : undefined,
    isAgentMaterial(material) ? material : undefined,
    isAgentArtStyle(artStyle) ? artStyle : undefined,
    typeof doodle === 'string' ? doodle : undefined,
  )
}

export { createFigure, resolveFigure }
export type { Figure }
