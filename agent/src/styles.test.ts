import { describe, expect, it } from 'vitest'
import { listPrograms } from './gl/styles/index.js'
import { LOOKS } from './looks.js'
import { parseHex, toLch } from './ramp.js'
import { ART_STYLES, ART_STYLE_IDS, isAgentArtStyle } from './styles.js'
import type { Look } from './looks.js'
import type { AgentArtStyle } from './styles.js'

const recipes = Object.entries(LOOKS)

/** The four colors that each style of the last section is made of. */
const PALETTES: Partial<Record<AgentArtStyle, readonly string[]>> = {
  vortex: ['#1e6b50', '#d9383a', '#2e7cf6', '#f6f1e5'],
  marble: ['#165e63', '#d4a853', '#d97828', '#0b2225'],
  summit: ['#fb4955', '#4fb1fc', '#f69ffc', '#eaa2e1'],
  chiaroscuro: ['#e2c089', '#c4534b', '#385d6b', '#341e1b'],
  dungeon: ['#ffe473', '#c02a29', '#99c6bb', '#0e2944'],
  clockwork: ['#824d28', '#b9a673', '#b64734', '#efdfd0'],
  lamplight: ['#24c3fb', '#459450', '#e9b665', '#4b4069'],
  boiler: ['#dfeaf2', '#2b5270', '#e25822', '#1b232b'],
  puppet: ['#af4329', '#938721', '#526dae', '#dc9718'],
  panels: ['#0885e6', '#f49341', '#edece6', '#354046'],
  chiseled: ['#d92b2b', '#20a4b5', '#e09132', '#241b1d'],
  alarm: ['#e20005', '#c23100', '#f3d486', '#576773'],
  crystal: ['#e61e2a', '#ffffff', '#c6ced8', '#181b20'],
  rubble: ['#e9994b', '#8f6044', '#af7729', '#cfcdca'],
  filigree: ['#12e6a9', '#f9de5b', '#d3610a', '#4d0f0e'],
  scrapyard: ['#f2b705', '#d92b3a', '#199ec7', '#161412'],
  altar: ['#e0242a', '#f2ead9', '#6e355e', '#1c1419'],
  crypt: ['#b82924', '#d4c2a3', '#6e4735', '#141112'],
  harbor: ['#b04230', '#4d697a', '#d49e3b', '#333330'],
  backbeat: ['#ff5a1f', '#00d8ff', '#ffd426', '#191333'],
  videotape: ['#ff2a85', '#00e8ff', '#7b3fe4', '#130d21'],
  fogbound: ['#e2e2e2', '#939393', '#4a4a4a', '#0a0a0a'],
  attic: ['#eab938', '#5d8c9c', '#2a404a', '#0f171b'],
  torchlight: ['#5d9b3a', '#8b5a2b', '#5b3a9e', '#e07a2e'],
  starship: ['#18a6a8', '#d93848', '#e58b2e', '#1d2840'],
  logbook: ['#efefe2', '#c4c4b4', '#64665c', '#1c1e1b'],
  bokeh: ['#e8ae4c', '#7a4c2e', '#4a778e', '#261e19'],
  ricepaper: ['#2e9be6', '#e8dfc8', '#6d5b43', '#1a1712'],
  marginalia: ['#b53226', '#2f5382', '#c7963b', '#e8d7b4'],
  heist: ['#d71648', '#e9a1ac', '#0b0405', '#fefcf7'],
  meadow: ['#8db06f', '#3c563d', '#3f7fb5', '#e4edd6'],
  matinee: ['#c8243a', '#3d5ba8', '#f2e6c8', '#1c1a1a'],
  lookout: ['#f5a83d', '#df5831', '#6e2b42', '#2b1822'],
  astrolabe: ['#d98c96', '#6aa8b8', '#f2ece1', '#424a56'],
  brazier: ['#d9342b', '#e8a94b', '#31b889', '#181016'],
  belfry: ['#1b2a44', '#4a6a8f', '#cfe3f0', '#0d1018'],
  mirage: ['#d7a36c', '#be6938', '#9e2b25', '#f9efdf'],
  penrose: ['#df6b74', '#4ba8b0', '#7e7bc7', '#e2e8ee'],
  glade: ['#38a2af', '#276e61', '#b8eae2', '#0b262a'],
  homestead: ['#e8ad32', '#4d8e34', '#8d3a19', '#b36f28'],
}

/** Every shader of a style, for shapes and for drawings. */
function listSources(look: Look): string[] {
  return [false, true].flatMap((isDrawing) => Object.values(listPrograms(look, isDrawing)).flat())
}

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

