import { crc32, deflateSync } from 'node:zlib'

/** Pixels with nearly the same color. `sum` holds the totals of red, green, blue and alpha. */
interface Bin {
  count: number
  sum: [number, number, number, number]
  index: number
}

/** Contents of an image file between its header and its end. */
interface Contents {
  /** How a pixel is stored: 2 for colors, 3 for places in a palette, 6 for colors with alpha. */
  type: 2 | 3 | 6
  chunks: readonly Buffer[]
}

const CHANNELS = [0, 1, 2, 3] as const

const COLORS = 256

function collect(pixels: Uint8Array) {
  const bins = new Map<number, Bin>()
  const map: Bin[] = []

  for (let i = 0; i < pixels.length; i += 4) {
    const alpha = pixels[i + 3]!

    // Transparent pixels can hold any color. Treat them as one.
    const color = alpha === 0 ? [0, 0, 0, 0] : [pixels[i]!, pixels[i + 1]!, pixels[i + 2]!, alpha]
    const key = color.reduce((bits, value) => (bits << 5) | (value >> 3), 0)
    let bin = bins.get(key)

    if (!bin) {
      bin = {
        count: 0,
        sum: [0, 0, 0, 0],
        index: 0,
      }
      bins.set(key, bin)
    }

    bin.count++
    map.push(bin)

    for (const channel of CHANNELS) {
      bin.sum[channel] += color[channel]!
    }
  }

  return { bins: Array.from(bins.values()), map }
}

/** Find the channel in which a group of colors differs most. */
function measure(bins: Bin[]) {
  const count = bins.reduce((total, bin) => total + bin.count, 0)
  const mean = CHANNELS.map((channel) => bins.reduce((total, { sum }) => total + sum[channel], 0) / count)
  const spread = CHANNELS.map((channel) =>
    bins.reduce(
      (total, bin) => total + bin.count * (bin.sum[channel] / bin.count - mean[channel]!) ** 2,
      0,
    ),
  )
  const error = Math.max(...spread)

  return {
    bins,
    mean,
    error,
    channel: spread.indexOf(error) as 0 | 1 | 2 | 3,
  }
}

/** Split the most uneven group until every color of the palette is in use. */
function createPalette(bins: Bin[]) {
  const groups = [measure(bins)]

  while (groups.length < COLORS) {
    groups.sort((a, b) => b.error - a.error)
    const { bins: all, channel, mean, error } = groups[0]!

    if (error < 1) {
      break
    }

    const low = all.filter(({ sum, count }) => sum[channel] / count <= mean[channel]!)
    const high = all.filter(({ sum, count }) => sum[channel] / count > mean[channel]!)
    groups.splice(0, 1, measure(low), measure(high))
  }

  // Decoders stop reading the alpha list after its last transparent entry.
  groups.sort((a, b) => a.mean[3]! - b.mean[3]!)

  for (const [index, group] of groups.entries()) {
    for (const bin of group.bins) {
      bin.index = index
    }
  }

  return groups.map(({ mean }) => mean.map(Math.round))
}

function chunk(type: string, data: Uint8Array) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data])
  const size = Buffer.alloc(4)
  const check = Buffer.alloc(4)
  size.writeUInt32BE(data.length)
  check.writeUInt32BE(crc32(body))

  return Buffer.concat([size, body, check])
}

/** Store each pixel as its place in a palette of 256 colors. */
function packPalette(pixels: Uint8Array, size: number): Contents {
  const { bins, map } = collect(pixels)
  const palette = createPalette(bins)
  const rows = Buffer.alloc((size + 1) * size)

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      rows[y * (size + 1) + x + 1] = map[y * size + x]!.index
    }
  }

  const alpha = palette.map((color) => color[3]!).filter((value) => value < 255)

  return {
    type: 3,
    chunks: [
      chunk('PLTE', Buffer.from(palette.flatMap((color) => color.slice(0, 3)))),
      ...(alpha.length > 0 ? [chunk('tRNS', Buffer.from(alpha))] : []),
      chunk('IDAT', deflateSync(rows, { level: 9 })),
    ],
  }
}

/** Guess a byte from its neighbors with the Paeth filter. Smooth shading is easy to guess. */
function predict(left: number, above: number, corner: number) {
  const toLeft = Math.abs(above - corner)
  const toAbove = Math.abs(left - corner)
  const toCorner = Math.abs(left + above - corner * 2)

  if (toLeft <= toAbove && toLeft <= toCorner) {
    return left
  }

  return toAbove <= toCorner ? above : corner
}

/** Store all colors. Apple rejects app icons with an alpha channel, so opaque images get none. */
function packColors(pixels: Uint8Array, size: number): Contents {
  const isOpaque = pixels.every((value, i) => i % 4 < 3 || value === 255)
  const channels = isOpaque ? 3 : 4
  const stride = size * channels + 1
  const rows = Buffer.alloc(stride * size)

  for (let y = 0; y < size; y++) {
    // Every row starts with the number of its filter.
    rows[y * stride] = 4

    for (let x = 0; x < size; x++) {
      for (let channel = 0; channel < channels; channel++) {
        const at = (y * size + x) * 4 + channel
        const left = x > 0 ? pixels[at - 4]! : 0
        const above = y > 0 ? pixels[at - size * 4]! : 0
        const corner = x > 0 && y > 0 ? pixels[at - size * 4 - 4]! : 0
        rows[y * stride + 1 + x * channels + channel] = pixels[at]! - predict(left, above, corner)
      }
    }
  }

  return {
    type: isOpaque ? 2 : 6,
    // Higher levels take ten times longer for a few percent.
    chunks: [chunk('IDAT', deflateSync(rows, { level: 7 }))],
  }
}

/** Encode square RGBA pixels, either with all colors or with 256 of them for a much smaller file. */
function encodePng(pixels: Uint8Array, size: number, reduced: boolean) {
  const { type, chunks } = reduced ? packPalette(pixels, size) : packColors(pixels, size)
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header.set([8, type], 8)

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    ...chunks,
    chunk('IEND', Buffer.alloc(0)),
  ])
}

export { encodePng }
