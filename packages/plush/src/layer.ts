import type { RenderedEye } from '@meowsora/bloub-core'
import { NOTIF_BLUE, r2, r4 } from '@meowsora/bloub-core/internal'
import { BODY_RADIUS, HALF_VIEWBOX } from '@meowsora/bloub-core'
import type { BotLayerContext, SvgFactory } from '@meowsora/bloub-core/runtime'
import type { PlushBodyProps } from './body.js'
import type { PlushView } from './player.js'
import type { PlushPad } from './catalogue.js'
import { TEXTURE_UNITS, layoutPad } from './slices.js'
import type { PadPiece } from './slices.js'
import {
  dotsVisibility,
  faceGrowth,
  lidMask,
  eyeSize,
  unsquash,
  padFadeLevel,
  sleepZs,
  thinkingDots,
} from './motion.js'
import { FINAL_FRAME, transitionFrame } from './transition.js'

interface BallProps {
  image: string | null | undefined
  fill: string
  x: number
  y: number
  r: number
  opacity?: number
}

type EyeProps = {
  id: string
  eye: RenderedEye
  pad: PlushPad
  previous?: PlushPad
  fade: number
  sleep: number
  pixel?: number
  scale: number
  dx: number
  dy: number
  href: (file: string) => string
}

const BALL_SIZE = 0.8

const Z_STROKE = 0.24

function r1(v: number) {
  return Math.round(v * 10) / 10
}

const SEAM = '#1c1a1d'
const SEAM_SHADOW = 0.42
const SEAM_STROKE = 0.2

function ball<Node>(node: SvgFactory<Node>, { image, fill, x, y, r, opacity }: BallProps) {
  if (!image) {
    return node('circle', {
      cx: r2(x),
      cy: r2(y),
      r: r4(r),
      fill,
      opacity: opacity === undefined ? undefined : r4(opacity),
    })
  }

  const radius = r / BALL_SIZE

  return node('image', {
    href: image,
    x: x - radius,
    y: y - radius,
    width: 2 * radius,
    height: 2 * radius,
    opacity,
  })
}

// Static SVG has no load callbacks. The opaque center of each required WebP
// supplies an alpha mask. Until every image paints, show the vector pose.
// Mounted players use decoded images directly and never pay for these masks.
function staticPose<Node>(
  node: SvgFactory<Node>,
  context: BotLayerContext,
  view: PlushView,
  url: string,
  layer: Node,
) {
  const frame = context.frame()
  const files = new Set([url])

  if (dotsVisibility(view.zs, context.time()) < 1) {
    for (const eye of frame.eyes) {
      const { w, h } = eyeSize(eye)

      if (w > 0 && h > 0) {
        files.add(view.padHref(view.pads[eye.side].images[w >= h ? 'x' : 'y']))
      }
    }
  }

  const half = HALF_VIEWBOX
  const bounds = { x: -half, y: -half, width: 2 * half, height: 2 * half }
  const readyId = context.uid + '-ready'
  const blackFilterId = context.uid + '-black'
  const placeholderId = context.uid + '-placeholder'
  let mask: string | undefined
  const masks = Array.from(files, (href, index) => {
    const id = context.uid + '-texture-' + index
    const image = node('image', {
      id: index === files.size - 1 ? readyId : undefined,
      href,
      mask,
      x: -8 * half,
      y: -8 * half,
      width: 16 * half,
      height: 16 * half,
      preserveAspectRatio: 'none',
    })
    mask = 'url(#' + id + ')'
    return node(
      'mask',
      { id, key: id, maskUnits: 'userSpaceOnUse', ...bounds, style: { maskType: 'alpha' } },
      image,
    )
  })

  // The last sample paints only when every required texture is available.
  // Paint its alpha in black over white to hide the entire vector pose, even
  // where the finished fur is translucent. Bound the filter to the viewBox.
  const blackFilter = node(
    'filter',
    { id: blackFilterId, filterUnits: 'userSpaceOnUse', ...bounds },
    node('feColorMatrix', { type: 'matrix', values: '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0' }),
  )
  const placeholderMask = node(
    'mask',
    { id: placeholderId, maskUnits: 'userSpaceOnUse', ...bounds, style: { maskType: 'luminance' } },
    node('rect', { ...bounds, fill: 'white' }),
    node('use', { href: '#' + readyId, filter: 'url(#' + blackFilterId + ')' }),
  )

  return node(
    'g',
    {},
    node('defs', {}, ...masks, blackFilter, placeholderMask),
    node(
      'g',
      { transform: 'scale(0.8)', mask: 'url(#' + placeholderId + ')' },
      node('path', { d: frame.bodyPath, fill: context.ink() }),
      ...frame.eyes.map((eye) =>
        node('path', {
          key: eye.side,
          d: eye.d,
          transform: eye.matrix,
          fill: '#fff',
          opacity: r4(eye.alpha),
        }),
      ),
    ),
    node('g', { mask }, layer),
  )
}

