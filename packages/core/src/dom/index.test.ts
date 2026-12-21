// @vitest-environment happy-dom
import { expect, it } from 'vitest'
import { createFlatDom } from './index.js'

it('replaces the full set of props for both new and existing SVG roots', () => {
  const target = document.createElement('div')
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  target.appendChild(svg)

  for (const root of [{ target }, { svg }]) {
    const avatar = createFlatDom({ size: 48, className: 'small', frozenAt: 0 }).mount(root)
    avatar.update({ frozenAt: 0 })
    expect(avatar.svg.getAttribute('width')).toBe('320')
    expect(avatar.svg.hasAttribute('class')).toBe(false)
    avatar.destroy()
  }

  expect([...target.children]).toEqual([svg])
})
