import { MATERIALS, isAgentMaterial } from './materials.js'
import { FORMS, isAgentShape } from './shapes.js'
import type { AgentMaterial, Material } from './materials.js'
import type { AgentShape, Form } from './shapes.js'

/** One shape made of one material. Lengths are in body units with y pointing down. */
type Figure = Readonly<Form> &
  Readonly<Material> & {
    readonly shape: AgentShape
    readonly material: AgentMaterial
  }

const figures = new Map<string, Figure>()

/** Combine a shape with a material. The same pair always gives the same object. */
function createFigure(shape: AgentShape = 'round', material: AgentMaterial = 'fur'): Figure {
  const key = `${shape} ${material}`
  const known = figures.get(key)

  if (known) {
    return known
  }

  const form = FORMS[shape]
  const { swell } = MATERIALS[material]
  const figure: Figure = {
    ...form,
    ...MATERIALS[material],
    shape,
    material,
    radii: form.radii.map((radius) => radius + swell),
  }
  figures.set(key, figure)

  return figure
}

/** Read options that may hold anything. Unknown values give the default shape or material. */
function resolveFigure(shape: unknown, material: unknown): Figure {
  return createFigure(
    isAgentShape(shape) ? shape : undefined,
    isAgentMaterial(material) ? material : undefined,
  )
}

export { createFigure, resolveFigure }
export type { Figure }
