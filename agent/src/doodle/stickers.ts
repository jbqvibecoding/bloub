// Ported from claystickers.js of claymation by Narinthon Yangngam (MIT). See THIRD_PARTY_NOTICES.md.

import {
  ball,
  blend,
  block,
  carve,
  coil,
  cone,
  cylinder,
  ellipsoid,
  intersect,
  move,
  rotate,
  union,
} from './clay.js'
import { GLYPHS } from './letters.js'
import type { Field, Point } from './clay.js'
import type { Paint } from './crayons.js'
import type { Place } from './strokes.js'

/** Left, bottom, back, right, top and front of a part. */
type Room = readonly [number, number, number, number, number, number]

/** Piece of a sticker in its own space, where the sticker is about one unit wide and faces the viewer. */
type StickerPart = {
  /** Color of the part. A part without one takes the color of the sticker. */
  paint?: Paint
  /** Brightness compared with its color. */
  tone?: number
} & (
  | {
      field: Field
      room: Room
    }
  | {
      /** Outline that swells up like a drawn one. */
      line: readonly Place[]
      depth: number
      z?: number
    }
)

/** Ready-made piece that can be pressed onto a drawing. */
interface StickerShape {
  /**
   * `lay` follows the clay under it, `wear` stands on top with the head inside, `pair` goes on each
   * side or under each foot, and `eyes` decides where the eyes are.
   */
  how: 'lay' | 'wear' | 'pair' | 'eyes'
  /** Color unless another one is chosen. */
  paint: Paint
  /** Middle of its picture, and how wide that is. */
  frame: readonly [number, number]
  parts?: () => StickerPart[]
  /** Eyes as x, y and radius. */
  eyes?: readonly (readonly [number, number, number])[]
  /** Rims as x, y and radius. An eye behind one does not look past it. */
  rims?: readonly (readonly [number, number, number])[]
  /** Distance from the clay. */
  lift?: number
  /** Whether it bends as a whole instead of following every bump. */
  isStiff?: boolean
  /** Whether it takes the place of the mouth. */
  isMouth?: boolean
  /** Width of a letter. */
  width?: number
}

type StickerId =
  | 'eyes'
  | 'glasses'
  | 'nose'
  | 'moustache'
  | 'smile'
  | 'ears'
  | 'tophat'
  | 'bow'
  | 'star'
  | 'heart'
  | 'bunny'
  | 'crown'
  | 'tie'
  | 'flower'
  | 'shoes'
  | 'party'
  | 'eye'

type Letter =
  | 'A'
  | 'B'
  | 'C'
  | 'D'
  | 'E'
  | 'F'
  | 'G'
  | 'H'
  | 'I'
  | 'J'
  | 'K'
  | 'L'
  | 'M'
  | 'N'
  | 'O'
  | 'P'
  | 'Q'
  | 'R'
  | 'S'
  | 'T'
  | 'U'
  | 'V'
  | 'W'
  | 'X'
  | 'Y'
  | 'Z'
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'

/** Name of a ready-made piece. Letters and digits are pieces of their own. */
type AgentSticker = StickerId | Letter

const TAU = Math.PI * 2

/** Height of a letter, and half of its thickness. */
const LETTER_HEIGHT = 0.78
const LETTER_RADIUS = 0.105

/** Colors of the letters, one after the other. */
const RAINBOW: readonly Paint[] = ['tomato', 'mustard', 'sky', 'leaf', 'pink', 'plum']

const LETTERS: readonly Letter[] = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'] as Letter[]

/** Places around the middle, one for each of equal angles. */
function around<Value>(count: number, place: (angle: number, i: number) => Value) {
  return Array.from({ length: count }, (_, i) => place((i / count) * TAU, i))
}

/** Points along a curve that is given from 0 to 1. */
function curve<Value>(place: (share: number) => Value, count = 24) {
  return Array.from({ length: count + 1 }, (_, i) => place(i / count))
}

/** Cut the corners of an outline twice, until it runs as smoothly as a thumb leaves it. */
function soften(outline: readonly Place[]) {
  let line = outline

  for (let pass = 0; pass < 2; pass++) {
    line = line.flatMap(([x, y], i): Place[] => {
      const [u, v] = line[(i + 1) % line.length]!

      return [
        [x * 0.75 + u * 0.25, y * 0.75 + v * 0.25],
        [x * 0.25 + u * 0.75, y * 0.25 + v * 0.75],
      ]
    })
  }

  return line
}

