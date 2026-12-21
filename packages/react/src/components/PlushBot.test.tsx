// @vitest-environment happy-dom
import { expect, it, onTestFinished, vi } from 'vitest'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { ASSET_URLS } from '#textures'
import { stubImages } from '../../../../tests/helpers/images.js'
import { PlushBot } from './PlushBot.js'
import type { PlushBotProps } from './PlushBot.js'

function mountPlush() {
  const host = document.createElement('div')
  const root = createRoot(host)
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  stubImages()

  onTestFinished(async () => {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  })

  async function render(props: PlushBotProps) {
    await act(async () => root.render(<PlushBot frozenAt={0} {...props} />))
  }

  return { host, render }
}

it('renders bundled textures in React without a public asset base', async () => {
  const { host, render } = mountPlush()
  await render({ character: 'nexo' })
  expect(host.querySelector('image')?.getAttribute('href')).toBe(ASSET_URLS['nexo-body.webp'])
  expect(host.querySelector('svg svg image')).toBeTruthy()
  expect(host.querySelector('[visibility="hidden"]')).toBeNull()
})

it('captures image errors in React and restores the layer on a character change', async () => {
  const { host, render } = mountPlush()
  await render({ character: 'vita', assetBase: '/avatars/' })
  const svg = host.querySelector('svg')

  await act(async () => {
    host.querySelector('svg svg image')!.dispatchEvent(new Event('error'))
  })
  expect(host.querySelector('mask path')).toBeTruthy()

  await render({ character: 'nexo', assetBase: '/avatars/' })
  expect(host.querySelector('svg')).toBe(svg)
  expect(host.querySelector('image')?.getAttribute('href')).toBe('/avatars/nexo-body.webp')
})
