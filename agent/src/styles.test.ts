import { describe, expect, it } from 'vitest'
import { listPrograms } from './gl/styles/index.js'
import { LOOKS } from './looks.js'
import { ART_STYLES, ART_STYLE_IDS, isAgentArtStyle } from './styles.js'

const recipes = Object.entries(LOOKS)

/** The bodies of all loops in a shader. */
function listLoops(source: string): string[] {
  return [...source.matchAll(/\bfor \(/g)].map(({ index }) => {
    const start = source.indexOf('{', index)
    let depth = 0
    let end = start

    do {
      depth += source[end] === '{' ? 1 : source[end] === '}' ? -1 : 0
      end++
    } while (depth > 0)

    return source.slice(start, end)
  })
}

describe('ART_STYLES', () => {
  it('lists the original look, 40 styles of games and 10 general ones in this order', () => {
    const groups = ART_STYLE_IDS.map((id) => ART_STYLES[id].group)

    expect(ART_STYLE_IDS[0]).toBe('original')
    expect(groups).toEqual(['original', ...Array(40).fill('game'), ...Array(10).fill('general')])
    expect(Object.keys(LOOKS)).toEqual(ART_STYLE_IDS.slice(1))
  })

  it('names every style once and finds it by further words', () => {
    const labels = ART_STYLE_IDS.map((id) => ART_STYLES[id].label)
    expect(new Set(labels).size).toBe(ART_STYLE_IDS.length)

    for (const id of ART_STYLE_IDS) {
      const { label, keywords } = ART_STYLES[id]
      expect(keywords.length, id).toBeGreaterThan(1)
      expect(new Set([label, ...keywords].map((word) => word.toLowerCase())).size).toBe(keywords.length + 1)
    }
  })

  it('tells known names from others', () => {
    expect(ART_STYLE_IDS.every(isAgentArtStyle)).toBe(true)

    for (const value of [undefined, null, '', 'Comic', 'toString', 7, ['comic']]) {
      expect(isAgentArtStyle(value)).toBe(false)
    }
  })
})

describe('LOOKS', () => {
  it.each(recipes)('writes the colors of %s as hex values', (_, { coat, inks = {}, shades = [] }) => {
    for (const color of [...Object.values(coat), ...Object.values(inks), ...shades]) {
      expect(color).toMatch(/^#[\da-f]{6}$/)
    }
  })

  it.each(recipes)('uses every setting of %s in a shader', (_, look) => {
    const sources = Object.values(listPrograms(look)).flat()

    for (const [name, value] of Object.entries(look.settings ?? {})) {
      const used = sources.some((source) => {
        const words = source.match(new RegExp(`\\b${name}\\b`, 'g')) ?? []

        // The first mention is the definition itself.
        return source.includes(`#define ${name} `) && words.length > 1
      })

      expect(used || name in { STICKER: 0, EDGE: 0, ROD_STEPS: 0 }, name).toBe(true)
      expect(Number.isFinite(value), name).toBe(true)
    }
  })

  it('writes shaders for WebGL 2 without gaps', () => {
    for (const [id, look] of recipes) {
      for (const source of Object.values(listPrograms(look)).flat()) {
        expect(source.startsWith('#version 300 es\n'), id).toBe(true)
        expect(/undefined|NaN|\[object/.exec(source.replaceAll(/\/\/.*/g, '')), id).toBeNull()
      }
    }
  })

  it('takes no derivatives in loops, where Direct3D may give wrong ones', () => {
    for (const [id, look] of recipes) {
      const loops = Object.values(listPrograms(look)).flat().flatMap(listLoops)
      expect(loops.length, id).toBeGreaterThan(0)

      for (const loop of loops) {
        expect(/\b(?:cut|fwidth|dFdx|dFdy)\(/.exec(loop), id).toBeNull()
      }
    }
  })
})
