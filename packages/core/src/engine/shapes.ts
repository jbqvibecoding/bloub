import { PROFILE_SAMPLES } from './profiles.js'
import {
  hullOfCircles,
  profileFromPolygon,
  regularPolygonProfile,
  superellipseProfile,
  unionOfCirclesProfile,
} from './contour.js'

/** Identifier of a built-in resting body outline. */
type ShapeId =
  | 'circle'
  | 'pebble'
  | 'squircle'
  | 'capsule'
  | 'triangle'
  | 'hexagon'
  | 'cloud'
  | 'droplet'
  | 'square'
  | 'diamond'
  | 'pentagon'
  | 'ghost'
  | 'jellyfish'
  | 'octopus'

/** Radial profile of a resting body shape. */
interface BotShape {
  /** Shape ID accepted by the `shape` prop of both avatar components. */
  id: ShapeId
  /** 64 radii in body units, sampled clockwise from the positive x-axis at equal angles. */
  readonly radii: readonly number[]
}

/** Name of a built-in palette color. */
type ColorId =
  | 'ink'
  | 'cream'
  | 'brown'
  | 'red'
  | 'orange'
  | 'amber'
  | 'green'
  | 'turquoise'
  | 'blue'
  | 'purple'
  | 'pink'
  | 'gray'

/** Named color in the avatar palette. */
interface BotColor {
  /** Key accepted by `inkColor` and the `color` prop. */
  id: ColorId
  /** Six-digit RGB color including the leading `#`. */
  hex: string
}

function normalize(radii: number[], max = 1): number[] {
  const peak = Math.max(...radii)

  if (peak <= 0) {
    return radii
  }

  const k = max / peak

  return radii.map((r) => r * k)
}

const ANGLES = Array.from({ length: PROFILE_SAMPLES }, (_, i) => (i / PROFILE_SAMPLES) * Math.PI * 2)

const pebble = normalize(
  ANGLES.map((a) => 1 + 0.075 * Math.cos(2 * a + 0.5) + 0.035 * Math.cos(3 * a + 2.1)),
  1.02,
)

const cloud = normalize(
  unionOfCirclesProfile([
    { x: -0.44, y: 0.2, r: 0.54 },
    { x: 0.46, y: 0.2, r: 0.5 },
    { x: 0.02, y: 0.3, r: 0.6 },
    { x: -0.24, y: -0.3, r: 0.48 },
    { x: 0.3, y: -0.24, r: 0.44 },
  ]),
  1.02,
)

const droplet = normalize(profileFromPolygon(hullOfCircles(0, 0.28, 0.66, 0, -0.96, 0.05), 0, 0), 1.04)

function union(...profiles: number[][]): number[] {
  return profiles[0]!.map((_, i) => Math.max(...profiles.map((p) => p[i]!)))
}

function rectangle(x0: number, y0: number, x1: number, y1: number): number[] {
  return profileFromPolygon(
    [
      { x: x0, y: y0 },
      { x: x1, y: y0 },
      { x: x1, y: y1 },
      { x: x0, y: y1 },
    ],
    0,
    0,
  )
}

function hem(n: number, half: number, y: number, r: number, lift = 0) {
  return Array.from({ length: n }, (_, i) => {
    const t = (i / (n - 1)) * 2 - 1

    return { x: t * half, y: y - lift * t * t, r }
  })
}

const ghost = normalize(
  union(
    unionOfCirclesProfile([{ x: 0, y: -0.12, r: 0.8 }]),
    rectangle(-0.8, -0.12, 0.8, 0.62),
    unionOfCirclesProfile(hem(3, 0.54, 0.66, 0.27)),
  ),
  1.1,
)

const jellyfish = normalize(
  union(
    profileFromPolygon(
      Array.from({ length: 41 }, (_, i) => {
        const a = Math.PI + (i / 40) * Math.PI

        return { x: Math.cos(a) * 0.9, y: Math.sin(a) * 0.86 + 0.18 }
      }),
      0,
      0,
    ),
    rectangle(-0.9, 0, 0.9, 0.3),
    unionOfCirclesProfile(hem(6, 0.72, 0.38, 0.17, 0.08)),
  ),
  1.1,
)

