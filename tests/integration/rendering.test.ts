import { basename, join } from 'node:path'
import { Window } from 'happy-dom'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createComponent } from 'solid-js'
import { renderToString as renderSolid } from '@solidjs/web'
import { render as renderSvelte } from 'svelte/server'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { expect, it, onTestFinished, vi } from 'vitest'
import { BloubBot } from '@meowsora/bloub'
import { PlushBot } from '@meowsora/bloub/plush'
import { BloubBot as ReactFlat, POSES, STATES } from '@meowsora/bloub-react'
import { PLUSH_STATES, PlushBot as ReactPlush } from '@meowsora/bloub-react/plush'
import { BloubBot as VueFlat } from '@meowsora/bloub-vue'
import { PlushBot as VuePlush } from '@meowsora/bloub-vue/plush'
import { BloubBot as SolidFlat } from '@meowsora/bloub-solid'
import { PlushBot as SolidPlush } from '@meowsora/bloub-solid/plush'
import { BloubBot as SvelteFlat } from '@meowsora/bloub-svelte'
import { PlushBot as SveltePlush } from '@meowsora/bloub-svelte/plush'

const { document } = new Window()

// Ignore framework-specific ID prefixes and insignificant CSS serialization differences.
function geometry(markup: string) {
  const host = document.createElement('div')
  host.innerHTML = markup
  expect(host.querySelectorAll(':scope > svg')).toHaveLength(1)
  const nodes = Array.from(host.querySelectorAll('svg, svg *'))
  expect(nodes.length).toBeGreaterThan(1)

  const ids = nodes.filter((node) => node.id).map((node) => node.id)
  const indices = new Map(ids.map((id, index) => [id, String(index)]))
  expect(indices.size, 'Duplicate SVG ids').toBe(ids.length)

  return nodes.map((node) => {
    const attributes: Record<string, string> = {}

    for (const attribute of node.attributes) {
      const { name } = attribute
      const value = attribute.value ?? ''
      if (name === '_hk') {
        continue
      }

      if (name === 'id') {
        attributes[name] = indices.get(value)!
      } else if (name === 'style') {
        attributes[name] = value.replaceAll(/\s|;$/g, '')
      } else if (value.startsWith('url(#') || (name === 'href' && value.startsWith('#'))) {
        const id = value.startsWith('#') ? value.slice(1) : value.slice(5, -1)
        const index = indices.get(id)
        expect(index, `Unresolved SVG reference: ${value}`).toBeDefined()
        attributes[name] = index!
      } else {
        attributes[name] = value
      }
    }

    // Child counts preserve nesting in document order.
    return [node.tagName, node.children.length, attributes]
  })
}

it.each(STATES)('renders matching flat SVG geometry for $id', async ({ id }) => {
  const props = { state: id, frozenAt: POSES[id], shape: 'ghost', color: 'purple' } as const
  const reference = geometry(BloubBot.renderToString(props))
  expect(geometry(renderToStaticMarkup(createElement(ReactFlat, props)))).toEqual(reference)
  expect(geometry(await renderToString(h(VueFlat, props)))).toEqual(reference)
  expect(geometry(renderSolid(() => createComponent(SolidFlat, props)))).toEqual(reference)
  expect(geometry(renderSvelte(SvelteFlat, { props }).body)).toEqual(reference)
})

it.each(PLUSH_STATES)('renders matching plush SVG geometry for %s', async (state) => {
  const props = { state, frozenAt: 1.44, character: 'nexo', assetBase: '/avatars/' } as const
  const reference = geometry(PlushBot.renderToString(props))
  expect(geometry(renderToStaticMarkup(createElement(ReactPlush, props)))).toEqual(reference)
  expect(geometry(await renderToString(h(VuePlush, props)))).toEqual(reference)
  expect(geometry(renderSolid(() => createComponent(SolidPlush, props)))).toEqual(reference)
  expect(geometry(renderSvelte(SveltePlush, { props }).body)).toEqual(reference)
})

it('renders Svelte on the server even when a DOM shim is present', () => {
  vi.stubGlobal('document', document)
  vi.stubGlobal('window', document.defaultView)
  onTestFinished(() => {
    vi.unstubAllGlobals()
  })

  const flat = renderSvelte(SvelteFlat, { props: { size: 48 } })
  const plush = renderSvelte(SveltePlush, { props: { character: 'nexo', assetBase: '/img/' } })
  expect(flat.body).toContain('<mask')
  expect(plush.body).toContain('/img/nexo-body.webp')
})

it('gates the hosted SVG on the body and only the visible eye orientations', () => {
  const host = document.createElement('div')
  const props = { character: 'vita', frozenAt: 1, assetBase: '/img/' } as const
  host.innerHTML = PlushBot.renderToString(props)

  function masks() {
    const images = Array.from(host.querySelectorAll('mask image'))
    const ready = images.at(-1)!
    const placeholder = host.querySelector('mask use')!
    expect(ready.id).toBeTruthy()
    expect(placeholder.getAttribute('href')).toBe('#' + ready.id)
    return images.map((image) => image.getAttribute('href'))
  }

  expect(masks()).toEqual(['/img/vita-body.webp', '/img/vita-eye0-y.webp', '/img/vita-eye1-x.webp'])
  host.innerHTML = PlushBot.renderToString({ ...props, state: 'asleep' })
  expect(masks()).toEqual(['/img/vita-body.webp'])
})

it.runIf(process.env.BLOUB_BROWSER)('hides the Vita placeholder when the last eye arrives', async () => {
  const { chromium } = await import('playwright-core')
  const browser = await chromium.launch({ channel: 'chrome' })
  onTestFinished(() => browser.close())
  const page = await browser.newPage()
  const assetBase = 'https://textures.test/'
  const markup = PlushBot.renderToString({ character: 'vita', assetBase, size: 256, frozenAt: 1 })
  let release!: () => void
  const delayed = new Promise<void>((resolve) => {
    release = resolve
  })

  await page.route(assetBase + '*', async (route) => {
    const file = basename(route.request().url())
    if (file.startsWith('vita-eye1-')) {
      await delayed
    }

    await route.fulfill({ path: join(import.meta.dirname, '../../packages/plush/src/assets', file) })
  })
  await page.setContent(markup, { waitUntil: 'domcontentloaded' })

  // The fill must affect the loading pose and leave the loaded fur unchanged.
  const svg = page.locator('body > svg')

  async function capture(fill: string) {
    await svg
      .locator('path[fill]')
      .first()
      .evaluate((path, value) => path.setAttribute('fill', value), fill)
    return svg.screenshot()
  }

  const loadingBlack = await capture('black')
  const loadingWhite = await capture('white')
  release()
  expect(loadingBlack.equals(loadingWhite)).toBe(false)

  await page.waitForLoadState()
  const ready = await capture('black')
  expect(ready.equals(loadingBlack)).toBe(false)
  expect(ready.equals(await capture('white'))).toBe(true)
})
