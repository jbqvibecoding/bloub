import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { MATERIAL_IDS } from './materials.js'
import { SHAPE_IDS } from './shapes.js'
import { STATES, STATE_IDS } from './states.js'
import { ART_STYLE_IDS } from './styles.js'

const native = resolve(import.meta.dirname, '../native')

const labels = Object.fromEntries(STATE_IDS.map((state) => [state, STATES[state].label]))

/** Read `[state, label]` pairs from the source of a native package. */
function readLabels(path: string, pattern: RegExp): Record<string, string> {
  const source = readFileSync(resolve(native, path), 'utf8')

  return Object.fromEntries(
    Array.from(source.matchAll(pattern), ([, state, label]) => [state!.toLowerCase(), label!]),
  )
}

/** Read the members of an enumeration or a union of strings, without comments. */
function readMembers(path: string, start: RegExp, end: string) {
  const source = readFileSync(resolve(native, path), 'utf8')
  const from = source.search(start)
  const block = source.slice(from, source.indexOf(end, from)).replace(start, '')

  return Array.from(
    block.replaceAll(/\/\/.*|\/\*[^]*?\*\//g, '').matchAll(/\b(?!case\b)[A-Za-z]+\b/g),
    ([name]) => name.toLowerCase(),
  )
}

// The native packages repeat the list, because each has to work without the others.
describe('native packages', () => {
  it('know the same states and labels', () => {
    expect(readLabels('apple/Sources/AgentAvatar/AgentState.swift', /case \.(\w+): "([^"]+)"/g)).toEqual(
      labels,
    )
    expect(
      readLabels('android/src/main/kotlin/agent/avatar/AgentState.kt', /^ {4}([A-Z]+)\("([^"]+)"\)/gm),
    ).toEqual(labels)
    expect(readLabels('flutter/lib/src/types.dart', /^ {2}(\w+)\('([^']+)'\)[,;]/gm)).toEqual(labels)
    expect(readLabels('react-native/src/avatar.tsx', /^ {2}(\w+): '([^']+)',$/gm)).toEqual(labels)

    // C# names a state after its member unless the label differs.
    const members = readMembers('windows/AgentAvatar/AgentState.cs', /enum AgentState\s*\{/, '}')
    const others = readLabels('windows/AgentAvatar/AgentState.cs', /AgentState\.(\w+) => "([^"]+)"/g)
    const names = members.map((state) => [state, state[0]!.toUpperCase() + state.slice(1)])
    expect({ ...Object.fromEntries(names), ...others }).toEqual(labels)
  })

  it.each([
    ['gestures', 'AgentState', 'AgentGesture', ['hello', 'nod', 'shake']],
    ['shapes', 'AgentFigure', 'AgentShape', SHAPE_IDS],
    ['materials', 'AgentFigure', 'AgentMaterial', MATERIAL_IDS],
    ['art styles', 'AgentArtStyle', 'AgentArtStyle', ART_STYLE_IDS],
  ] as const)('know the same %s', (_, file, type, names) => {
    for (const [path, start, end] of [
      [`apple/Sources/AgentAvatar/${file}.swift`, `enum ${type}[^{]*\\{`, '}'],
      [`android/src/main/kotlin/agent/avatar/${file}.kt`, `enum class ${type}\\s*\\{`, '}'],
      [`windows/AgentAvatar/${file}.cs`, `enum ${type}\\s*\\{`, '}'],
      ['flutter/lib/src/types.dart', `enum ${type}\\s*\\{`, '}'],
      ['react-native/src/types.ts', `type ${type} =`, '\n\n'],
    ] as const) {
      expect(readMembers(path, new RegExp(start), end), path).toEqual(names)
    }
  })

  it('have an icon for every state', () => {
    for (const state of STATE_IDS) {
      for (const path of [
        `apple/Sources/AgentAvatar/Resources/menubar-${state}.png`,
        `apple/Sources/AgentAvatar/Resources/menubar-${state}@2x.png`,
        `windows/AgentAvatar/Assets/tray-${state}.ico`,
        `android/src/main/res/drawable/ic_stat_agent_${state}.xml`,
        `../icons/stills/${state}.png`,
      ]) {
        expect(existsSync(resolve(native, path)), path).toBe(true)
      }
    }
  })
})