function flip(line: readonly Place[]) {
  return line.map(([x, y]): Place => [-x, y])
}

/** Close half of an outline with its mirror image. */
function mirror(half: readonly Place[]) {
  return [...half, ...flip(half).reverse()]
}

/** Ring that faces the viewer. */
function ring(radius: number, thickness: number, cx: number): Field {
  return (x, y, z) => Math.hypot(Math.hypot(x - cx, y) - radius, z) - thickness
}

const STAR = around(10, (angle, i): Place => {
  const radius = i % 2 ? 0.25 : 0.47

  return [Math.sin(angle) * radius, Math.cos(angle) * radius]
})

const HEART = around(48, (angle): Place => [
  0.46 * Math.sin(angle) ** 3,
  (13 * Math.cos(angle) - 5 * Math.cos(2 * angle) - 2 * Math.cos(3 * angle) - Math.cos(4 * angle)) *
    0.0285 +
    0.04,
])

const GRIN = soften([
  [-0.47, 0.21],
  [-0.38, 0.235],
  [-0.2, 0.175],
  [0, 0.155],
  [0.2, 0.175],
  [0.38, 0.235],
  [0.47, 0.21],
  ...curve((share): Place => {
    const angle = share * 2.9 + 0.12

    return [0.45 * Math.cos(angle), 0.12 - 0.45 * Math.sin(angle) ** 0.75]
  }, 22),
])

const WING = soften([
  [0.06, 0.06],
  [0.2, 0.16],
  [0.42, 0.235],
  [0.47, 0.17],
  [0.445, 0],
  [0.47, -0.17],
  [0.42, -0.235],
  [0.2, -0.16],
  [0.06, -0.06],
])

function createCrown(): StickerPart[] {
  function wall(x: number, y: number, z: number) {
    const turn = (Math.atan2(x, z) / TAU) * 7 + 0.5
    const share = Math.abs(turn - Math.floor(turn) - 0.5) * 2
    const top = 0.2 + 0.2 * (1 - share)

    return Math.max(Math.abs(Math.hypot(x, z) - 0.4 - y * 0.1) - 0.05, y - top, -0.02 - y) * 0.7 - 0.012
  }

  const balls = around(7, (angle) => ball(Math.sin(angle) * 0.445, 0.425, Math.cos(angle) * 0.445, 0.055))
  const gems = [-1, 0, 1].map((i) => {
    const angle = (i / 7) * TAU
    const radius = i ? 0.05 : 0.065

    return ellipsoid(Math.sin(angle) * 0.46, 0.12, Math.cos(angle) * 0.46, radius, radius, 0.05)
  })

  return [
    {
      field: blend(0.02, wall, ...balls),
      room: [-0.54, -0.07, -0.54, 0.54, 0.52, 0.54],
    },
    {
      field: union(...gems),
      room: [-0.44, 0.03, 0.2, 0.44, 0.21, 0.55],
      paint: 'tomato',
    },
  ]
}

function createTie(): StickerPart[] {
  return [
    {
      line: mirror([
        [0.065, -0.1],
        [0.1, -0.4],
        [0.165, -0.76],
        [0.08, -0.88],
        [0, -0.96],
      ]),
      depth: 0.55,
    },
    {
      line: mirror([
        [0.125, 0.015],
        [0.07, -0.13],
      ]),
      depth: 0.8,
      z: 0.025,
    },
    ...[-0.3, -0.5, -0.7].map((y, i): StickerPart => {
      const half = 0.075 + i * 0.026
      const front = 0.11 + i * 0.014

      return {
        field: coil(
          [
            [-half, y - 0.05, 0.06],
            [-half * 0.5, y - 0.025, front],
            [half * 0.5, y + 0.025, front],
            [half, y + 0.05, 0.06],
          ],
          0.028,
        ),
        room: [-half - 0.05, y - 0.1, 0, half + 0.05, y + 0.1, 0.19],
        paint: 'cream',
      }
    }),
  ]
}