// Only body transitions move the texture. Eyes, badges and dots follow the sampled frame.
function renderLayer<Node>(
  node: SvgFactory<Node>,
  context: BotLayerContext,
  props: PlushView,
  renderBody: (props: PlushBodyProps) => Node,
  renderEye: (props: EyeProps) => Node,
) {
  const { change, pads, padFade, eyeScale = 1 } = props
  const { transition } = change
  const { size } = props.avatar
  const frame = context.frame()
  const t = context.time()
  const clock = context.clock()
  const step = props.frozen ? FINAL_FRAME : transitionFrame(transition, clock - change.startTime)
  const { sx, sy } = step
  const fade = padFadeLevel(padFade, clock)
  const sleep = dotsVisibility(props.zs, t)

  const recoil =
    eyeScale === 1 || !frame.eyes.length
      ? null
      : faceGrowth(
          frame.eyes.map((eye) => {
            const pad = pads[eye.side]
            const m = [...eye.coefficients]
            m[4] = (m[4] ?? 0) + pad.dx * BODY_RADIUS
            m[5] = (m[5] ?? 0) + pad.dy * BODY_RADIUS

            return { m, w: eye.w, h: eye.h }
          }),
          eyeScale,
        )

  const notif = frame.notif

  const body = node(
    'g',
    {
      onErrorCapture: props.onImageError,
      opacity: frame.bodyAlpha,
      transform: sx === 1 && sy === 1 ? undefined : `scale(${sx},${sy})`,
    },
    renderBody({ change, transition, frame: step, ...(size !== undefined && { size }) }),
    ...frame.eyes.map((eye, i) =>
      renderEye({
        id: `${context.uid}-eyelid-${eye.side}`,
        eye,
        pad: pads[eye.side],
        ...(padFade.from && { previous: padFade.from[eye.side] }),
        fade,
        sleep,
        href: props.padHref,
        pixel: (2 * HALF_VIEWBOX) / ((props.displaySize ?? size ?? 320) * eyeScale),
        scale: eyeScale,
        dx: recoil?.[i]?.x ?? 0,
        dy: recoil?.[i]?.y ?? 0,
      }),
    ),
  )

  const decorations = thinkingDots(props.dots, t).map((dot) =>
    ball(node, {
      image: props.dot,
      fill: context.ink(),
      x: dot.x * BODY_RADIUS,
      y: dot.y * BODY_RADIUS,
      r: dot.r * BODY_RADIUS,
      opacity: dot.opacity,
    }),
  )

  for (const z of sleepZs(props.zs, t)) {
    const h = (z.size * BODY_RADIUS) / 2
    const cx = z.x * BODY_RADIUS
    const cy = z.y * BODY_RADIUS

    decorations.push(
      node('path', {
        d: `M${r1(cx - h)},${r1(cy - h)}H${r1(cx + h)}L${r1(cx - h)},${r1(cy + h)}H${r1(cx + h)}`,
        fill: 'none',
        stroke: context.ink(),
        strokeWidth: r1(z.size * BODY_RADIUS * Z_STROKE),
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        opacity: z.opacity,
      }),
    )
  }

  if (notif) {
    decorations.push(ball(node, { image: props.notif, fill: NOTIF_BLUE, ...notif }))
  }

  const layer = node(
    'g',
    {
      key: props.layerKey,
      visibility: change.after.url === null ? 'hidden' : undefined,
    },
    body,
    ...decorations,
  )

  return !props.layerKey && change.after.url
    ? staticPose(node, context, props, change.after.url, layer)
    : layer
}

