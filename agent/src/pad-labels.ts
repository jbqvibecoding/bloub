import { isLetter } from './doodle/edit.js'
import type { Crayon } from './doodle/crayons.js'
import type { AgentSticker } from './doodle/stickers.js'

/** Texts of the drawing pad. */
interface DoodlePadLabels {
  /** Name of the pad for assistive technology. */
  title: string
  /** Shown on the empty paper. */
  hint: string
  /** Button that makes a drawing on its own. */
  surprise: string
  undo: string
  clear: string
  /** Button that opens a page with the three kinds of files below, and the title of that page. */
  share: string
  /** Picture on paper. */
  picture: string
  /** Picture without a background. */
  cutout: string
  /** Film of a few seconds. */
  film: string
  /** Shown while the film is made. `{percent}` stands for the finished share. */
  filming: string
  /** Button that hands over a finished picture or film. */
  send: string
  /** Shown on that button when a picture or a film did not come out. Pressing it tries again. */
  failed: string
  /** Button that leaves the page. */
  back: string
  save: string
  /** Names of the four tools. */
  draw: string
  knead: string
  stickers: string
  letters: string
  /** What fingers can do with the clay. */
  press: string
  pull: string
  /** Name of the slider for the thickness of a line. */
  thickness: string
  /** Name of the row of colors. */
  colors: string
  /** What can be done with a sticker on the bot. */
  smaller: string
  larger: string
  turn: string
  remove: string
  /** Read out when lines have become a bot. */
  ready: string
  /** Shown when nothing more fits on the bot. */
  full: string
  /** Names of the crayons. */
  crayons: Partial<Record<Crayon, string>>
  /** Names of the stickers. Letters and digits go by themselves. */
  pieces: Partial<Record<AgentSticker, string>>
}

/** Texts other than names. */
type PadTexts = Omit<DoodlePadLabels, 'crayons' | 'pieces'>

const LABELS: PadTexts = {
  title: 'Drawing pad',
  hint: 'Draw anything. It comes to life as your bot.',
  surprise: 'Draw one for me',
  undo: 'Undo',
  clear: 'Clear',
  share: 'Share',
  picture: 'Picture',
  cutout: 'No background',
  film: 'Short film',
  filming: 'Making the film: {percent}%',
  send: 'Save or share',
  failed: 'That did not work. Try again',
  back: 'Back to the drawing',
  save: 'Save',
  draw: 'Draw',
  knead: 'Shape',
  stickers: 'Stickers',
  letters: 'Letters',
  press: 'Press into the clay to leave a dent.',
  pull: 'Start on the clay and pull past its edge for an arm, a leg or an ear.',
  thickness: 'Line thickness',
  colors: 'Colors',
  smaller: 'Smaller',
  larger: 'Larger',
  turn: 'Turn',
  remove: 'Remove',
  ready: 'Your bot is ready',
  full: 'Nothing more fits on this bot',
}

const CRAYON_LABELS: Record<Crayon, string> = {
  main: 'Color of the bot',
  tomato: 'Red',
  mustard: 'Yellow',
  leaf: 'Green',
  sky: 'Blue',
  plum: 'Purple',
  pink: 'Pink',
  bone: 'Beige',
  liquorice: 'Black',
}

/** Names that differ from the identifier of the sticker. */
const PIECE_LABELS: Partial<Record<AgentSticker, string>> = {
  tophat: 'Top hat',
  bow: 'Bow tie',
  bunny: 'Bunny ears',
  party: 'Party hat',
  eye: 'One eye',
}

/** Fill in the English texts. Labels can arrive from a native app as JSON, where `null` means none. */
function readTexts(labels: Partial<DoodlePadLabels> | undefined): PadTexts {
  const texts = { ...LABELS }

  for (const key of Object.keys(LABELS) as (keyof PadTexts)[]) {
    texts[key] = labels?.[key] ?? LABELS[key]
  }

  return texts
}

function nameCrayon(crayon: Crayon, labels: Partial<DoodlePadLabels> | undefined): string {
  return labels?.crayons?.[crayon] ?? CRAYON_LABELS[crayon]
}

function namePiece(sticker: AgentSticker, labels: Partial<DoodlePadLabels> | undefined): string {
  const name = labels?.pieces?.[sticker] ?? PIECE_LABELS[sticker]

  return name ?? (isLetter(sticker) ? sticker : sticker[0]!.toUpperCase() + sticker.slice(1))
}

export { nameCrayon, namePiece, readTexts }
export type { DoodlePadLabels, PadTexts }