function createBunnyEars(): StickerPart[] {
  function pair(y: number, z: number, rx: number, ry: number, rz: number) {
    return union(
      ...[-1, 1].map((side) =>
        move(rotate(ellipsoid(0, y, z, rx, ry, rz), -side * 0.2), side * 0.17, 0, 0),
      ),
    )
  }

  return [
    {
      field: pair(0.38, 0, 0.155, 0.53, 0.1),
      room: [-0.54, -0.22, -0.15, 0.54, 0.98, 0.15],
    },
    {
      field: pair(0.42, 0.075, 0.085, 0.37, 0.05),
      room: [-0.47, 0, 0, 0.47, 0.86, 0.17],
      paint: 'pink',
    },
  ]
}

function createPartyHat(): StickerPart[] {
  return [
    {
      field: cone(0, 0, 0, 0.36, 0.05, 0.9, 0.03),
      room: [-0.41, -0.05, -0.41, 0.41, 0.95, 0.41],
    },
    {
      field: coil(
        curve((share): Point => {
          const y = 0.1 + share * 0.68
          const angle = share * Math.PI * 6
          const radius = 0.35 * (1 - y / 1.02)

          return [Math.sin(angle) * radius, y, Math.cos(angle) * radius]
        }, 60),
        0.04,
        0.028,
      ),
      room: [-0.42, 0.03, -0.42, 0.42, 0.84, 0.42],
      paint: 'mustard',
    },
    {
      field: blend(
        0.02,
        ball(0, 0.92, 0, 0.09),
        ...around(6, (angle) => ball(Math.cos(angle) * 0.075, 0.92 + Math.sin(angle) * 0.075, 0.03, 0.05)),
      ),
      room: [-0.17, 0.75, -0.14, 0.17, 1.09, 0.14],
      paint: 'pink',
    },
  ]
}

function createMoustache(): StickerPart[] {
  const sides = [-1, 1].map((side) =>
    coil(
      curve((share): Point => [
        side * (0.05 + 0.43 * Math.sin(share * 1.9)),
        0.03 - 0.1 * Math.sin(share * Math.PI * 0.75) + 0.26 * share ** 3.2,
        0.055,
      ]),
      0.12,
      0.03,
    ),
  )

  return [
    {
      field: blend(0.025, ...sides),
      room: [-0.54, -0.18, -0.09, 0.54, 0.23, 0.2],
    },
  ]
}

function createShoe(): StickerPart[] {
  return [
    {
      field: blend(
        0.1,
        ellipsoid(0.1, -0.12, 0.13, 0.36, 0.25, 0.34),
        coil(
          [
            [-0.1, 0.22, 0],
            [-0.1, -0.1, 0],
          ],
          0.22,
          0.24,
        ),
      ),
      room: [-0.42, -0.42, -0.33, 0.52, 0.5, 0.52],
    },
    {
      field: intersect(ellipsoid(0.06, -0.27, 0.09, 0.45, 0.16, 0.42), (_, y) => y + 0.24),
      room: [-0.45, -0.48, -0.39, 0.56, -0.19, 0.57],
      paint: 'cream',
    },
    {
      field: union(
        coil(
          [
            [-0.16, 0.06, 0.24],
            [0, 0.03, 0.37],
            [0.14, 0.07, 0.36],
          ],
          0.032,
        ),
        coil(
          [
            [-0.16, 0.17, 0.21],
            [-0.04, 0.14, 0.29],
            [0.08, 0.16, 0.25],
          ],
          0.032,
        ),
      ),
      room: [-0.22, -0.03, 0.13, 0.2, 0.23, 0.43],
      paint: 'cream',
    },
  ]
}

/** Roll a letter from clay along its strokes. */
function createLetter(letter: Letter): StickerPart[] {
  const [width, lines] = GLYPHS[letter]!
  const half = (width * LETTER_HEIGHT) / 2 + LETTER_RADIUS + 0.05
  const high = LETTER_HEIGHT / 2 + LETTER_RADIUS + 0.05

  return [
    {
      field: blend(
        0.03,
        ...lines.map((line) =>
          coil(
            line.map(([x, y]): Point => [(x - width / 2) * LETTER_HEIGHT, (y - 0.5) * LETTER_HEIGHT, 0.03]),
            LETTER_RADIUS,
          ),
        ),
      ),
      room: [-half, -high, -0.11, half, high, 0.17],
    },
  ]
}