function renderEye<Node>(
  node: SvgFactory<Node>,
  { id, eye, pad, previous, fade, sleep, pixel = 1, scale, dx, dy, href }: EyeProps,
) {
  const old = previous && previous.file !== pad.file && fade < 1 ? previous : null
  const m = eye.coefficients
  const { w, h } = eyeSize(eye)

  if (w <= 0 || h <= 0) {
    return null
  }

  const axes = unsquash(m, eye.open)
  const correction = axes ? `matrix(${axes.map(r4).join(',')},0,0)` : undefined
  const ox = r4(pad.dx * BODY_RADIUS + dx)
  const oy = r4(pad.dy * BODY_RADIUS + dy)
  const transform = `translate(${ox},${oy}) ${eye.matrix}${scale !== 1 ? ` scale(${scale})` : ''}`

  function drawPad(p: PlushPad, slices: readonly PadPiece[], opacity: number) {
    const texture = href(p.images[slices[0]!.src])

    return node(
      'g',
      { opacity: opacity < 1 ? opacity : undefined, transform: correction },
      ...slices.map((s, key) =>
        node(
          'svg',
          {
            key,
            x: s.x,
            y: s.y,
            width: s.w,
            height: s.h,
            viewBox: s.viewBox,
            preserveAspectRatio: 'none',
          },
          node('image', {
            href: texture,
            style: s.style,
            width: TEXTURE_UNITS,
            height: TEXTURE_UNITS,
            preserveAspectRatio: 'none',
          }),
        ),
      ),
    )
  }

  const groups: Node[] = []

  if (sleep < 1) {
    const content: Node[] = []
    const { pieces, extent } = layoutPad(pad, w, h, pixel)
    const lid = lidMask(m, eye.open, eye.rest, { x: w / 2, y: h / 2 }, extent)

    if (lid) {
      const cx = r4(ox + lid.x)
      const cy = r4(oy + lid.y)
      const bands = lid.bands.map((band, key) =>
        node('rect', {
          key,
          x: -r4(band.w),
          y: -r4(band.h),
          width: 2 * r4(band.w),
          height: 2 * r4(band.h),
          rx: r4(band.r),
          fill: '#fff',
          fillOpacity: band.alpha,
        }),
      )

      content.push(
        node(
          'mask',
          { id },
          node(
            'g',
            { transform: `translate(${cx},${cy}) scale(1,${r4(lid.s)}) translate(${-cx},${-cy})` },
            node('g', { transform }, node('g', { transform: correction }, ...bands)),
          ),
        ),
      )
    }

    const layers: Node[] = []

    if (old) {
      layers.push(drawPad(old, layoutPad(old, w, h, pixel).pieces, (1 - sleep) * (1 - fade)))
    }

    layers.push(drawPad(pad, pieces, (1 - sleep) * (old ? fade : 1)))
    content.push(node('g', { transform, opacity: r4(eye.alpha) }, ...layers))
    groups.push(node('g', { mask: lid ? `url(#${id})` : undefined }, ...content))
  }

  if (sleep > 0) {
    groups.push(
      node(
        'g',
        { transform, opacity: r4(eye.alpha) },
        node('path', {
          d: `M${r1(-eye.w / 2)},0Q0,${r1(eye.w * SEAM_SHADOW)} ${r1(eye.w / 2)},0`,
          fill: 'none',
          stroke: SEAM,
          strokeWidth: r1(eye.w * SEAM_STROKE),
          strokeLinecap: 'round',
          opacity: sleep,
        }),
      ),
    )
  }

  return node('g', { key: eye.side }, ...groups)
}

export { renderLayer, renderEye }
export type { EyeProps }
