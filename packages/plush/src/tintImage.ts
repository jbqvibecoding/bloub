import { loadImage } from './image.js'
import { tintPixels } from './tint.js'
import type { TintPart } from './tint.js'

// Color pickers can generate many unique data URLs during a single drag.
const MAX_TINTS = 32
const cache = new Map<string, Promise<string>>()

function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()

    reader.onload = () =>
      typeof reader.result === 'string'
        ? resolve(reader.result)
        : reject(new Error('plush: unable to read tinted image'))

    reader.onerror = () => reject(reader.error ?? new Error('plush: unable to read tinted image'))
    reader.readAsDataURL(blob)
  })
}

async function renderTint(url: string, hex: string, part: TintPart) {
  const image = await loadImage(url)
  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight

  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(image, 0, 0)
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
  tintPixels(pixels.data, hex, part)
  ctx.putImageData(pixels, 0, 0)

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.92))
  return blob ? toDataUrl(blob) : canvas.toDataURL()
}

function tinted(url: string, hex: string, part: TintPart): Promise<string> {
  const key = `${part} ${hex.toLowerCase()} ${url}`
  const cached = cache.get(key)

  if (cached) {
    return cached
  }

  if (cache.size >= MAX_TINTS) {
    cache.delete(cache.keys().next().value!)
  }

  const pending = renderTint(url, hex, part)
  cache.set(key, pending)
  pending.catch(() => {
    // An evicted request can fail after a replacement has started.
    if (cache.get(key) === pending) {
      cache.delete(key)
    }
  })

  return pending
}

export { tinted }