const PIECES: Record<StickerId, StickerShape> = {
  eyes: {
    how: 'eyes',
    paint: 'liquorice',
    frame: [0, 1.12],
    eyes: [
      [-0.26, 0, 0.25],
      [0.26, 0, 0.25],
    ],
  },
  glasses: {
    how: 'lay',
    lift: 0.1,
    isStiff: true,
    paint: 'plum',
    frame: [0, 1.12],
    rims: [
      [-0.265, 0, 0.205],
      [0.265, 0, 0.205],
    ],
    parts: () => [
      {
        field: blend(
          0.03,
          ring(0.205, 0.042, -0.265),
          ring(0.205, 0.042, 0.265),
          coil(
            [
              [-0.08, 0.05, 0.01],
              [0, 0.085, 0.03],
              [0.08, 0.05, 0.01],
            ],
            0.036,
          ),
          coil(
            [
              [-0.46, 0.05, 0],
              [-0.5, 0.07, -0.1],
            ],
            0.036,
          ),
          coil(
            [
              [0.46, 0.05, 0],
              [0.5, 0.07, -0.1],
            ],
            0.036,
          ),
        ),
        room: [-0.56, -0.27, -0.16, 0.56, 0.27, 0.09],
      },
    ],
  },
  nose: {
    how: 'lay',
    paint: 'tomato',
    frame: [0, 1.12],
    parts: () => [
      {
        field: ellipsoid(0, 0, 0.14, 0.48, 0.43, 0.42),
        room: [-0.53, -0.48, -0.32, 0.53, 0.48, 0.6],
      },
    ],
  },
  moustache: {
    how: 'lay',
    paint: 'cocoa',
    frame: [0.02, 1.12],
    parts: createMoustache,
  },
  smile: {
    how: 'lay',
    isMouth: true,
    paint: 'maroon',
    frame: [-0.07, 1.12],
    parts: () => [
      {
        line: GRIN,
        depth: 0.3,
      },
      {
        field: block(0, 0.095, 0.085, 0.3, 0.055, 0.035, 0.035),
        room: [-0.35, 0, 0.02, 0.35, 0.19, 0.16],
        paint: 'cream',
      },
      {
        field: ellipsoid(0, -0.19, 0.055, 0.23, 0.115, 0.075),
        room: [-0.28, -0.35, -0.05, 0.28, -0.03, 0.17],
        paint: 'pink',
      },
    ],
  },
  ears: {
    how: 'pair',
    paint: 'pink',
    frame: [0, 1.75],
    parts: () => [
      {
        field: carve(
          0.05,
          ellipsoid(0, 0, 0, 0.36, 0.47, 0.22),
          ellipsoid(-0.03, 0.02, 0.25, 0.21, 0.3, 0.17),
        ),
        room: [-0.41, -0.52, -0.27, 0.41, 0.52, 0.27],
      },
      {
        field: ellipsoid(-0.03, 0.01, 0.07, 0.165, 0.25, 0.07),
        room: [-0.25, -0.3, -0.05, 0.19, 0.32, 0.19],
        tone: 0.68,
      },
    ],
  },
  tophat: {
    how: 'wear',
    paint: 'liquorice',
    frame: [0.27, 1.12],
    parts: () => [
      {
        field: blend(
          0.03,
          cylinder(0, 0.03, 0, 0.5, 0.035, 0.03),
          cone(0, 0.02, 0, 0.29, 0.34, 0.56, 0.04),
        ),
        room: [-0.55, -0.05, -0.55, 0.55, 0.64, 0.55],
      },
      {
        field: cylinder(0, 0.14, 0, 0.318, 0.055, 0.025),
        room: [-0.37, 0.05, -0.37, 0.37, 0.23, 0.37],
        paint: 'tomato',
      },
    ],
  },
  bow: {
    how: 'lay',
    paint: 'tomato',
    frame: [0, 1.12],
    parts: () => [
      {
        line: WING,
        depth: 0.7,
        z: 0.03,
      },
      {
        line: flip(WING),
        depth: 0.7,
        z: 0.03,
      },
      {
        field: block(0, 0, 0.08, 0.085, 0.1, 0.08, 0.06),
        room: [-0.13, -0.15, -0.05, 0.13, 0.15, 0.2],
      },
      {
        field: union(
          ...[
            [0.23, 0.05],
            [0.36, -0.08],
            [0.375, 0.11],
            [0.2, -0.07],
          ].flatMap(([x, y]) => [-1, 1].map((side) => ellipsoid(side * x!, y!, 0.155, 0.036, 0.036, 0.04))),
        ),
        room: [-0.45, -0.15, 0.06, 0.45, 0.18, 0.23],
        paint: 'cream',
      },
    ],
  },
  star: {
    how: 'lay',
    paint: 'mustard',
    frame: [0, 1.16],
    parts: () => [
      {
        line: STAR,
        depth: 0.62,
      },
    ],
  },
  heart: {
    how: 'lay',
    paint: 'tomato',
    frame: [0, 1.12],
    parts: () => [
      {
        line: HEART,
        depth: 0.55,
      },
    ],
  },
  bunny: {
    how: 'wear',
    paint: 'cream',
    frame: [0.38, 1.12],
    parts: createBunnyEars,
  },
  crown: {
    how: 'wear',
    paint: 'mustard',
    frame: [0.21, 1.12],
    parts: createCrown,
  },
  tie: {
    how: 'lay',
    paint: 'sky',
    frame: [-0.48, 1.12],
    parts: createTie,
  },
  flower: {
    how: 'lay',
    paint: 'pink',
    frame: [0, 1.12],
    parts: () => [
      {
        field: union(...around(6, (angle) => rotate(ellipsoid(0, 0.29, 0.05, 0.145, 0.2, 0.085), -angle))),
        room: [-0.54, -0.54, -0.07, 0.54, 0.54, 0.18],
      },
      {
        field: ellipsoid(0, 0, 0.09, 0.165, 0.165, 0.1),
        room: [-0.21, -0.21, -0.04, 0.21, 0.21, 0.23],
        paint: 'mustard',
      },
    ],
  },
  shoes: {
    how: 'pair',
    paint: 'sky',
    frame: [0, 2.4],
    parts: createShoe,
  },
  party: {
    how: 'wear',
    paint: 'leaf',
    frame: [0.45, 1.24],
    parts: createPartyHat,
  },
  eye: {
    how: 'eyes',
    paint: 'liquorice',
    frame: [0, 1.12],
    eyes: [[0, 0, 0.5]],
  },
}