const octopus = normalize(
  union(
    unionOfCirclesProfile([{ x: 0, y: -0.18, r: 0.78 }]),
    rectangle(-0.66, -0.1, 0.66, 0.5),
    unionOfCirclesProfile(hem(4, 0.78, 0.6, 0.22, 0.16)),
  ),
  1.1,
)

const capsule = profileFromPolygon(hullOfCircles(-0.42, 0, 0.62, 0.42, 0, 0.62), 0, 0)

/** Built-in resting shapes with matching sample positions for smooth transitions. */
const SHAPES: readonly BotShape[] = [
  {
    id: 'circle',
    radii: Array.from({ length: PROFILE_SAMPLES }, () => 1),
  },
  {
    id: 'pebble',
    radii: pebble,
  },
  {
    id: 'squircle',
    radii: normalize(superellipseProfile(4.2), 1.15),
  },
  {
    id: 'capsule',
    radii: capsule,
  },
  {
    id: 'triangle',
    radii: regularPolygonProfile(3, 1.12, 0.34, -90),
  },
  {
    id: 'hexagon',
    radii: regularPolygonProfile(6, 1.04, 0.26, 0),
  },
  {
    id: 'cloud',
    radii: cloud,
  },
  {
    id: 'droplet',
    radii: droplet,
  },
  {
    id: 'square',
    radii: regularPolygonProfile(4, 1.2, 0.24, 45),
  },
  {
    id: 'diamond',
    radii: regularPolygonProfile(4, 1.14, 0.3, -90),
  },
  {
    id: 'pentagon',
    radii: regularPolygonProfile(5, 1.08, 0.28, -90),
  },
  {
    id: 'ghost',
    radii: ghost,
  },
  {
    id: 'jellyfish',
    radii: jellyfish,
  },
  {
    id: 'octopus',
    radii: octopus,
  },
]

/** Look up a resting shape and its sampled radii by ID. */
const SHAPE_BY_ID = new Map<string, BotShape>(SHAPES.map((s) => [s.id, s]))

/** Resting shape used when no shape or character is selected. */
const DEFAULT_SHAPE = 'circle'

/** Built-in palette shared by the flat avatar and custom plush shapes. */
const COLORS: readonly BotColor[] = [
  { id: 'ink', hex: '#0a0a0c' },
  { id: 'brown', hex: '#8b5e3c' },
  { id: 'red', hex: '#e8483f' },
  { id: 'orange', hex: '#f08a24' },
  { id: 'amber', hex: '#f0b429' },
  { id: 'green', hex: '#3ecf8e' },
  { id: 'turquoise', hex: '#2fbfa0' },
  { id: 'blue', hex: '#3b93f0' },
  { id: 'purple', hex: '#8b5cf6' },
  { id: 'pink', hex: '#e152b0' },
  { id: 'gray', hex: '#a3a3a3' },
  { id: 'cream', hex: '#f1efe9' },
]

/** Look up a palette entry by color name. */
const COLOR_BY_ID = new Map<string, BotColor>(COLORS.map((c) => [c.id, c]))

/** Palette name used when no valid color is supplied. */
const DEFAULT_COLOR = 'ink'

/** Resolve a palette name or `#RRGGBB` value to a hex color. Unknown values fall back to `ink`. */
function inkColor(value: string = DEFAULT_COLOR): string {
  return (
    COLOR_BY_ID.get(value)?.hex ??
    (/^#[0-9a-f]{6}$/i.test(value) ? value : COLOR_BY_ID.get(DEFAULT_COLOR)!.hex)
  )
}

export { SHAPES, SHAPE_BY_ID, DEFAULT_SHAPE, COLORS, DEFAULT_COLOR, inkColor }
export type { ShapeId, BotShape, ColorId, BotColor }
