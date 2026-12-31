/** What the character is made of. */
type AgentMaterial =
  /** Long shaggy fur that falls from the crown. */
  | 'fur'
  /** The dense, very fine fibers of a cuddly toy. */
  | 'plush'
  /** Small curls like those of a poodle. */
  | 'curly'
  /** A short upright pile that glows along the outline. */
  | 'velvet'
  /** Matte modeling clay with fingerprints. */
  | 'clay'
  /** Clear fruit jelly with bubbles. It wobbles more than the others. */
  | 'jelly'

/** How the fibers of a furry material grow. */
interface Pile {
  /** Direction of the fibers and the way they catch light. */
  flow: 'fall' | 'wisps' | 'ringlets' | 'nap'
  /** Fiber length in body units. */
  length: number
  /** How far the fibers lie down, from 0 to 1. */
  lay: number
  /** How strongly fibers gather into tufts. */
  clump: number
  /** Fibers for each one of long fur. */
  density: number
  /** Thickness relative to the space between two fibers. */
  width: number
  /** Ribbon segments per fiber. */
  segments: number
  /** Share of the usual fiber length on the antenna. */
  wire: number
}

/** Smooth materials, which have no fibers. */
type Surface = 'clay' | 'jelly'

interface Substance {
  /** Extra radius that makes up for a shorter coat, in body units. */
  swell: number
  /** Shadow around the eyes: offset away from the light, reach, strength and brightness. */
  socket: readonly [number, number, number, number]
  /** Brightness of the color that light carries into the contact shadow. */
  tint: number
  /** Spring of the body: seconds to reach a pose and overshoot from 0 to 1. */
  spring: readonly [number, number]
}

interface Furry extends Substance {
  pile: Pile
  surface?: undefined
}

interface Smooth extends Substance {
  pile?: undefined
  surface: Surface
}

type Material = Furry | Smooth

const MATERIALS: Readonly<Record<AgentMaterial, Material>> = {
  fur: {
    pile: {
      flow: 'fall',
      length: 0.16,
      lay: 0.72,
      clump: 0.2,
      density: 1,
      width: 1,
      segments: 5,
      wire: 1,
    },
    swell: 0,
    socket: [0.035, 0.13, 0.78, 0.32],
    tint: 0,
    spring: [0.4, 0.58],
  },
  plush: {
    pile: {
      flow: 'wisps',
      length: 0.135,
      lay: 0.7,
      clump: 0.22,
      density: 1.8,
      width: 0.67,
      segments: 3,
      wire: 1,
    },
    swell: 0.02,
    socket: [0.035, 0.12, 0.62, 0.5],
    tint: 0,
    spring: [0.4, 0.58],
  },
  curly: {
    pile: {
      flow: 'ringlets',
      length: 0.17,
      lay: 0.55,
      clump: 0.8,
      density: 0.62,
      width: 0.95,
      segments: 12,
      wire: 1,
    },
    swell: 0.01,
    socket: [0.035, 0.13, 0.78, 0.32],
    tint: 0,
    spring: [0.4, 0.58],
  },
  velvet: {
    pile: {
      flow: 'nap',
      length: 0.036,
      lay: 0.4,
      clump: 0,
      density: 2,
      width: 1,
      segments: 2,
      wire: 0.5,
    },
    swell: 0.06,
    socket: [0.03, 0.075, 0.6, 0.55],
    tint: 0,
    spring: [0.4, 0.58],
  },
  clay: {
    surface: 'clay',
    swell: 0.08,
    socket: [0.026, 0.045, 0.55, 0.6],
    tint: 0,
    spring: [0.36, 0.42],
  },
  jelly: {
    surface: 'jelly',
    swell: 0.08,
    socket: [0.045, 0.085, 0.42, 0.8],
    tint: 0.75,
    spring: [0.32, 0.74],
  },
}

/** Every material in display order. The first one is the default. */
const MATERIAL_IDS = Object.keys(MATERIALS) as readonly AgentMaterial[]

function isAgentMaterial(value: unknown): value is AgentMaterial {
  return typeof value === 'string' && Object.hasOwn(MATERIALS, value)
}

export { MATERIALS, MATERIAL_IDS, isAgentMaterial }
export type { AgentMaterial, Material, Pile, Surface }
