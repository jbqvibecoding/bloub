import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { STATES, STATE_IDS } from './states.js'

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
    expect(readLabels('flutter/lib/agent_avatar.dart', /^ {2}(\w+)\('([^']+)'\)[,;]/gm)).toEqual(labels)
    expect(readLabels('react-native/src/index.tsx', /^ {2}(\w+): '([^']+)',$/gm)).toEqual(labels)

    // C# names a state after its member unless the label differs.
    const members = readMembers('windows/AgentAvatar/AgentState.cs', /enum AgentState\s*\{/, '}')
    const others = readLabels('windows/AgentAvatar/AgentState.cs', /AgentState\.(\w+) => "([^"]+)"/g)
    const names = members.map((state) => [state, state[0]!.toUpperCase() + state.slice(1)])
    expect({ ...Object.fromEntries(names), ...others }).toEqual(labels)
  })

  it('know the same gestures', () => {
    const gestures = ['hello', 'nod', 'shake']

    for (const [path, start, end] of [
      ['apple/Sources/AgentAvatar/AgentState.swift', /enum AgentGesture[^{]*\{/, '}'],
      ['android/src/main/kotlin/agent/avatar/AgentState.kt', /enum class AgentGesture\s*\{/, '}'],
      ['windows/AgentAvatar/AgentState.cs', /enum AgentGesture\s*\{/, '}'],
      ['flutter/lib/agent_avatar.dart', /enum AgentGesture\s*\{/, '}'],
      ['react-native/src/index.tsx', /type AgentGesture =/, '\n\n'],
    ] as const) {
      expect(readMembers(path, start, end), path).toEqual(gestures)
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
