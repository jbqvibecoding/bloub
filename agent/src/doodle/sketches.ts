// The drawings come from sketches.js of claymation by Narinthon Yangngam (MIT). See THIRD_PARTY_NOTICES.md.

import { boxOf } from './strokes.js'
import type { Crayon } from './crayons.js'
import type { Ink } from './raise.js'
import type { Place } from './strokes.js'

type SketchId =
  | 'penguin'
  | 'fish'
  | 'whale'
  | 'bird'
  | 'rabbit'
  | 'ghost'
  | 'person'
  | 'star'
  | 'mushroom'
  | 'cactus'
  | 'snowman'
  | 'octopus'
  | 'dinosaur'
  | 'snail'
  | 'turtle'

/** Colors of the lines after the body. */
const RAINBOW: readonly Crayon[] = ['tomato', 'mustard', 'leaf', 'sky', 'plum', 'pink']

/**
 * Drawings made the way a hand makes them: a few loose lines in a box of 100 by 100 with y pointing
 * down. The first line is the body.
 */
const DRAWINGS: Record<SketchId, readonly string[]> = {
  penguin: [
    '50,8 61,11 68,20 69,30 73,40 79,53 81,66 76,78 63,85 49,89 35,85 24,77 20,64 22,51 29,40 32,29 33,19 40,11 50,8',
    '29,40 19,50 14,64',
    '73,40 84,47 89,58',
    '35,85 31,94 23,97',
    '63,85 69,92 79,97',
  ],
  fish: [
    '6,58 14,44 28,34 44,32 58,40 68,50 80,38 92,30 90,44 86,56 90,70 92,82 80,74 68,64 56,74 42,82 26,80 13,70 7,60',
    '36,34 42,20 54,22',
  ],
  whale: [
    '8,64 10,49 22,39 38,36 54,40 66,49 74,59 80,51 80,39 87,44 96,40 94,53 87,62 78,71 68,84 54,94 38,97 23,92 12,81 8,66',
    '36,36 36,24 32,15 24,12 19,16',
    '36,24 40,16 48,12 54,16',
  ],
  bird: [
    '24,40 34,26 50,22 66,28 76,42 76,58 66,70 50,74 34,70 24,58 23,44',
    '76,46 90,50 77,56',
    '42,74 41,86 40,97',
    '58,74 59,86 61,97',
    '24,50 12,42 6,30',
  ],
  rabbit: [
    '30,97 20,86 18,70 24,54 34,46 30,30 28,14 33,6 40,14 43,30 46,42 54,42 58,28 64,12 71,7 74,17 70,32 66,46 76,56 81,72 78,88 68,97 50,98 32,97',
  ],
  ghost: [
    '18,95 18,70 20,46 28,26 42,14 58,13 72,24 80,44 82,68 83,94 74,84 66,96 57,84 48,96 39,84 30,96 19,95',
    '20,56 8,50 3,38',
    '81,56 92,60 98,72',
  ],
  person: [
    '36,24 42,12 54,8 66,13 71,26 67,39 55,45 43,41 37,28',
    '54,45 53,58 52,72',
    '53,53 40,48 27,38',
    '53,53 66,48 80,34',
    '52,72 44,84 36,97',
    '52,72 61,84 70,97',
  ],
  star: [
    '50,5 56,20 62,35 78,36 95,38 82,49 69,59 74,76 79,94 64,84 50,75 36,85 22,95 26,77 31,59 18,49 5,39 22,37 38,36 44,20 49,7',
  ],
  mushroom: [
    '8,52 12,34 26,18 46,11 66,14 84,28 93,48 84,57 64,58 64,78 68,96 50,98 34,96 38,78 37,58 18,58 9,54',
    '24,38 30,32 36,38 30,44 25,40',
    '64,30 71,26 77,33 70,39 64,32',
  ],
  cactus: [
    '42,97 36,85 34,66 35,45 38,25 44,10 50,4 56,10 62,25 65,45 66,66 64,85 58,97 50,98 42,97',
    '36,55 24,54 16,48 14,34 18,24 24,23 27,30 27,43 30,47',
    '64,62 76,60 84,54 87,42 85,31 79,28 74,34 74,47 70,52',
    '50,4 47,0 53,0 50,4',
  ],
  snowman: [
    '28,96 20,88 18,78 22,68 30,62 34,56 33,48 36,40 42,34 38,26 40,17 47,10 55,9 63,14 66,23 64,31 60,36 66,42 69,50 68,58 64,64 72,69 80,77 80,87 74,94 62,98 50,99 38,98 28,96',
    '33,55 22,51 12,45 6,36',
    '67,55 78,50 88,43 95,33',
  ],
  octopus: [
    '20,45 24,34 34,24 50,18 66,24 76,34 80,45 78,55 70,62 50,65 30,62 22,55 20,45',
    '28,58 18,66 12,78 10,92 14,97',
    '38,62 30,72 28,84 30,95',
    '48,63 44,76 46,88 50,97',
    '62,62 66,75 64,88 60,97',
    '72,60 80,70 82,84 80,95',
    '78,55 88,64 92,78 92,92',
  ],
  dinosaur: [
    '22,70 21,58 32,47 48,43 60,38 65,26 69,14 77,8 88,10 95,17 92,25 82,27 75,31 74,44 79,57 76,69 62,75 46,77 32,76 23,71',
    '38,76 37,87 36,97',
    '64,74 65,86 67,97',
    '21,62 12,66 5,76 3,85',
    '29,49 32,37 39,46',
    '43,44 47,31 54,42',
  ],
  snail: [
    '8,91 13,86 28,84 47,84 63,81 70,75 76,73 84,75 89,82 91,90 86,95 76,97 50,97 24,97 11,95 8,91',
    '20,84 20,70 25,57 35,47 46,42 58,42 69,48 76,58 78,70 74,80 65,84 48,86 30,86 20,84',
    '76,73 74,60 71,48 70,36 67,32',
    '84,75 86,62 88,51 91,40 95,37',
  ],
  turtle: [
    '18,78 20,62 30,48 46,40 62,42 74,52 78,66 76,78 60,84 38,84 22,82 18,78',
    '28,76 33,62 43,54 55,53 65,60 70,76',
    '76,64 86,58 94,60 95,68 88,74 78,74',
    '30,83 29,92 26,97',
    '62,83 63,92 66,97',
    '19,72 10,76 6,82',
  ],
}

