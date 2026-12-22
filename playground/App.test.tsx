// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, onTestFinished, vi } from 'vitest'
import { stubImages } from '../tests/helpers/images.js'
import * as tint from '../packages/plush/src/tintImage.js'
import { App } from './App.js'

async function playground(load?: Parameters<typeof stubImages>[0]) {
  const host = document.createElement('div')
  const root = createRoot(host)
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduced-motion'),
  }))
  stubImages(load)
  vi.spyOn(tint, 'tinted').mockResolvedValue('/custom.webp')
  onTestFinished(async () => {
    await act(async () => root.unmount())
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })
  await act(async () => root.render(<App />))
  return host
}

it('keeps the last working character selected on failure and permits a retry', async () => {
  let fail = true
  const host = await playground(async (url) => {
    if (fail && url.includes('vita-eye1-x')) {
      throw new Error('missing eye')
    }
  })
  const select = host.querySelector<HTMLSelectElement>('.character select')!

  async function choose(id: string) {
    await act(async () => {
      select.value = id
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
  }

  await choose('nexo')
  await choose('vita')
  expect(select.value).toBe('nexo')
  expect(host.querySelector('.plush image')?.getAttribute('href')).toContain('nexo-body')
  expect(host.querySelector('.plush .caption')?.textContent).toContain('Vita unavailable')
  fail = false
  await choose('vita')
  expect(select.value).toBe('vita')
  expect(host.querySelector('.plush image')?.getAttribute('href')).toContain('vita-body')
  expect(host.querySelector('.plush .caption')?.textContent).toBe('Idle')
})

it('combines Ink and Cream into Auto and follows the page theme only when selected', async () => {
  const host = await playground()
  const colors = host.querySelectorAll('.colors button')
  const hex = () => host.querySelector<HTMLInputElement>('.hex input')!.value

  async function click(selector: string) {
    await act(async () => host.querySelector<HTMLButtonElement>(selector)!.click())
  }

  expect(colors).toHaveLength(11)
  expect(colors[0]?.getAttribute('aria-label')).toBe('Auto')
  expect(colors[0]?.textContent).toBe('')
  expect(colors[0]?.hasAttribute('title')).toBe(false)
  expect(host.querySelector('.colors [aria-label="Ink"], .colors [aria-label="Cream"]')).toBeNull()
  expect(hex()).toBe('#8b5cf6')
  await click('.theme')
  expect(hex()).toBe('#8b5cf6')

  await click('.colors button:first-child')
  expect(hex()).toBe('#f1efe9')
  expect(host.querySelector('.flat rect')?.getAttribute('fill')).toBe(hex())
  expect(host.querySelectorAll('.pair[data-theme="dark"], .gallery[data-theme="dark"]')).toHaveLength(2)
  await click('.theme')
  expect(hex()).toBe('#0a0a0c')
  expect(host.querySelector('.flat rect')?.getAttribute('fill')).toBe(hex())
  expect(colors[0]?.getAttribute('aria-pressed')).toBe('true')
  expect(host.querySelectorAll('.pair[data-theme="light"], .gallery[data-theme="light"]')).toHaveLength(2)

  await click('.colors [aria-label="Blue"]')
  await click('.theme')
  expect(hex()).toBe('#3b93f0')
  expect(colors[0]?.getAttribute('aria-pressed')).toBe('false')
  await click('.reset')
  expect(hex()).toBe('#8b5cf6')
})

it('keeps manually chosen light and dark colors fixed and adjusts the preview contrast', async () => {
  const host = await playground()
  const input = host.querySelector<HTMLInputElement>('.hex input')!

  async function custom(hex: string) {
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
      set.call(input, hex)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }

  await custom('#f1efe9')
  expect(host.querySelector('.app')?.getAttribute('data-theme')).toBe('light')
  expect(host.querySelectorAll('.pair[data-theme="dark"], .gallery[data-theme="dark"]')).toHaveLength(2)
  await act(async () => host.querySelector<HTMLButtonElement>('.theme')!.click())
  await custom('#0a0a0c')
  expect(host.querySelector('.app')?.getAttribute('data-theme')).toBe('dark')
  expect(host.querySelectorAll('.pair[data-theme="light"], .gallery[data-theme="light"]')).toHaveLength(2)
  expect(host.querySelector('.colors button:first-child')?.getAttribute('aria-pressed')).toBe('false')
  await act(async () => host.querySelector<HTMLButtonElement>('.theme')!.click())
  expect(input.value).toBe('#0a0a0c')
})

it('restores the matching controls after a custom tint fails and retries the same selection', async () => {
  const host = await playground()
  const select = host.querySelector<HTMLSelectElement>('.character select')!
  await act(async () => {
    select.value = 'nexo'
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })
  vi.mocked(tint.tinted).mockRejectedValueOnce(new Error('missing shape'))
  const octopus = host.querySelector<HTMLButtonElement>('.shapes [aria-label="Octopus"]')!
  await act(async () => octopus.click())
  expect(select.value).toBe('nexo')
  expect(octopus.getAttribute('aria-pressed')).toBe('false')
  expect(host.querySelector('.plush image')?.getAttribute('href')).toContain('nexo-body')
  const retry = host.querySelector<HTMLButtonElement>('.plush .retry')!
  expect(retry.textContent).toContain('Octopus unavailable')
  await act(async () => retry.click())
  expect(select.value).toBe('')
  expect(octopus.getAttribute('aria-pressed')).toBe('true')
  expect(host.querySelector('.plush image')?.getAttribute('href')).toBe('/custom.webp')
  expect(host.querySelector('.plush .caption')?.textContent).toBe('Idle')
})
