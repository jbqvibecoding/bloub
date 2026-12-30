import type { Coat } from './coats.js'
import type { BlockOptions, FacetOptions } from './gl/solids.js'
import type { AgentMaterial } from './materials.js'
import type { Tone } from './states.js'
import type { AgentArtStyle } from './styles.js'

/** Colors that a style uses next to the coat. */
type InkName = 'ink' | 'paper' | 'accent' | 'glow'

/** Color of a flat drawing: an ink, the coat or its light shade. */
type FlatColor = InkName | 'coat' | 'tip'

/** Outline of an opening around the eyes. */
type Opening = 'broken' | 'round'

/** What remains of a style in the flat drawing, which serves small sizes and devices without WebGL 2. */
interface FlatLook {
  /** Fill of the body. Defaults to a gradient of the coat. */
  body?: FlatColor
  /** What shows through an opening around the eyes. */
  opening?: FlatColor
  /** Outline of that opening. Defaults to a broken one. */
  form?: Opening
  /** Color of the antenna while it shows no state. Defaults to the coat. */
  wire?: FlatColor
  /** Color of a line around the body and the antenna. */
  line?: FlatColor
  /** Width of that line, in body units. */
  width?: number
  /** Color of the paper that shows around everything, so dark drawings stand out on a dark page. */
  sheet?: FlatColor
  /** Reflections on the brow. */
  gloss?: boolean
  /** Share of the light that a dark room takes away, from 0 to 1. */
  dim?: number
}

/** Recipe of an art style. Lengths are in body units. */
interface Look {
  /** Shaders that draw it. They live in `gl/styles/`. */
  engine: 'line' | 'paint' | 'craft' | 'light' | 'tableau' | 'pixel' | 'facet' | 'block'
  /** Replaces the chosen material, because the style is a material itself. */
  material?: AgentMaterial
  /** Colors while the app chooses none. */
  coat: Coat
  /**
   * Lightness from which a chosen color gets dark eyes, from 0 to 1. Styles name it when they make
   * a body much lighter or darker than its color.
   */
  darkEyes?: number
  /** Further colors as six-digit hex values. */
  inks?: Partial<Record<InkName, string>>
  /**
   * Colors of the antenna, at rest and in each state. A style that names them keeps to a small palette:
   * its shades have the hue of their color, and a chosen color changes the coat alone.
   */
  signals?: Partial<Record<Exclude<Tone, 'pom'>, string>>
  /** Inks that take on the hue of a chosen color: lightness and share of its chroma, from 0 to 1. */
  follow?: Partial<Record<InkName, readonly [number, number]>>
  /** Constants of the shaders. */
  settings?: Readonly<Record<string, number>>
  /** New drawings of trembling lines per second. */
  boil?: number
  /** Highest frame rate, for styles that move in steps. */
  fps?: number
  /** Room that the antenna needs around it, such as for its glow. */
  reach?: number
  /** How far the drawing goes beyond the body. Clicks count there as well. */
  margin?: number
  /** Light on the floor instead of a shadow. */
  pool?: boolean
  /** Something surrounds the character, such as fog. */
  back?: boolean
  /** The style looks at a finished picture of the character in its material. */
  lens?: boolean
  /** Size of the character. Below 1 it leaves room for what stands around it. */
  zoom?: number
  /** It stands on a square tile of land, which also counts for clicks. */
  tile?: boolean
  /** Number and height of the tufts along the outline, relative to those of other styles. */
  fringe?: {
    count?: number
    height?: number
  }
  /** Pixels across the picture. */
  grid?: number
  /** Cells that eyes gain where they consist of whole ones, so they stay clear. 0.1 when omitted. */
  growth?: number
  /** Shades of the coat that pixels may have. Seven when omitted. */
  tones?: 3 | 4 | 5 | 7
  /** Four fixed shades from light to dark, while the app chooses no color. */
  shades?: readonly string[]
  /** How to cut the body into flat triangles. */
  facets?: FacetOptions
  /** How to build the body from blocks. */
  blocks?: BlockOptions
  /** Blocks have a stud on top. */
  studs?: boolean
  flat?: FlatLook
}

