import { crc32, deflateSync } from 'node:zlib'

/** Pixels with nearly the same color. `sum` holds the totals of red, green, blue and alpha. */
interface Bin {
  count: number
  sum: [number, number, number, number]
  index: number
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

/** Encode square RGBA pixels with 256 colors. Fur hides the difference and becomes much smaller. */
function encodePng(pixels: Uint8Array, size: number) {
  const { bins, map } = collect(pixels)
  const palette = createPalette(bins)
  const rows = Buffer.alloc((size + 1) * size)

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      rows[y * (size + 1) + x + 1] = map[y * size + x]!.index
    }
  }

  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header.set([8, 3], 8)
  const alpha = palette.map((color) => color[3]!).filter((value) => value < 255)

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('PLTE', Buffer.from(palette.flatMap((color) => color.slice(0, 3)))),
    ...(alpha.length > 0 ? [chunk('tRNS', Buffer.from(alpha))] : []),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

export { encodePng }
