// The colors come from doodle.js of claymation by Narinthon Yangngam (MIT). See THIRD_PARTY_NOTICES.md.

/**
 * Color of a line. `main` is the color of the avatar and changes with its `color` and `artStyle`. The
 * others keep their own color in every art style.
 */
type Crayon = 'main' | 'tomato' | 'mustard' | 'leaf' | 'sky' | 'plum' | 'pink' | 'bone' | 'liquorice'

/** Everything that a piece of a doodle can be colored with. Some parts of stickers have their own. */
type Paint = Crayon | 'cream' | 'cocoa' | 'maroon'

/** Colors with a fixed value as `#rrggbb`. */
const PAINTS: Record<Exclude<Paint, 'main'>, string> = {
  tomato: '#db3f28',
  mustard: '#f0ae27',
  leaf: '#4b9a4a',
  sky: '#3b84cc',
  plum: '#7a4690',
  pink: '#f08fa9',
  bone: '#e2cda4',
  liquorice: '#2e2b30',
  cream: '#f1e6cf',
  cocoa: '#6b3d28',
  maroon: '#5a1c1f',
}

/** Crayons with a fixed color, in the order in which a saved drawing counts them. */
const FIXED_CRAYONS = [
  'tomato',
  'mustard',
  'leaf',
  'sky',
  'plum',
  'pink',
  'bone',
  'liquorice',
] as const satisfies readonly Crayon[]

/** Every crayon in display order. The first one is the default. */
const CRAYON_IDS: readonly Crayon[] = ['main', ...FIXED_CRAYONS]

function isCrayon(value: unknown): value is Crayon {
  return CRAYON_IDS.includes(value as Crayon)
}

/** Color that shows on clay of a color. */
function contrastOf(crayon: Crayon): Crayon {
  return crayon === 'liquorice' ? 'bone' : 'liquorice'
}

/** Whether big cartoon eyes are drawn in the color, whatever the clay under them. */
function isPlain(crayon: Crayon) {
  return crayon === 'liquorice' || crayon === 'bone'
}

export { CRAYON_IDS, FIXED_CRAYONS, PAINTS, contrastOf, isCrayon, isPlain }
export type { Crayon, Paint }
