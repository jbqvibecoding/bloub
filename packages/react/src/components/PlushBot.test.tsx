// @vitest-environment happy-dom
import { expect, it, onTestFinished, vi } from 'vitest'
import { act, Profiler, useLayoutEffect } from 'react'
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

  return { host, render, root }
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

it('commits the current size and accessible name before parent layout effects', async () => {
  const { host, root } = mountPlush()
  const readings: (string | null)[][] = []

  function Parent({ size, ariaLabel }: PlushBotProps) {
    useLayoutEffect(() => {
      const svg = host.querySelector('svg')!
      readings.push([svg.getAttribute('width'), svg.getAttribute('height'), svg.getAttribute('aria-label')])
    }, [size, ariaLabel])

    return <PlushBot character="vita" size={size} ariaLabel={ariaLabel} frozenAt={0} />
  }

  await act(async () => root.render(<Parent size={20} ariaLabel="First" />))
  await act(async () => root.render(<Parent size={40} ariaLabel="Second" />))
  await act(async () => root.render(<Parent />))
  expect(readings).toEqual([
    ['20', '20', 'First'],
    ['40', '40', 'Second'],
    ['320', '320', 'Animated plush Bloub avatar'],
  ])
})

it('avoids a nested commit when a parent renders the same plush props', async () => {
  const { root } = mountPlush()
  const commit = vi.fn()

  async function render() {
    await act(async () => {
      root.render(
        <Profiler id="avatar" onRender={commit}>
          <PlushBot character="nexo" frozenAt={0} />
        </Profiler>,
      )
    })
  }

  await render()
  commit.mockClear()
  await render()
  expect(commit).toHaveBeenCalledOnce()
})