const SKETCH_IDS = Object.keys(DRAWINGS) as readonly SketchId[]

/** Height of a drawing on the paper. */
const HEIGHT = 1.35

/** Points of the finished line for each point of a drawing. */
const DETAIL = 5

/** Follow a smooth curve through some points. It never overshoots in a tight corner. */
function smooth(points: readonly Place[]): Place[] {
  const last = points.length - 1

  // Both ends go on in the direction of the line.
  function at(i: number): Place {
    if (i < 0) {
      return [2 * points[0]![0] - points[1]![0], 2 * points[0]![1] - points[1]![1]]
    }

    if (i > last) {
      return [2 * points[last]![0] - points[last - 1]![0], 2 * points[last]![1] - points[last - 1]![1]]
    }

    return points[i]!
  }

  const count = points.length * DETAIL

  return Array.from({ length: count + 1 }, (_, step): Place => {
    const along = (step / count) * last
    const i = Math.min(last - 1, Math.floor(along))
    const near = [at(i - 1), at(i), at(i + 1), at(i + 2)] as const

    // Centripetal spacing: the square root of the distance.
    const spans = [0, 1, 2].map((k) => {
      const [ax, ay] = near[k]!
      const [bx, by] = near[k + 1]!

      return Math.sqrt(Math.hypot(bx - ax, by - ay))
    })
    const middle = spans[1]! < 1e-4 ? 1 : spans[1]!
    const before = spans[0]! < 1e-4 ? middle : spans[0]!
    const after = spans[2]! < 1e-4 ? middle : spans[2]!
    const t = along - i

    function blend(k: 0 | 1) {
      const [a, b, c, d] = near.map((place) => place[k]) as [number, number, number, number]
      const start = ((b - a) / before - (c - a) / (before + middle) + (c - b) / middle) * middle
      const end = ((c - b) / middle - (d - b) / (middle + after) + (d - c) / after) * middle

      return (
        b + start * t + (-3 * b + 3 * c - 2 * start - end) * t * t + (2 * b - 2 * c + start + end) * t ** 3
      )
    }

    return [blend(0), blend(1)]
  })
}

/** Lines of a drawing on the paper, standing on 0 around the middle. */
function drawSketch(id: SketchId): Place[][] {
  return DRAWINGS[id].map((line) =>
    smooth(
      line.split(' ').map((pair): Place => {
        const [x, y] = pair.split(',').map(Number)

        return [((x! - 50) / 100) * HEIGHT, ((97 - y!) / 100) * HEIGHT]
      }),
    ),
  )
}

/** Lines of a drawing around the middle of the paper. The body takes the crayon, and the others follow it. */
function inkSketch(id: SketchId, crayon: Crayon = 'main'): Ink[] {
  const lines = drawSketch(id)
  const [, bottom, , top] = boxOf(lines.flat())
  const middle = (bottom + top) / 2
  let hue = RAINBOW.indexOf(crayon)

  return lines.map((line, i) => {
    hue += i > 1 && lines.length > 3 ? 2 : 1

    return {
      points: line.map(([x, y]): Place => [x, y - middle]),
      crayon: i > 0 ? RAINBOW[hue % RAINBOW.length]! : crayon,
      width: 1,
    }
  })
}

export { SKETCH_IDS, drawSketch, inkSketch }
export type { SketchId }
