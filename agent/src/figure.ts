import { shapeClay } from './doodle/form.js'
import { decodeDoodle } from './doodle/recipe.js'
import { sculptSlowly } from './doodle/sculpt.js'
import { finish } from './doodle/work.js'
import { RecentCache } from './gl/cache.js'
import { LOOKS } from './looks.js'
import { MATERIALS, isAgentMaterial } from './materials.js'
import { FORMS, isAgentShape } from './shapes.js'
import { isAgentArtStyle } from './styles.js'
import type { Sculpture } from './doodle/sculpt.js'
import type { Work } from './doodle/work.js'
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

/** What was made of one saved drawing. */
interface Drawing {
  /** The clay, or `null` when the text holds no drawing. */
  clay?: Sculpture | null
  /** Forms by the extra radius of the material. They take much longer to make than figures. */
  forms: Map<number, Form>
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

/** Sculpt a saved drawing with some pauses. The result is `null` when the text holds none. */
function* sculptDoodle(doodle: string): Work<Sculpture | null> {
  const drawing = openDrawing(doodle)

  if (drawing.clay === undefined) {
    const recipe = decodeDoodle(doodle)
    const clay = recipe && (yield* sculptSlowly(recipe))
    drawing.clay = clay
  }

  return drawing.clay
}

/**
 * Make the form of a drawing for a material, or `null` when the text holds none. This takes up to a
 * quarter of a second, so it pauses many times.
 */
function* formDoodle(doodle: string, material: AgentMaterial): Work<Form | null> {
  const { forms } = openDrawing(doodle)
  const clay = yield* sculptDoodle(doodle)

  if (!clay) {
    return null
  }

  // Two sizes are enough, because every other one takes as long again.
  const swell = MATERIALS[material].swell > 0.04 ? BARE : 0
  const known = forms.get(swell)

  if (known) {
    return known
  }

  const form = yield* shapeClay(clay, swell)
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
  return finish(createFigureSlowly(shape, material, artStyle, doodle))
}

/** Do the work of `createFigure`. A new drawing takes many pauses, and everything else none. */
function* createFigureSlowly(
  shape: AgentShape = 'round',
  material: AgentMaterial = 'fur',
  artStyle: AgentArtStyle = 'original',
  doodle?: string,
): Work<Figure> {
  const look = artStyle === 'original' ? null : LOOKS[artStyle]
  const made = look?.material ?? material
  const drawn = doodle ? yield* formDoodle(doodle, made) : null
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
  return finish(resolveFigureSlowly(shape, material, artStyle, doodle))
}

/** Do the work of `resolveFigure`, with pauses for a new drawing. */
function resolveFigureSlowly(
  shape: unknown,
  material: unknown,
  artStyle: unknown,
  doodle?: unknown,
): Work<Figure> {
  return createFigureSlowly(
    isAgentShape(shape) ? shape : undefined,
    isAgentMaterial(material) ? material : undefined,
    isAgentArtStyle(artStyle) ? artStyle : undefined,
    typeof doodle === 'string' ? doodle : undefined,
  )
}

export { createFigure, resolveFigure, resolveFigureSlowly, sculptDoodle }
export type { Figure }