/** A pattern for calls that take derivatives in a shader, directly or in functions of their own. */
function findDerivatives(source: string): RegExp {
  const functions = [...source.matchAll(/^\w+ (\w+)\([^)]*\) \{\n([^]*?)^\}/gm)]
  const names = new Set(['fwidth', 'dFdx', 'dFdy'])
  let calls = /./
  let known = 0

  while (known < names.size) {
    known = names.size
    calls = new RegExp(`\\b(?:${[...names].join('|')})\\(`)

    for (const [, name, body] of functions) {
      if (calls.test(body!)) {
        names.add(name!)
      }
    }
  }

  return calls
}

describe('ART_STYLES', () => {
  it('lists the original look, 40 styles of games, 11 general ones and 40 further ones', () => {
    const groups = ART_STYLE_IDS.map((id) => ART_STYLES[id].group)

    expect(groups).toEqual([
      'original',
      ...Array(40).fill('game'),
      ...Array(11).fill('general'),
      ...Array(40).fill('more'),
    ])
    expect(ART_STYLE_IDS[0]).toBe('original')
    expect(Object.keys(LOOKS)).toEqual(ART_STYLE_IDS.slice(1))
    expect(Object.keys(PALETTES)).toEqual(ART_STYLE_IDS.slice(52))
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
  it.each(recipes)('writes the colors of %s as hex values', (_, { coat, inks, signals, shades = [] }) => {
    for (const color of [coat, inks ?? {}, signals ?? {}].flatMap(Object.values).concat(shades)) {
      expect(color).toMatch(/^#[\da-f]{6}$/)
    }
  })

  it.each(Object.entries(PALETTES))('keeps %s in the hues of its palette', (id, palette) => {
    const { coat, inks, signals } = LOOKS[id as keyof typeof LOOKS]
    const colors = [coat, inks!, signals!].flatMap(Object.values)
    const hues = palette.map((color) => toLch(parseHex(color))).filter(([, chroma]) => chroma > 0.01)

    // Its main colors are used as they are.
    expect(palette.filter((color) => colors.includes(color)).length).toBeGreaterThan(2)

    for (const color of colors) {
      const [lightness, chroma, hue] = toLch(parseHex(color))
      const away = hues.map(([, , other]) => Math.abs(((hue - other + 540) % 360) - 180))

      // Hues are hard to tell in the darkest and the grayest colors.
      if (lightness > 0.24 && chroma > 0.035) {
        expect(Math.min(...away), color).toBeLessThan(22)
      }
    }
  })

  it.each(recipes)('uses every setting of %s in a shader', (_, look) => {
    const sources = listSources(look)

    for (const [name, value] of Object.entries(look.settings ?? {})) {
      const used = sources.some((source) => {
        const words = source.match(new RegExp(`\\b${name}\\b`, 'g')) ?? []

        // The first mention is the definition itself.
        return source.includes(`#define ${name} `) && words.length > 1
      })

      expect(used || name in { STICKER: 0, EDGE: 0, ROD_STEPS: 0, ROD_CASE: 0 }, name).toBe(true)
      expect(Number.isFinite(value), name).toBe(true)
    }
  })

  it('writes shaders for WebGL 2 without gaps', () => {
    for (const [id, look] of recipes) {
      for (const source of listSources(look)) {
        expect(source.startsWith('#version 300 es\n'), id).toBe(true)
        expect(/undefined|NaN|\[object/.exec(source.replaceAll(/\/\/.*/g, '')), id).toBeNull()
      }
    }
  })

  it('takes no derivatives in loops, where Direct3D may give wrong ones', () => {
    for (const [id, look] of recipes) {
      const sources = listSources(look)
      expect(sources.flatMap(listLoops).length, id).toBeGreaterThan(0)

      for (const source of sources) {
        const derivatives = findDerivatives(source)

        for (const loop of listLoops(source)) {
          expect(derivatives.exec(loop), id).toBeNull()
        }
      }
    }
  })

  it('keeps arrays of their own out of shaders', () => {
    const array = /^(?!uniform ).*\b(?:float|int|bool|[iu]?vec\d|mat\d) \w+\[.*/m

    for (const [id, look] of recipes) {
      for (const source of listSources(look)) {
        // Chrome 85 draws holes when a shader indexes one of its constants. Reading any other array
        // can crash the software rendering of Chrome 85 to 92.
        expect(array.exec(source)?.[0], id).toBeUndefined()
      }
    }
  })
})