const STICKERS = {
  ...PIECES,
  ...(Object.fromEntries(
    LETTERS.map((letter, i): [Letter, StickerShape] => [
      letter,
      {
        how: 'lay',
        paint: RAINBOW[i % RAINBOW.length]!,
        frame: [0, 1.12],
        width: GLYPHS[letter]![0] * LETTER_HEIGHT + LETTER_RADIUS * 2,
        parts: () => createLetter(letter),
      },
    ]),
  ) as Record<Letter, StickerShape>),
} satisfies Record<AgentSticker, StickerShape>

/** Every ready-made piece in display order, with the letters and digits at the end. */
const STICKER_IDS: readonly AgentSticker[] = [...(Object.keys(PIECES) as StickerId[]), ...LETTERS]

/**
 * Pieces in the order in which a saved drawing counts them, which must never change. Sunglasses hide
 * the eyes, which show the state, so there are none here and their place stays empty.
 */
const SAVED_STICKERS: readonly (AgentSticker | null)[] = [
  'eyes',
  'glasses',
  'nose',
  'moustache',
  'smile',
  'ears',
  'tophat',
  'bow',
  'star',
  'heart',
  null,
  'bunny',
  'crown',
  'tie',
  'flower',
  'shoes',
  'party',
  'eye',
  ...LETTERS,
]

function isSticker(value: unknown): value is AgentSticker {
  return typeof value === 'string' && Object.hasOwn(STICKERS, value)
}

export { LETTERS, SAVED_STICKERS, STICKERS, STICKER_IDS, isSticker }
export type { AgentSticker, Room, StickerPart, StickerShape }