/** Recipes in the order of `ART_STYLES`. They hold no shader code, so any process can load them. */
const LOOKS: Readonly<Record<Exclude<AgentArtStyle, 'original'>, Look>> = {
  // Pen strokes and mist around a slate body with glowing eyes.
  gloom: {
    engine: 'light',
    coat: {
      color: '#5b7391',
      tips: '#b9cfe0',
      eyes: '#ffffff',
      pom: '#e8f4ff',
    },
    inks: {
      ink: '#0b101c',
      accent: '#31456a',
      glow: '#cfe6ff',
    },
    settings: {
      GLOOM: 1,
    },
    boil: 4,
    back: true,
    reach: 0.36,
    fringe: {
      height: 0.72,
    },
    flat: {
      line: 'ink',
      width: 0.05,
    },
  },
  // Large warm pixels with a brown outline.
  farm: {
    engine: 'pixel',
    coat: {
      color: '#e3833c',
      tips: '#ffd27a',
      eyes: '#fff4d6',
      pom: '#7fc35a',
    },
    inks: {
      ink: '#4a2415',
    },
    settings: {
      OUTLINE: 1,
      GRAIN: 0,
      SHADOW_GRAIN: 0,
      LIFT: 1.1,
      SOCKET: 1,
      FULL: 0.3,
    },
    grid: 42,
    growth: 0,
    tones: 4,
    margin: 0.05,
    flat: {
      line: 'ink',
      width: 0.07,
    },
  },
  // Heavy black shadows and light from behind.
  inked: {
    engine: 'line',
    coat: {
      color: '#c3152f',
      tips: '#ff6a4d',
      eyes: '#ffe9a8',
      pom: '#7ff0b2',
    },
    darkEyes: 1,
    inks: {
      ink: '#0d0a14',
      accent: '#ff9a2b',
      glow: '#ffe08a',
    },
    settings: {
      INKED: 1,
      WIDTH: 0.06,
      VARY: 0.7,
      ROUGH: 0.022,
      EYE_LINE: 0.022,
    },
    flat: {
      line: 'ink',
      width: 0.06,
    },
  },
  // Pale washes under thin lines from a compass.
  aquarelle: {
    engine: 'paint',
    coat: {
      color: '#ee9d9a',
      tips: '#f9dcc4',
      eyes: '#2f4260',
      pom: '#5fb0b0',
    },
    darkEyes: 0.45,
    inks: {
      paper: '#fffaf3',
      accent: '#63aeb4',
      ink: '#42546b',
    },
    settings: {
      AQUA: 1,
    },
    flat: {
      line: 'ink',
      width: 0.03,
    },
  },
  // Two colors. The pattern of the dots makes the shades.
  dither: {
    engine: 'pixel',
    coat: {
      color: '#8a8f86',
      tips: '#e9f0dd',
      eyes: '#101014',
      pom: '#e9f0dd',
    },
    darkEyes: 0.45,
    inks: {
      ink: '#2b2c33',
      paper: '#e6f3dd',
    },
    follow: {
      ink: [0.3, 0.7],
      paper: [0.95, 0.25],
    },
    settings: {
      MONO: 1,
      GRAIN: 0,
      SHADOW_GRAIN: 0.2,
      VOLUME: 0.45,
      HALO: 1,
    },
    grid: 150,
    flat: {
      body: 'paper',
      wire: 'paper',
      line: 'ink',
      width: 0.05,
    },
  },
  // Thick strokes in warm and cold colors.
  oil: {
    engine: 'paint',
    coat: {
      color: '#d8622a',
      tips: '#f6cf86',
      eyes: '#fbeec6',
      pom: '#5fb39a',
    },
    inks: {
      accent: '#1f4b57',
      glow: '#e8a13a',
    },
    settings: {
      OIL: 1,
    },
  },
  // Bold outline with hatching in the shade.
  hatched: {
    engine: 'line',
    coat: {
      color: '#e08a2c',
      tips: '#ffd264',
      eyes: '#fff6df',
      pom: '#49b8c8',
    },
    inks: {
      ink: '#15110f',
    },
    settings: {
      HATCHED: 1,
      WIDTH: 0.075,
      VARY: 0.45,
      ROUGH: 0.03,
      EYE_LINE: 0.04,
    },
    flat: {
      line: 'ink',
      width: 0.08,
    },
  },
  // Deep black shadows with carved lines.
  gothic: {
    engine: 'line',
    coat: {
      color: '#8e6f4e',
      tips: '#d9b27c',
      eyes: '#fff1c9',
      pom: '#b3202a',
    },
    darkEyes: 1,
    inks: {
      ink: '#0b090a',
      accent: '#7f97a6',
    },
    settings: {
      GOTHIC: 1,
      WIDTH: 0.09,
      VARY: 0.75,
      ROUGH: 0.045,
      EYE_LINE: 0.022,
    },
    flat: {
      line: 'ink',
      width: 0.09,
    },
  },
  // A dark room with light from above. The antenna is a small lamp.
  lantern: {
    engine: 'light',
    coat: {
      color: '#d9a53a',
      tips: '#ffe09a',
      eyes: '#ffe9c2',
      pom: '#ffd27a',
    },
    inks: {
      ink: '#0c1114',
      accent: '#5f7f86',
      glow: '#ffb14a',
      paper: '#fff4d6',
    },
    settings: {
      LANTERN: 1,
    },
    lens: true,
    back: true,
    flat: {
      dim: 0.95,
    },
  },
  // Misprinted colors, dots and a spray of marks.
  graffiti: {
    engine: 'line',
    coat: {
      color: '#12c9e8',
      tips: '#8ff3f0',
      eyes: '#ffffff',
      pom: '#ff3d9a',
    },
    inks: {
      ink: '#1b1140',
      paper: '#ffffff',
      accent: '#5a3df0',
      glow: '#ffe53b',
    },
    settings: {
      GRAFFITI: 1,
      WIDTH: 0.06,
      VARY: 0.35,
      STICKER: 0.07,
      EYE_LINE: 0.035,
    },
    reach: 0.2,
    boil: 6,
    margin: 0.04,
    flat: {
      line: 'ink',
      width: 0.06,
    },
  },
  // Airbrushed bands of sky with stars in the shade.
  pulp: {
    engine: 'paint',
    material: 'clay',
    coat: {
      color: '#ef6a3c',
      tips: '#f9b45c',
      eyes: '#fff3d2',
      pom: '#37b7b0',
    },
    inks: {
      accent: '#113c55',
      glow: '#ffe3a6',
    },
    settings: {
      PULP: 1,
    },
  },
  // Brass rays and rivets around enamel, with portholes for eyes.
  deco: {
    engine: 'craft',
    material: 'clay',
    coat: {
      color: '#1f6f78',
      tips: '#8fd6cc',
      eyes: '#f2ffe9',
      pom: '#d9a441',
    },
    inks: {
      paper: '#fff0c4',
      accent: '#c8923a',
      glow: '#8ff0c0',
      ink: '#101c22',
    },
    settings: {
      BRASS: 1,
    },
    flat: {
      line: 'accent',
      width: 0.09,
    },
  },
  // Ice with snow on the head and fire inside.
  frost: {
    engine: 'craft',
    material: 'clay',
    coat: {
      color: '#7fb4d6',
      tips: '#d9f1fb',
      eyes: '#fff3d0',
      pom: '#ff8a2b',
    },
    inks: {
      paper: '#ffffff',
      glow: '#ff8a2b',
    },
    settings: {
      ICE: 1,
    },
    reach: 0.12,
  },
  // Trembling ink of the first cartoons, with film grain.
  rubberhose: {
    engine: 'line',
    material: 'clay',
    coat: {
      color: '#1f1b1a',
      tips: '#6b625a',
      eyes: '#1a1614',
      pom: '#c8402f',
    },
    inks: {
      ink: '#14100f',
      paper: '#f3e6c8',
    },
    settings: {
      HOSE: 1,
      WIDTH: 0.05,
      VARY: 0.25,
      ROUGH: 0.03,
      ROUGH_SCALE: 5,
      STICKER: 0.035,
      FILM: 0.16,
    },
    boil: 8,
    reach: 0.12,
    flat: {
      line: 'ink',
      width: 0.05,
      sheet: 'paper',
    },
  },
  // Soft light in two steps with a bright rim and no outline.
  toon: {
    engine: 'line',
    coat: {
      color: '#36b1a4',
      tips: '#a5ecb4',
      eyes: '#fffbe8',
      pom: '#ffcf70',
    },
    inks: {
      paper: '#fff6cf',
    },
    settings: {
      TOON: 1,
    },
  },
  // Sand with long crests, a woven band and sparkling grains.
  dunes: {
    engine: 'light',
    material: 'clay',
    coat: {
      color: '#e8893c',
      tips: '#ffdf9e',
      eyes: '#fffbea',
      pom: '#fff0b8',
    },
    inks: {
      paper: '#fff2b0',
    },
    settings: {
      DUNES: 1,
    },
    reach: 0.36,
  },
  // A body of light with drifting specks.
  spirit: {
    engine: 'light',
    coat: {
      color: '#5cc8f2',
      tips: '#c4f4ff',
      eyes: '#ffffff',
      pom: '#eaffff',
    },
    inks: {
      ink: '#0c1e42',
      glow: '#8fe8ff',
      paper: '#ffffff',
    },
    settings: {
      SPIRIT: 1,
    },
    back: true,
    reach: 0.36,
    fringe: {
      height: 0.62,
    },
    pool: true,
  },
  // Black in gray fog, with white eyes and grass.
  silhouette: {
    engine: 'light',
    coat: {
      color: '#a9adaf',
      tips: '#dfe2e3',
      eyes: '#ffffff',
      pom: '#0a0a0b',
    },
    inks: {
      ink: '#08080a',
      paper: '#f1f3f3',
      glow: '#ffffff',
    },
    settings: {
      SILHOUETTE: 1,
    },
    boil: 9,
    back: true,
    reach: 0.36,
    fringe: {
      height: 0.8,
    },
    flat: {
      body: 'ink',
      wire: 'ink',
      line: 'paper',
      width: 0.04,
    },
  },
  // One stroke of a dry brush around a pale wash.
  sumi: {
    engine: 'paint',
    coat: {
      color: '#3a3a40',
      eyes: '#141416',
      pom: '#c9352b',
    },
    inks: {
      paper: '#f6f0e2',
      ink: '#17171b',
    },
    settings: {
      SUMI: 1,
    },
    reach: 0.12,
    flat: {
      body: 'paper',
      wire: 'ink',
      line: 'ink',
      width: 0.08,
      sheet: 'paper',
    },
  },
  // Black, white and one color, cut out in a hurry.
  pop: {
    engine: 'line',
    coat: {
      color: '#e5001c',
      tips: '#ff4b4b',
      eyes: '#ffffff',
      pom: '#ffffff',
    },
    inks: {
      ink: '#0a0a0c',
      paper: '#ffffff',
    },
    settings: {
      POP: 1,
      WIDTH: 0.05,
      VARY: 0.3,
      STICKER: 0.06,
      EDGE: 0.03,
      EYE_LINE: 0.04,
    },
    reach: 0.2,
    boil: 2.5,
    margin: 0.15,
    flat: {
      line: 'ink',
      width: 0.06,
    },
  },
  // Three flat colors for the three sides of an impossible building.
  temple: {
    engine: 'craft',
    material: 'clay',
    coat: {
      color: '#f2a0a8',
      tips: '#ffe3c8',
      eyes: '#fff3cf',
      pom: '#ffd36e',
    },
    inks: {
      paper: '#fff9ee',
      accent: '#5fb4b0',
      glow: '#ffc873',
      ink: '#3c4a78',
    },
    settings: {
      STONE: 1,
    },
  },
  // Large blocks with a small picture on every side.
  block: {
    engine: 'block',
    material: 'clay',
    coat: {
      color: '#9a6a44',
      tips: '#7ccf4b',
      eyes: '#fbfbf6',
      pom: '#e4c14a',
    },
    inks: {
      paper: '#e8cfa8',
      accent: '#2f6b2a',
      ink: '#2b2a45',
    },
    settings: {
      CRAFT: 1,
      ROD_SIZE: 1.85,
    },
    blocks: {
      cell: [0.272, 0.272, 0.272],
      square: 0.034,
    },
    margin: 0.05,
  },
  // Sharp red glass with white edges.
  shard: {
    engine: 'facet',
    material: 'clay',
    coat: {
      color: '#d3101e',
      tips: '#ff6a5e',
      eyes: '#17161b',
      pom: '#17161b',
    },
    darkEyes: 0.5,
    inks: {
      paper: '#ffffff',
    },
    settings: {
      ROD_STEPS: 6,
      SHARD: 1,
      RIM: 0,
    },
    facets: {
      corners: 13,
      rings: [0.72, 0.34],
      jitter: 1,
    },
  },
  // Quill strokes and gold leaf on vellum.
  manuscript: {
    engine: 'line',
    coat: {
      color: '#2f5f93',
      tips: '#86a9c4',
      eyes: '#f4e8c8',
      pom: '#c23b22',
    },
    inks: {
      ink: '#4a2c17',
      paper: '#efe0b9',
      accent: '#c8932a',
      glow: '#ffe28a',
    },
    settings: {
      QUILL: 1,
      WIDTH: 0.034,
      VARY: 0.5,
      ROUGH: 0.022,
      STICKER: 0.07,
      EYE_LINE: 0.024,
    },
    reach: 0.12,
    margin: 0.04,
    flat: {
      line: 'ink',
      width: 0.04,
    },
  },
  // Layers of hills with pines and a low sun inside the body.
  forest: {
    engine: 'light',
    material: 'clay',
    coat: {
      color: '#8a3b5c',
      tips: '#ff9a5a',
      eyes: '#fff3d8',
      pom: '#ffd98a',
    },
    inks: {
      ink: '#2a1030',
      accent: '#f0603a',
      glow: '#ffb45a',
      paper: '#fff0bf',
    },
    settings: {
      FOREST: 1,
    },
    reach: 0.36,
  },
  // Coarse pixels with few colors.
  cartridge: {
    engine: 'pixel',
    coat: {
      color: '#d82800',
      tips: '#fc9838',
      eyes: '#fcfcfc',
      pom: '#3cbcfc',
    },
    inks: {
      ink: '#080808',
    },
    settings: {
      OUTLINE: 1,
      GRAIN: 0,
      SHADOW_GRAIN: 0,
      LIFT: 1.2,
      FULL: 0.42,
    },
    grid: 34,
    growth: 0.65,
    tones: 3,
    margin: 0.05,
    flat: {
      line: 'ink',
      width: 0.09,
    },
  },
  // Four shades of green on a display with visible dots.
  handheld: {
    engine: 'pixel',
    coat: {
      color: '#5a8a2c',
      tips: '#9fbf1f',
      eyes: '#12361c',
      pom: '#eef79a',
    },
    darkEyes: 0.45,
    inks: {
      ink: '#12361c',
    },
    settings: {
      LCD: 1,
      GRAIN: 0.02,
      SHADOW_GRAIN: 0.2,
      LIFT: 1.05,
      VOLUME: 0.6,
      FULL: 0.3,
      HALO: 0.55,
    },
    grid: 46,
    growth: 0.3,
    shades: ['#c4d64a', '#8fae22', '#3f7434', '#15381c'],
    flat: {
      line: 'ink',
      width: 0.07,
    },
  },
  // Tubes of light around a sunset over a grid.
  neon: {
    engine: 'light',
    material: 'clay',
    coat: {
      color: '#ff2f92',
      tips: '#ff9ad0',
      eyes: '#eaffff',
      pom: '#ffd23f',
    },
    inks: {
      ink: '#12062b',
      accent: '#23e6ff',
      glow: '#ffc93f',
    },
    settings: {
      NEON: 1,
    },
    back: true,
    reach: 0.36,
    pool: true,
    flat: {
      body: 'ink',
      line: 'coat',
      width: 0.06,
    },
  },
  // Thin even lines with flat colors and small ticks for shade.
  clearline: {
    engine: 'line',
    coat: {
      color: '#f1a98a',
      tips: '#ffd9b0',
      eyes: '#fff9ea',
      pom: '#3fa7a3',
    },
    inks: {
      ink: '#2b2540',
      accent: '#a98fc4',
    },
    settings: {
      CLEAR: 1,
      WIDTH: 0.02,
      EYE_LINE: 0.018,
    },
    flat: {
      line: 'ink',
      width: 0.03,
    },
  },
  // Hard shade, a ring of light on the head and glossy eyes.
  anime: {
    engine: 'line',
    coat: {
      color: '#f79ac0',
      tips: '#ffd3e4',
      eyes: '#5b2a6e',
      pom: '#ffe07a',
    },
    inks: {
      ink: '#7a2f5c',
      accent: '#ff6f91',
      glow: '#ff9ce0',
    },
    settings: {
      ANIME: 1,
      WIDTH: 0.026,
      VARY: 0.4,
      EYE_LINE: 0.02,
    },
    flat: {
      line: 'ink',
      width: 0.035,
    },
  },
  // Rows of stitches with a pattern, and buttons for eyes.
  knit: {
    engine: 'craft',
    material: 'clay',
    coat: {
      color: '#d9483b',
      tips: '#f7c9a8',
      eyes: '#4a2b20',
      pom: '#fbf1de',
    },
    inks: {
      paper: '#fbf1de',
      accent: '#2f5d56',
    },
    settings: {
      YARN: 1,
    },
  },
  // Printed cloth held together by visible stitches.
  patchwork: {
    engine: 'craft',
    material: 'clay',
    coat: {
      color: '#d9694f',
      tips: '#f3c96b',
      eyes: '#fff6e2',
      pom: '#5b93a8',
    },
    inks: {
      paper: '#fff6e2',
      accent: '#5b93a8',
      glow: '#8bb174',
      ink: '#3f2a2e',
    },
    settings: {
      CLOTH: 1,
    },
  },
  // Shiny toy bricks with studs.
  bricks: {
    engine: 'block',
    material: 'clay',
    coat: {
      color: '#f5bd12',
      tips: '#ffe98a',
      eyes: '#ffffff',
      pom: '#e1262b',
    },
    inks: {
      paper: '#ffffff',
    },
    settings: {
      BRICK: 1,
    },
    blocks: {
      cell: [0.21, 0.19, 0.21],
      square: 0.02,
    },
    studs: true,
    margin: 0.04,
  },
  // Wax strokes over rough paper with a shaky outline.
  crayon: {
    engine: 'paint',
    coat: {
      color: '#f2603f',
      tips: '#ffb03b',
      eyes: '#fffdf5',
      pom: '#3b8fe0',
    },
    inks: {
      paper: '#fffdf3',
      ink: '#5b2c56',
    },
    settings: {
      CRAYON: 1,
    },
    boil: 2.5,
    reach: 0.12,
    flat: {
      line: 'ink',
      width: 0.05,
    },
  },
  // Graphite hatching with the first guide lines left in.
  pencil: {
    engine: 'paint',
    coat: {
      color: '#6d6f78',
      eyes: '#2f3036',
      pom: '#6d6f78',
    },
    inks: {
      paper: '#fbfaf5',
      ink: '#33343b',
    },
    settings: {
      PENCIL: 1,
    },
    flat: {
      body: 'paper',
      wire: 'ink',
      line: 'ink',
      width: 0.04,
      sheet: 'paper',
    },
  },
  // Blue lines and graded colors with waves at the hem.
  woodblock: {
    engine: 'line',
    coat: {
      color: '#2b5b84',
      tips: '#8fb9c4',
      eyes: '#f6ead0',
      pom: '#d0412c',
    },
    inks: {
      ink: '#152a4a',
      paper: '#f3e6cb',
    },
    settings: {
      WOODBLOCK: 1,
      WIDTH: 0.036,
      VARY: 0.5,
      ROUGH: 0.014,
      EYE_LINE: 0.022,
    },
    flat: {
      line: 'ink',
      width: 0.045,
    },
  },
  // Bright pieces held by lead.
  glass: {
    engine: 'craft',
    material: 'clay',
    coat: {
      color: '#2c6fd1',
      tips: '#66d0e0',
      eyes: '#fff2b8',
      pom: '#f2b632',
    },
    inks: {
      paper: '#ffffff',
      accent: '#d93a4a',
      glow: '#ef8a24',
      ink: '#1b1b22',
    },
    settings: {
      LEAD: 1,
    },
    flat: {
      line: 'ink',
      width: 0.06,
    },
  },
  // See-through light with scan lines and short glitches.
  hologram: {
    engine: 'light',
    material: 'clay',
    coat: {
      color: '#129ee0',
      tips: '#a8f4ff',
      eyes: '#f4ffff',
      pom: '#54d8ff',
    },
    inks: {
      accent: '#ff4f8b',
      glow: '#3fd4ff',
    },
    settings: {
      HOLOGRAM: 1,
    },
    back: true,
    reach: 0.36,
    pool: true,
    flat: {
      line: 'tip',
      width: 0.03,
    },
  },
  // Shiny plastic of early computer graphics.
  glossy: {
    engine: 'craft',
    material: 'clay',
    coat: {
      color: '#e03a1e',
      tips: '#ffb45c',
      eyes: '#ffffff',
      pom: '#ffd21f',
    },
    inks: {
      paper: '#cfe6ff',
      accent: '#5a4fd0',
    },
    settings: {
      GLOSSY: 1,
    },
    flat: {
      gloss: true,
    },
  },
  // Two or three calm flat colors without an outline.
  pastel: {
    engine: 'line',
    material: 'clay',
    coat: {
      color: '#a9c79b',
      tips: '#eef0c6',
      eyes: '#3f3a4a',
      pom: '#f2a65a',
    },
    settings: {
      PASTEL: 1,
    },
  },
  // Fine pixels with a colored outline.
  pixel: {
    engine: 'pixel',
    coat: {
      color: '#4f6bff',
      tips: '#7fe3f5',
      eyes: '#fff3dc',
      pom: '#ffd89b',
    },
    inks: {
      ink: '#1c1a3f',
    },
    settings: {
      EDGE_TONE: 0.62,
      GRAIN: 0.03,
      SHADOW_GRAIN: 0.2,
      LIFT: 1.1,
      SOCKET: 1,
    },
    grid: 72,
    flat: {
      line: 'ink',
      width: 0.05,
    },
  },
  // Pixels under soft light with dust in the air.
  diorama: {
    engine: 'pixel',
    coat: {
      color: '#3f7fb8',
      tips: '#9fe0d0',
      eyes: '#fff3dc',
      pom: '#ffc45a',
    },
    inks: {
      ink: '#1a2238',
      glow: '#ffd79a',
    },
    settings: {
      BLOOM: 1,
      EDGE_TONE: 0.55,
      GRAIN: 0,
      SHADOW_GRAIN: 0.1,
      LIFT: 1.1,
      SOCKET: 1,
      FULL: 0.3,
    },
    grid: 52,
    growth: 0,
    tones: 5,
    flat: {
      line: 'ink',
      width: 0.05,
    },
  },
  // Small cubes seen from above.
  voxel: {
    engine: 'block',
    material: 'clay',
    coat: {
      color: '#f2683c',
      tips: '#ffc65c',
      eyes: '#fffaf0',
      pom: '#43c0d0',
    },
    inks: {
      paper: '#ffffff',
    },
    blocks: {
      cell: [0.155, 0.155, 0.155],
      square: 0.052,
    },
    margin: 0.04,
  },
  // Flat triangles with a cornered outline.
  lowpoly: {
    engine: 'facet',
    material: 'clay',
    coat: {
      color: '#1fa38c',
      tips: '#c8ee62',
      eyes: '#fffdf0',
      pom: '#ff8f5a',
    },
    inks: {
      paper: '#ffffff',
    },
    settings: {
      ROD_STEPS: 7,
    },
    facets: {
      corners: 21,
      rings: [0.8, 0.5, 0.2],
      jitter: 0.8,
    },
  },
  // Few triangles that shiver, drawn in coarse dithered pixels.
  retro: {
    engine: 'facet',
    material: 'clay',
    coat: {
      color: '#7d6bb5',
      tips: '#e0b9c9',
      eyes: '#f7ecd0',
      pom: '#d99a3c',
    },
    inks: {
      paper: '#ffffff',
    },
    settings: {
      ROD_STEPS: 5,
      RETRO: 1,
      SNAP: 26,
      HARD: 1,
    },
    facets: {
      corners: 12,
      rings: [0.68, 0.3],
      jitter: 0.4,
    },
    grid: 92,
    boil: 5,
  },
  // A small model on a tile, seen through a lens with little depth.
  miniature: {
    engine: 'craft',
    coat: {
      color: '#e8483a',
      tips: '#ffb07a',
      eyes: '#fffaf0',
      pom: '#ffd84a',
    },
    inks: {
      accent: '#77b84a',
      glow: '#b98149',
      paper: '#fff6e0',
    },
    settings: {
      LENS: 1,
    },
    lens: true,
    zoom: 0.79,
    tile: true,
  },
  // Pigment that pools at the edges of rough paper.
  watercolor: {
    engine: 'paint',
    coat: {
      color: '#4c86c6',
      tips: '#e58fb2',
      eyes: '#fffdf6',
      pom: '#eeb340',
    },
    inks: {
      paper: '#fdfbf4',
    },
    settings: {
      WASH: 1,
    },
    reach: 0.15,
  },
  // Ink lines, dots and a hard highlight.
  comic: {
    engine: 'line',
    coat: {
      color: '#2196f3',
      tips: '#8fdcff',
      eyes: '#ffffff',
      pom: '#ffd12e',
    },
    inks: {
      ink: '#141230',
      paper: '#ffffff',
    },
    settings: {
      COMIC: 1,
      WIDTH: 0.055,
      VARY: 0.55,
      EYE_LINE: 0.028,
    },
    flat: {
      line: 'ink',
      width: 0.055,
    },
  },
  // Sheets of colored paper with shadows between them.
  papercut: {
    engine: 'craft',
    material: 'clay',
    coat: {
      color: '#f27059',
      tips: '#ffd9a0',
      eyes: '#fffaf0',
      pom: '#4aa8a0',
    },
    inks: {
      paper: '#fff8ec',
      ink: '#3b1d2c',
    },
    settings: {
      PAPER: 1,
    },
    reach: 0.16,
    flat: {
      line: 'paper',
      width: 0.06,
    },
  },
  // Clay with fingerprints, shot in twelve pictures per second.
  claymation: {
    engine: 'craft',
    material: 'clay',
    coat: {
      color: '#7fae3f',
      tips: '#d4e07c',
      eyes: '#fbf4e2',
      pom: '#e8663c',
    },
    inks: {
      paper: '#ffffff',
      ink: '#1d1a18',
      accent: '#5c8a35',
    },
    settings: {
      PLASTICINE: 1,
    },
    boil: 6,
    fps: 12,
  },
  // Clay pressed into shape by hand, with a shallow cup under every thumb.
  thumbprint: {
    engine: 'craft',
    material: 'clay',
    coat: {
      color: '#2f9f97',
      tips: '#8fd6c4',
      eyes: '#f6f0e2',
      pom: '#e9a32c',
    },
    darkEyes: 1,
    inks: {
      ink: '#17120f',
      paper: '#f6f0e2',
      accent: '#8fa65a',
    },
    settings: {
      THUMBED: 1,
    },
  },
  // Black-edged pixels of paint that swirls under the lines of an old screen.
  vortex: {
    engine: 'pixel',
    material: 'clay',
    coat: {
      color: '#1e6b50',
      eyes: '#f6f1e5',
      pom: '#d9383a',
    },
    inks: {
      ink: '#0c0f0e',
      paper: '#f6f1e5',
      accent: '#d9383a',
      glow: '#2e7cf6',
    },
    signals: {
      coat: '#f6f1e5',
      live: '#2e7cf6',
      notify: '#d9383a',
      asking: '#f6f1e5',
      failed: '#d9383a',
      success: '#38a07b',
    },
    settings: {
      SWIRL: 1,
      OUTLINE: 1,
      RING: 1,
      GRAIN: 0,
      SHADOW_GRAIN: 0,
      FULL: 0.3,
    },
    grid: 64,
    growth: 0.3,
    boil: 8,
    margin: 0.05,
    flat: {
      line: 'ink',
      width: 0.06,
    },
  },
  // Dark marble with stepped brass, amber lamps and water stains.
  marble: {
    engine: 'tableau',
    material: 'clay',
    coat: {
      color: '#165e63',
      eyes: '#f3b27a',
      pom: '#d97828',
    },
    inks: {
      ink: '#0b2225',
      paper: '#f0ddb0',
      accent: '#d4a853',
      glow: '#d97828',
    },
    signals: {
      coat: '#d4a853',
      live: '#3f9ba1',
      notify: '#d97828',
      asking: '#d4a853',
      failed: '#d97828',
      success: '#d4a853',
    },
    settings: {
      MARBLE: 1,
    },
    flat: {
      line: 'accent',
      width: 0.05,
      sheet: 'ink',
    },
  },
  // Cold blue cliffs in pixels, with snow on every ledge.
  summit: {
    engine: 'pixel',
    material: 'clay',
    coat: {
      color: '#4fb1fc',
      eyes: '#0e2b4b',
      pom: '#fb4955',
    },
    inks: {
      ink: '#0e2b4b',
      paper: '#f2faff',
      accent: '#eaa2e1',
      glow: '#fb4955',
    },
    signals: {
      coat: '#fb4955',
      live: '#f69ffc',
      notify: '#fb4955',
      asking: '#f69ffc',
      failed: '#4fb1fc',
      success: '#f69ffc',
    },
    settings: {
      SUMMIT: 1,
      HALO: 0.98,
      EDGE_TONE: 0.6,
      EDGE_INK: 0.94,
      GRAIN: 0,
      SHADOW_GRAIN: 0,
      FULL: 0.3,
    },
    grid: 60,
    growth: 0.2,
    boil: 6,
    flat: {
      line: 'ink',
      width: 0.05,
    },
  },
  // Oil paint in the dark, with one warm beam from behind.
  chiaroscuro: {
    engine: 'tableau',
    material: 'clay',
    coat: {
      color: '#e2c089',
      eyes: '#f0d9b0',
      pom: '#e2c089',
    },
    darkEyes: 1,
    inks: {
      ink: '#341e1b',
      paper: '#f7e6c6',
      accent: '#385d6b',
      glow: '#c4534b',
    },
    signals: {
      coat: '#97695f',
      live: '#6f97a6',
      notify: '#c4534b',
      asking: '#e2c089',
      failed: '#c4534b',
      success: '#e2c089',
    },
    settings: {
      CHIAROSCURO: 1,
    },
    back: true,
    reach: 0.36,
    flat: {
      body: 'ink',
      line: 'accent',
      width: 0.07,
    },
  },
  // Near-black pixels before bright mist, wrapped in red.
  dungeon: {
    engine: 'pixel',
    material: 'clay',
    coat: {
      color: '#0e2944',
      eyes: '#ffe473',
      pom: '#ffe473',
    },
    inks: {
      ink: '#071421',
      paper: '#ffe473',
      accent: '#c02a29',
      glow: '#99c6bb',
    },
    signals: {
      coat: '#4a7ba6',
      live: '#99c6bb',
      notify: '#ffe473',
      asking: '#ffe473',
      failed: '#d8413e',
      success: '#99c6bb',
    },
    settings: {
      DUNGEON: 1,
      OUTLINE: 1,
      RING: 1,
      GRAIN: 0,
      SHADOW_GRAIN: 0,
      FULL: 0.3,
    },
    grid: 60,
    growth: 0.2,
    flat: {
      line: 'glow',
      width: 0.05,
      sheet: 'ink',
    },
  },
  // Hard planes of wood and copper with gears between them.
  clockwork: {
    engine: 'tableau',
    material: 'clay',
    coat: {
      color: '#824d28',
      eyes: '#efdfd0',
      pom: '#c98a55',
    },
    inks: {
      ink: '#1c1512',
      paper: '#efdfd0',
      accent: '#b9a673',
      glow: '#b64734',
    },
    signals: {
      coat: '#94714f',
      live: '#b9a673',
      notify: '#b64734',
      asking: '#c98a55',
      failed: '#b64734',
      success: '#b9a673',
    },
    settings: {
      CLOCKWORK: 1,
    },
    flat: {
      line: 'ink',
      width: 0.04,
    },
  },
  // Patched tin in fine pixels, at the edge of the light of a lamp.
  lamplight: {
    engine: 'pixel',
    material: 'clay',
    coat: {
      color: '#459450',
      eyes: '#f7e3b8',
      pom: '#e9b665',
    },
    inks: {
      ink: '#241d36',
      paper: '#f7e3b8',
      accent: '#4b4069',
      glow: '#e9b665',
    },
    signals: {
      coat: '#8577b5',
      live: '#5fb26a',
      notify: '#e9b665',
      asking: '#e9b665',
      failed: '#a396d0',
      success: '#5fb26a',
    },
    settings: {
      LAMPLIGHT: 1,
      RING: 1,
      EDGE_TONE: 0.45,
      GRAIN: 0,
      SHADOW_GRAIN: 0,
      FULL: 0.2,
    },
    grid: 84,
    flat: {
      line: 'ink',
      width: 0.05,
    },
  },
  // A black iron boiler under snow, with one fire inside.
  boiler: {
    engine: 'tableau',
    material: 'clay',
    coat: {
      color: '#2b5270',
      eyes: '#dfeaf2',
      pom: '#dfeaf2',
    },
    darkEyes: 1,
    inks: {
      ink: '#1b232b',
      paper: '#dfeaf2',
      accent: '#5f8bad',
      glow: '#e25822',
    },
    signals: {
      coat: '#6c8496',
      live: '#5f8bad',
      notify: '#e25822',
      asking: '#e25822',
      failed: '#5f8bad',
      success: '#dfeaf2',
    },
    settings: {
      BOILER: 1,
    },
    back: true,
    flat: {
      body: 'ink',
      line: 'accent',
      width: 0.05,
      sheet: 'ink',
    },
  },
  // A figure of matte clay next to huge things from a desk.
  puppet: {
    engine: 'tableau',
    material: 'clay',
    coat: {
      color: '#af4329',
      eyes: '#fbe9c8',
      pom: '#dc9718',
    },
    inks: {
      ink: '#2c2233',
      paper: '#fbe9c8',
      accent: '#526dae',
      glow: '#dc9718',
    },
    signals: {
      coat: '#af4329',
      live: '#526dae',
      notify: '#dc9718',
      asking: '#dc9718',
      failed: '#cf5a3c',
      success: '#938721',
    },
    settings: {
      PUPPET: 1,
    },
    back: true,
    flat: {
      line: 'ink',
      width: 0.035,
    },
  },
  // White panels in a patch of sun, some of them out of place.
  panels: {
    engine: 'tableau',
    material: 'clay',
    coat: {
      color: '#0885e6',
      eyes: '#0885e6',
      pom: '#f49341',
    },
    inks: {
      ink: '#354046',
      paper: '#edece6',
      accent: '#f49341',
    },
    signals: {
      coat: '#74838b',
      live: '#f49341',
      notify: '#f49341',
      asking: '#f49341',
      failed: '#f49341',
      success: '#f49341',
    },
    settings: {
      PANELS: 1,
    },
    flat: {
      body: 'paper',
      line: 'ink',
      width: 0.035,
    },
  },
  // A few wide planes in one cold color, with a red mark.
  chiseled: {
    engine: 'tableau',
    material: 'clay',
    coat: {
      color: '#20a4b5',
      eyes: '#fbe3c0',
      pom: '#d92b2b',
    },
    inks: {
      ink: '#241b1d',
      paper: '#fbe3c0',
      accent: '#d92b2b',
      glow: '#e09132',
    },
    signals: {
      coat: '#241b1d',
      live: '#20a4b5',
      notify: '#e09132',
      asking: '#e09132',
      failed: '#d92b2b',
      success: '#20a4b5',
    },
    settings: {
      CHISELED: 1,
    },
    flat: {
      wire: 'coat',
      line: 'ink',
      width: 0.05,
    },
  },
  // Dark 3D in coarse pixels with a small circle of light.
  alarm: {
    engine: 'facet',
    material: 'clay',
    coat: {
      color: '#576773',
      eyes: '#f3d486',
      pom: '#f3d486',
    },
    inks: {
      ink: '#0b0d0f',
      paper: '#f3d486',
      accent: '#c23100',
      glow: '#e20005',
    },
    signals: {
      coat: '#7d909e',
      live: '#a3b4c0',
      notify: '#c23100',
      asking: '#f3d486',
      failed: '#e20005',
      success: '#f3d486',
    },
    settings: {
      ROD_STEPS: 5,
      ROD_CASE: 0.03,
      ALARM: 1,
      SNAP: 40,
      HARD: 1,
    },
    facets: {
      corners: 12,
      rings: [0.74, 0.4],
      jitter: 0,
      even: true,
    },
    grid: 110,
    boil: 9,
    flat: {
      line: 'ink',
      width: 0.05,
    },
  },
  // Red crystal in a white shell of few polygons.
  crystal: {
    engine: 'facet',
    material: 'clay',
    coat: {
      color: '#e61e2a',
      eyes: '#ffffff',
      pom: '#181b20',
    },
    inks: {
      ink: '#181b20',
      paper: '#ffffff',
      accent: '#c6ced8',
    },
    signals: {
      coat: '#181b20',
      live: '#181b20',
      notify: '#e61e2a',
      asking: '#181b20',
      failed: '#e61e2a',
      success: '#181b20',
    },
    settings: {
      ROD_STEPS: 6,
      ROD_CASE: 0.032,
      CRYSTAL: 1,
      RIM: 0.95,
    },
    facets: {
      corners: 13,
      rings: [0.82, 0.58, 0.3],
      jitter: 0.8,
      opening: [0.7, 0.52],
    },
    flat: {
      body: 'paper',
      opening: 'coat',
      line: 'accent',
      width: 0.06,
    },
  },
  // Small cubes in real light, with one corner blown open.
  rubble: {
    engine: 'block',
    material: 'clay',
    coat: {
      color: '#8f6044',
      eyes: '#f4f2ee',
      pom: '#a3a09c',
    },
    inks: {
      ink: '#231a16',
      paper: '#f4f2ee',
      accent: '#af7729',
      glow: '#e9994b',
    },
    signals: {
      coat: '#af7729',
      live: '#a3a09c',
      notify: '#e9994b',
      asking: '#e9994b',
      failed: '#e9994b',
      success: '#af7729',
    },
    settings: {
      RUBBLE: 1,
      ROD_SIZE: 1.8,
      ROD_RIM: 0.02,
    },
    blocks: {
      cell: [0.11, 0.11, 0.11],
      square: 0.055,
      blast: 0.5,
    },
    margin: 0.04,
    flat: {
      line: 'ink',
      width: 0.04,
    },
  },
  // A dark city behind thin arcs of gold, with a glowing blade.
  filigree: {
    engine: 'tableau',
    material: 'clay',
    coat: {
      color: '#0f4a3f',
      eyes: '#fbeaa0',
      pom: '#12e6a9',
    },
    darkEyes: 1,
    inks: {
      ink: '#4d0f0e',
      paper: '#fbeaa0',
      accent: '#f9de5b',
      glow: '#12e6a9',
    },
    signals: {
      coat: '#12e6a9',
      live: '#12e6a9',
      notify: '#d3610a',
      asking: '#f9de5b',
      failed: '#d3610a',
      success: '#12e6a9',
    },
    settings: {
      FILIGREE: 1,
    },
    reach: 0.36,
    flat: {
      line: 'accent',
      width: 0.03,
      sheet: 'ink',
    },
  },
  // Battered yellow plates with thick outlines, before red mesas.
  scrapyard: {
    engine: 'tableau',
    material: 'clay',
    coat: {
      color: '#f2b705',
      eyes: '#199ec7',
      pom: '#d92b3a',
    },
    inks: {
      ink: '#161412',
      paper: '#fff3cf',
      accent: '#d92b3a',
      glow: '#199ec7',
    },
    signals: {
      coat: '#f2b705',
      live: '#199ec7',
      notify: '#d92b3a',
      asking: '#f2b705',
      failed: '#d92b3a',
      success: '#199ec7',
    },
    settings: {
      SCRAPYARD: 1,
    },
    back: true,
    margin: 0.04,
    flat: {
      line: 'ink',
      width: 0.09,
    },
  },
  // A small animal in a red cloth, between paper trees and candles.
  altar: {
    engine: 'tableau',
    material: 'clay',
    coat: {
      color: '#e0242a',
      eyes: '#1c1419',
      pom: '#e0242a',
    },
    darkEyes: 0,
    inks: {
      ink: '#1c1419',
      paper: '#f2ead9',
      accent: '#6e355e',
      glow: '#e0242a',
    },
    signals: {
      coat: '#f2ead9',
      live: '#f2ead9',
      notify: '#e0242a',
      asking: '#f2ead9',
      failed: '#e0242a',
      success: '#f2ead9',
    },
    settings: {
      ALTAR: 1,
    },
    back: true,
    margin: 0.12,
    flat: {
      line: 'ink',
      width: 0.08,
      opening: 'paper',
      form: 'round',
    },
  },
  // A woodcut in bone, rust and solid black, lit by a torch.
  crypt: {
    engine: 'tableau',
    material: 'clay',
    coat: {
      color: '#6e4735',
      eyes: '#141112',
      pom: '#b82924',
    },
    darkEyes: 0,
    inks: {
      ink: '#141112',
      paper: '#d4c2a3',
      accent: '#6e4735',
      glow: '#b82924',
    },
    signals: {
      coat: '#8f6650',
      live: '#d4c2a3',
      notify: '#b82924',
      asking: '#d4c2a3',
      failed: '#b82924',
      success: '#d4c2a3',
    },
    settings: {
      CRYPT: 1,
    },
    back: true,
    reach: 0.2,
    margin: 0.04,
    flat: {
      body: 'ink',
      opening: 'paper',
      line: 'coat',
      width: 0.05,
      sheet: 'ink',
    },
  },
  // A foggy harbor in slabs of oil paint, where only lamps are warm.
  harbor: {
    engine: 'tableau',
    material: 'clay',
    coat: {
      color: '#4d697a',
      eyes: '#eec471',
      pom: '#d49e3b',
    },
    darkEyes: 1,
    inks: {
      ink: '#333330',
      paper: '#b9c6cc',
      accent: '#4d697a',
      glow: '#d49e3b',
    },
    signals: {
      coat: '#aebec7',
      live: '#d49e3b',
      notify: '#d49e3b',
      asking: '#d49e3b',
      failed: '#b04230',
      success: '#d49e3b',
    },
    settings: {
      HARBOR: 1,
    },
    back: true,
    margin: 0.04,
    flat: {
      line: 'ink',
      width: 0.05,
    },
  },
  // Two hard tones with headphones, before a burst that follows the beat.
  backbeat: {
    engine: 'tableau',
    material: 'clay',
    coat: {
      color: '#ff5a1f',
      eyes: '#191333',
      pom: '#00d8ff',
    },
    inks: {
      ink: '#191333',
      paper: '#fffbe6',
      accent: '#00d8ff',
      glow: '#ffd426',
    },
    signals: {
      coat: '#ff5a1f',
      live: '#00d8ff',
      notify: '#ff5a1f',
      asking: '#ff5a1f',
      failed: '#ff5a1f',
      success: '#00d8ff',
    },
    settings: {
      BACKBEAT: 1,
    },
    back: true,
    margin: 0.12,
    flat: {
      line: 'ink',
      width: 0.07,
    },
  },
  // Nearly black pixels between two neon lights, on a worn videotape.
  videotape: {
    engine: 'pixel',
    material: 'clay',
    coat: {
      color: '#130d21',
      eyes: '#00e8ff',
      pom: '#ff2a85',
    },
    darkEyes: 1,
    inks: {
      ink: '#0a0713',
      paper: '#7b3fe4',
      accent: '#ff2a85',
      glow: '#00e8ff',
    },
    signals: {
      coat: '#7b3fe4',
      live: '#00e8ff',
      notify: '#ff2a85',
      asking: '#ff2a85',
      failed: '#ff2a85',
      success: '#00e8ff',
    },
    settings: {
      VIDEOTAPE: 1,
      OUTLINE: 1,
      RING: 1,
      GRAIN: 0,
      SHADOW_GRAIN: 0,
      FULL: 0.3,
    },
    grid: 64,
    growth: 0.3,
    flat: {
      line: 'accent',
      width: 0.05,
      sheet: 'ink',
    },
  },
  // A smooth black figure on a pier, before a waterwheel in the fog.
  fogbound: {
    engine: 'tableau',
    material: 'clay',
    coat: {
      color: '#0a0a0a',
      eyes: '#e2e2e2',
      pom: '#0a0a0a',
    },
    darkEyes: 1,
    inks: {
      ink: '#0a0a0a',
      paper: '#e2e2e2',
      accent: '#939393',
      glow: '#4a4a4a',
    },
    signals: {
      coat: '#0a0a0a',
      live: '#0a0a0a',
      notify: '#0a0a0a',
      asking: '#0a0a0a',
      failed: '#0a0a0a',
      success: '#0a0a0a',
    },
    settings: {
      FOGBOUND: 1,
    },
    boil: 9,
    back: true,
    flat: {
      line: 'accent',
      width: 0.04,
    },
  },
  // A small figure with a yellow scarf, in a dark room of huge things that lean.
  attic: {
    engine: 'tableau',
    material: 'clay',
    coat: {
      color: '#5d8c9c',
      eyes: '#d3e8ee',
      pom: '#eab938',
    },
    darkEyes: 1,
    inks: {
      ink: '#0f171b',
      paper: '#d3e8ee',
      accent: '#2a404a',
      glow: '#eab938',
    },
    signals: {
      coat: '#5d8c9c',
      live: '#a9cdd8',
      notify: '#eab938',
      asking: '#eab938',
      failed: '#eab938',
      success: '#a9cdd8',
    },
    settings: {
      ATTIC: 1,
    },
    boil: 8,
    back: true,
    reach: 0.36,
    flat: {
      line: 'ink',
      width: 0.05,
      dim: 0.3,
    },
  },
  // Leafy blocks at night, in the light of a torch that fades block by block.
  torchlight: {
    engine: 'block',
    material: 'clay',
    coat: {
      color: '#5d9b3a',
      eyes: '#ffd9a0',
      pom: '#e07a2e',
    },
    inks: {
      ink: '#1b1420',
      paper: '#ffd9a0',
      accent: '#8b5a2b',
      glow: '#e07a2e',
    },
    signals: {
      coat: '#cf9a5c',
      live: '#8f6fd6',
      notify: '#e07a2e',
      asking: '#e07a2e',
      failed: '#e07a2e',
      success: '#8ccb5e',
    },
    settings: {
      TORCHLIGHT: 1,
      ROD_SIZE: 1.7,
      ROD_RIM: 0.022,
    },
    blocks: {
      cell: [0.24, 0.24, 0.24],
      square: 0.06,
    },
    margin: 0.05,
    flat: {
      line: 'ink',
      width: 0.05,
    },
  },
  // A round ship with wide stripes, before a planet with a ring.
  starship: {
    engine: 'tableau',
    material: 'clay',
    coat: {
      color: '#e58b2e',
      eyes: '#ffe7bf',
      pom: '#d93848',
    },
    darkEyes: 1,
    inks: {
      ink: '#1d2840',
      paper: '#fbe6c6',
      accent: '#d93848',
      glow: '#18a6a8',
    },
    signals: {
      coat: '#e58b2e',
      live: '#fbdcab',
      notify: '#d93848',
      asking: '#e58b2e',
      failed: '#d93848',
      success: '#fbdcab',
    },
    settings: {
      STARSHIP: 1,
    },
    back: true,
    margin: 0.06,
    flat: {
      line: 'ink',
      width: 0.05,
      opening: 'ink',
      form: 'round',
    },
  },
  // White lines on solid black in two colors, on the deck of a ship.
  logbook: {
    engine: 'pixel',
    material: 'clay',
    coat: {
      color: '#1c1e1b',
      eyes: '#efefe2',
      pom: '#efefe2',
    },
    darkEyes: 1,
    inks: {
      ink: '#1c1e1b',
      paper: '#efefe2',
      accent: '#c4c4b4',
      glow: '#64665c',
    },
    signals: {
      coat: '#efefe2',
      live: '#efefe2',
      notify: '#efefe2',
      asking: '#efefe2',
      failed: '#efefe2',
      success: '#efefe2',
    },
    follow: {
      ink: [0.22, 0.6],
      paper: [0.95, 0.3],
    },
    settings: {
      LOGBOOK: 1,
      MONO: 1,
      RING: 1,
      GRAIN: 0,
      SHADOW_GRAIN: 0,
      FULL: 0.3,
    },
    grid: 128,
    flat: {
      body: 'ink',
      wire: 'paper',
      line: 'paper',
      width: 0.045,
      sheet: 'ink',
    },
  },
  // Coarse pixels on a stone bridge, sharp between blurred flowers and lights.
  bokeh: {
    engine: 'pixel',
    material: 'clay',
    coat: {
      color: '#4a778e',
      eyes: '#fbe6b8',
      pom: '#e8ae4c',
    },
    darkEyes: 1,
    inks: {
      ink: '#261e19',
      paper: '#fbe6b8',
      accent: '#7a4c2e',
      glow: '#e8ae4c',
    },
    signals: {
      coat: '#c69263',
      live: '#7fb0c6',
      notify: '#e8ae4c',
      asking: '#e8ae4c',
      failed: '#c98a55',
      success: '#7fb0c6',
    },
    settings: {
      BOKEH: 1,
      OUTLINE: 1,
      RING: 1,
      GRAIN: 0,
      SHADOW_GRAIN: 0,
      FULL: 0.3,
    },
    grid: 50,
    flat: {
      line: 'ink',
      width: 0.06,
      opening: 'ink',
      form: 'round',
    },
  },
  // Brush lines and a blue wash on a round sheet of rice paper.
  ricepaper: {
    engine: 'tableau',
    material: 'clay',
    coat: {
      color: '#2e9be6',
      eyes: '#1a1712',
      pom: '#2e9be6',
    },
    darkEyes: 0,
    inks: {
      ink: '#1a1712',
      paper: '#e8dfc8',
      accent: '#6d5b43',
      glow: '#2e9be6',
    },
    signals: {
      coat: '#6d5b43',
      live: '#2e9be6',
      notify: '#2e9be6',
      asking: '#2e9be6',
      failed: '#6d5b43',
      success: '#2e9be6',
    },
    settings: {
      RICEPAPER: 1,
    },
    back: true,
    margin: 0.04,
    flat: {
      body: 'paper',
      wire: 'coat',
      line: 'ink',
      width: 0.06,
    },
  },
  // A flat figure with a halo, on a page of parchment with a border of vines.
  marginalia: {
    engine: 'tableau',
    material: 'clay',
    coat: {
      color: '#b53226',
      eyes: '#f3e7cc',
      pom: '#c7963b',
    },
    inks: {
      ink: '#2a1a12',
      paper: '#e8d7b4',
      accent: '#2f5382',
      glow: '#c7963b',
    },
    signals: {
      coat: '#c7963b',
      live: '#2f5382',
      notify: '#b53226',
      asking: '#2f5382',
      failed: '#b53226',
      success: '#2f5382',
    },
    settings: {
      MARGINALIA: 1,
    },
    back: true,
    margin: 0.04,
    flat: {
      line: 'ink',
      width: 0.05,
      sheet: 'paper',
    },
  },
  // Black, white and red scraps with torn edges.
  heist: {
    engine: 'tableau',
    material: 'clay',
    coat: {
      color: '#0b0405',
      eyes: '#0b0405',
      pom: '#d71648',
    },
    darkEyes: 0,
    inks: {
      ink: '#0b0405',
      paper: '#fefcf7',
      accent: '#d71648',
      glow: '#e9a1ac',
    },
    signals: {
      coat: '#0b0405',
      live: '#fefcf7',
      notify: '#d71648',
      asking: '#fefcf7',
      failed: '#d71648',
      success: '#fefcf7',
    },
    settings: {
      HEIST: 1,
    },
    boil: 3,
    back: true,
    margin: 0.08,
    flat: {
      line: 'accent',
      width: 0.07,
      opening: 'paper',
      sheet: 'paper',
    },
  },
  // A blue tunic in hard cel shading on a windy hill, before paler and paler ridges.
  meadow: {
    engine: 'tableau',
    material: 'clay',
    coat: {
      color: '#3f7fb5',
      eyes: '#f1f6e8',
      pom: '#8db06f',
    },
    darkEyes: 1,
    inks: {
      ink: '#3c563d',
      paper: '#e4edd6',
      accent: '#8db06f',
      glow: '#3f7fb5',
    },
    signals: {
      coat: '#3f7fb5',
      live: '#e4edd6',
      notify: '#3f7fb5',
      asking: '#3f7fb5',
      failed: '#3f7fb5',
      success: '#8db06f',
    },
    settings: {
      MEADOW: 1,
    },
    back: true,
    zoom: 0.8,
    margin: 0.04,
    flat: {
      line: 'ink',
      width: 0.05,
    },
  },
  // Flat red with hose arms and white gloves, on the scratched film of a circus.
  matinee: {
    engine: 'tableau',
    material: 'clay',
    coat: {
      color: '#c8243a',
      eyes: '#1c1a1a',
      pom: '#3d5ba8',
    },
    darkEyes: 0,
    inks: {
      ink: '#1c1a1a',
      paper: '#f2e6c8',
      accent: '#3d5ba8',
      glow: '#c8243a',
    },
    signals: {
      coat: '#c8243a',
      live: '#3d5ba8',
      notify: '#c8243a',
      asking: '#f2e6c8',
      failed: '#c8243a',
      success: '#3d5ba8',
    },
    settings: {
      MATINEE: 1,
    },
    boil: 12,
    back: true,
    zoom: 0.8,
    margin: 0.12,
    flat: {
      line: 'ink',
      width: 0.08,
    },
  },
  // A dark hiker before a low sun, with ridges and pines in flat bands of dusk.
  lookout: {
    engine: 'tableau',
    material: 'clay',
    coat: {
      color: '#6e2b42',
      eyes: '#ffd58a',
      pom: '#f5a83d',
    },
    darkEyes: 1,
    inks: {
      ink: '#2b1822',
      paper: '#f5a83d',
      accent: '#df5831',
      glow: '#6e2b42',
    },
    signals: {
      coat: '#6e2b42',
      live: '#6e2b42',
      notify: '#df5831',
      asking: '#6e2b42',
      failed: '#df5831',
      success: '#6e2b42',
    },
    settings: {
      LOOKOUT: 1,
    },
    back: true,
    zoom: 0.8,
    margin: 0.04,
    flat: {
      line: 'paper',
      width: 0.04,
    },
  },
  // Pencil lines and a bleeding wash on bare paper, before a huge astrolabe.
  astrolabe: {
    engine: 'tableau',
    material: 'clay',
    coat: {
      color: '#6aa8b8',
      eyes: '#424a56',
      pom: '#d98c96',
    },
    darkEyes: 0,
    inks: {
      ink: '#424a56',
      paper: '#f2ece1',
      accent: '#d98c96',
      glow: '#6aa8b8',
    },
    signals: {
      coat: '#6aa8b8',
      live: '#6aa8b8',
      notify: '#d98c96',
      asking: '#d98c96',
      failed: '#424a56',
      success: '#6aa8b8',
    },
    settings: {
      ASTROLABE: 1,
    },
    back: true,
    zoom: 0.8,
    margin: 0.04,
    flat: {
      body: 'paper',
      line: 'ink',
      width: 0.035,
      sheet: 'paper',
    },
  },
  // Red planes in heavy black ink, with a gold shield between two ghost fires.
  brazier: {
    engine: 'tableau',
    material: 'clay',
    coat: {
      color: '#d9342b',
      eyes: '#f8dda6',
      pom: '#31b889',
    },
    darkEyes: 1,
    inks: {
      ink: '#181016',
      paper: '#e8a94b',
      accent: '#31b889',
      glow: '#d9342b',
    },
    signals: {
      coat: '#e8a94b',
      live: '#31b889',
      notify: '#d9342b',
      asking: '#e8a94b',
      failed: '#d9342b',
      success: '#31b889',
    },
    settings: {
      BRAZIER: 1,
    },
    back: true,
    zoom: 0.8,
    margin: 0.1,
    flat: {
      line: 'ink',
      width: 0.09,
      opening: 'ink',
    },
  },
  // A black hood with a pale face on an iron bridge, before bell towers in the mist.
  belfry: {
    engine: 'tableau',
    material: 'clay',
    coat: {
      color: '#0d1018',
      eyes: '#0d1018',
      pom: '#cfe3f0',
    },
    darkEyes: 0,
    inks: {
      ink: '#0d1018',
      paper: '#cfe3f0',
      accent: '#1b2a44',
      glow: '#4a6a8f',
    },
    signals: {
      coat: '#cfe3f0',
      live: '#cfe3f0',
      notify: '#cfe3f0',
      asking: '#cfe3f0',
      failed: '#cfe3f0',
      success: '#cfe3f0',
    },
    settings: {
      BELFRY: 1,
    },
    back: true,
    zoom: 0.84,
    margin: 0.04,
    flat: {
      line: 'glow',
      width: 0.05,
      opening: 'paper',
      form: 'round',
    },
  },
  // A plain red robe with a scarf, before a low sun over wide dunes.
  mirage: {
    engine: 'tableau',
    material: 'clay',
    coat: {
      color: '#9e2b25',
      eyes: '#f9efdf',
      pom: '#f9efdf',
    },
    darkEyes: 1,
    inks: {
      ink: '#561a16',
      paper: '#f9efdf',
      accent: '#d7a36c',
      glow: '#be6938',
    },
    signals: {
      coat: '#9e2b25',
      live: '#f9efdf',
      notify: '#9e2b25',
      asking: '#f9efdf',
      failed: '#9e2b25',
      success: '#f9efdf',
    },
    settings: {
      MIRAGE: 1,
    },
    back: true,
    zoom: 0.8,
    margin: 0.04,
    flat: {
      line: 'accent',
      width: 0.04,
    },
  },
  // Marble on floating stairs and arches that meet where they cannot.
  penrose: {
    engine: 'tableau',
    material: 'clay',
    coat: {
      color: '#e2e8ee',
      eyes: '#46437f',
      pom: '#df6b74',
    },
    darkEyes: 0,
    inks: {
      ink: '#46437f',
      paper: '#e2e8ee',
      accent: '#df6b74',
      glow: '#4ba8b0',
    },
    signals: {
      coat: '#e2e8ee',
      live: '#e2e8ee',
      notify: '#df6b74',
      asking: '#df6b74',
      failed: '#df6b74',
      success: '#4ba8b0',
    },
    settings: {
      PENROSE: 1,
    },
    back: true,
    zoom: 0.7,
    tile: true,
    margin: 0.04,
    flat: {
      line: 'ink',
      width: 0.04,
    },
  },
  // A glowing white body without details, deep in a dark green forest.
  glade: {
    engine: 'tableau',
    material: 'clay',
    coat: {
      color: '#b8eae2',
      eyes: '#0b262a',
      pom: '#b8eae2',
    },
    darkEyes: 0,
    inks: {
      ink: '#0b262a',
      paper: '#b8eae2',
      accent: '#276e61',
      glow: '#38a2af',
    },
    signals: {
      coat: '#b8eae2',
      live: '#b8eae2',
      notify: '#b8eae2',
      asking: '#b8eae2',
      failed: '#b8eae2',
      success: '#b8eae2',
    },
    settings: {
      GLADE: 1,
    },
    back: true,
    reach: 0.3,
    zoom: 0.8,
    margin: 0.06,
    flat: {
      line: 'accent',
      width: 0.05,
    },
  },
  // Few plump pixels: a farmer in a straw hat on a patch of land, seen from above.
  homestead: {
    engine: 'pixel',
    material: 'clay',
    coat: {
      color: '#e8ad32',
      eyes: '#5a2410',
      pom: '#8d3a19',
    },
    darkEyes: 0,
    inks: {
      ink: '#4a1f0e',
      paper: '#f7d98a',
      accent: '#8d3a19',
      glow: '#4d8e34',
    },
    signals: {
      coat: '#e8ad32',
      live: '#e8ad32',
      notify: '#f7d98a',
      asking: '#e8ad32',
      failed: '#8d3a19',
      success: '#e8ad32',
    },
    settings: {
      HOMESTEAD: 1,
      GRAIN: 0,
      SHADOW_GRAIN: 0,
      FULL: 0.3,
      EDGE_TONE: 0.62,
      EDGE_INK: 0.4,
    },
    grid: 80,
    zoom: 0.8,
    margin: 0.04,
    flat: {
      line: 'ink',
      width: 0.05,
    },
  },
}

export { LOOKS }
export type { FlatColor, FlatLook, InkName, Look, Opening }
