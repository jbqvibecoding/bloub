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
    readonly shape: AgentShape
    /** What the body is made of. Some art styles replace the chosen material. */
    readonly material: AgentMaterial
    readonly artStyle: AgentArtStyle
    /** Recipe of the art style. The original look has none. */
    readonly look: Look | null
  }

const figures = new Map<string, Figure>()

/** Combine a shape, a material and an art style. The same ones always give the same object. */
function createFigure(
  shape: AgentShape = 'round',
  material: AgentMaterial = 'fur',
  artStyle: AgentArtStyle = 'original',
): Figure {
  const look = artStyle === 'original' ? null : LOOKS[artStyle]
  const made = look?.material ?? material
  const key = `${shape} ${made} ${artStyle}`
  const known = figures.get(key)

  if (known) {
    return known
  }

  const form = FORMS[shape]
  const { swell } = MATERIALS[made]
  const figure: Figure = {
    ...form,
    ...MATERIALS[made],
    shape,
    material: made,
    artStyle,
    look,
    radii: form.radii.map((radius) => radius + swell),
  }
  figures.set(key, figure)

  return figure
}

/** Read options that may hold anything. Unknown values give the default. */
function resolveFigure(shape: unknown, material: unknown, artStyle: unknown): Figure {
  return createFigure(
    isAgentShape(shape) ? shape : undefined,
    isAgentMaterial(material) ? material : undefined,
    isAgentArtStyle(artStyle) ? artStyle : undefined,
  )
}

export { createFigure, resolveFigure }
export type { Figure }
