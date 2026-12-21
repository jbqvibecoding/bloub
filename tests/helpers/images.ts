import { vi } from 'vitest'

function stubImages(
  loadTexture: (url: string, crossOrigin: string | null) => Promise<void> = async () => {},
) {
  const images: string[] = []

  vi.stubGlobal(
    'Image',
    class {
      onload!: () => void
      onerror!: () => void
      crossOrigin: string | null = null

      set src(url: string) {
        images.push(url)
        void loadTexture(url, this.crossOrigin).then(this.onload, this.onerror)
      }
    },
  )

  return images
}

export { stubImages }
