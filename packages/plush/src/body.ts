import { HALF_VIEWBOX } from '@meowsora/bloub-core'
import type { SvgFactory } from '@meowsora/bloub-core/runtime'
import type { BodySpec } from './appearance.js'
import type { PlushTransition, TransitionFrame } from './transition.js'
import { VIEWBOX_SIZE } from './warp.js'
import type { WarpTextures } from './warp.js'

type PlushBodyView = Pick<BodySpec, 'url' | 'crossOrigin' | 'radii'>

interface BodyChange {
  before: PlushBodyView
  after: PlushBodyView
  startTime: number
  textures?: WarpTextures
}

interface PlushBodyProps {
  change: BodyChange
  transition: PlushTransition
  frame: TransitionFrame
  size?: number
}

const bounds = {
  x: -HALF_VIEWBOX,
  y: -HALF_VIEWBOX,
  width: VIEWBOX_SIZE,
  height: VIEWBOX_SIZE,
}

const BAND = 0.12

function bodyImage<Node>(h: SvgFactory<Node>, { url, crossOrigin }: PlushBodyView, mask?: string) {
  return url
    ? h('image', {
        crossOrigin,
        href: url,
        ...bounds,
        mask: mask ? `url(#${mask})` : undefined,
      })
    : null
}

// Use a fixed noise field and animate its threshold to reveal the new body.
function renderBody<Node>(h: SvgFactory<Node>, props: PlushBodyProps, uid: string, warp: () => Node) {
  const { change, frame, transition } = props

  if (frame.body !== 'both') {
    return bodyImage(h, frame.body === 'before' ? change.before : change.after)
  }

  if (transition === 'warp') {
    return warp()
  }

  const slope = -1 / (0.4 * BAND)
  const origin = (frame.blend * (1 + BAND) + 0.75) / BAND

  function filter(id: string, inverse: boolean) {
    const transfer = {
      type: 'linear',
      slope: inverse ? -slope : slope,
      intercept: inverse ? 1 - origin : origin,
    }

    return h(
      'filter',
      {
        id,
        filterUnits: 'userSpaceOnUse',
        primitiveUnits: 'userSpaceOnUse',
        ...bounds,
        colorInterpolationFilters: 'sRGB',
      },
      h('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.05', numOctaves: 4, seed: 7 }),
      h('feColorMatrix', { type: 'matrix', values: '1 0 0 0 0  1 0 0 0 0  1 0 0 0 0  0 0 0 0 1' }),
      h('feComponentTransfer', {}, h('feFuncR', transfer), h('feFuncG', transfer), h('feFuncB', transfer)),
    )
  }

  function mask(id: string, filterId: string) {
    return h(
      'mask',
      { id, maskUnits: 'userSpaceOnUse', ...bounds },
      h('rect', { ...bounds, filter: `url(#${filterId})` }),
    )
  }

  return h(
    'g',
    {},
    h(
      'defs',
      {},
      filter(`${uid}-fa`, true),
      filter(`${uid}-fb`, false),
      mask(`${uid}-ma`, `${uid}-fa`),
      mask(`${uid}-mb`, `${uid}-fb`),
    ),
    bodyImage(h, change.before, `${uid}-ma`)!,
    bodyImage(h, change.after, `${uid}-mb`)!,
  )
}

function warpCanvas<Node>(h: SvgFactory<Node>, ref: unknown, size?: number) {
  const side = Math.round((size ?? VIEWBOX_SIZE) * (globalThis.devicePixelRatio || 1))

  return h(
    'foreignObject',
    bounds,
    h('canvas', {
      ref,
      width: side,
      height: side,
      style: {
        width: '100%',
        height: '100%',
        display: 'block',
      },
    }),
  )
}

export { renderBody, bodyImage, warpCanvas }
export type { PlushBodyView, BodyChange, PlushBodyProps }
