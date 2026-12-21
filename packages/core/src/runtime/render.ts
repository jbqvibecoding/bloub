import { NOTIF_BLUE } from '../engine/decor.js'
import { BODY_RADIUS, HALF_VIEWBOX } from '../engine/geometry.js'
import { r2, r4 } from '../engine/math.js'
import { inkColor } from '../engine/shapes.js'
import type { BotFrame } from '../engine/engine.js'
import type { AvatarProps, BotLayerContext } from './types.js'

/** Create native framework nodes without serializing SVG or wrapping a second tree. */
type SvgFactory<Node, Element extends Node = Node> = (
  tag: string,
  attributes: Record<string, unknown>,
  ...children: Node[]
) => Element

type Timing = Pick<BotLayerContext, 'time' | 'clock' | 'hold'>

const bounds = {
  x: -HALF_VIEWBOX,
  y: -HALF_VIEWBOX,
  width: HALF_VIEWBOX * 2,
  height: HALF_VIEWBOX * 2,
}

/** Render a frame with an optional custom layer between the orbit paths. */
function renderAvatar<Node, Element extends Node = Node>(
  h: SvgFactory<Node, Element>,
  props: AvatarProps,
  timing: Timing,
  frame: BotFrame,
  uid: string,
  attributes: Record<string, unknown>,
  layer?: (context: BotLayerContext) => Node,
): Element {
  const { size = 320, color, paper = '#f9f9f9' } = props
  const { notch, notif, arcs } = frame
  const maskId = `bot-mask-${uid}`
  const ink = inkColor(color)

  function currents(side: 'back' | 'front') {
    return h(
      'g',
      { fill: 'none', strokeLinecap: 'round' },
      ...arcs.map((arc) =>
        h('path', {
          key: arc.id,
          d: arc[side],
          stroke: `url(#${uid}-${arc.id})`,
          strokeWidth: arc.width,
          opacity: arc.opacity,
        }),
      ),
    )
  }

  const defs: Node[] = []
  const content: Node[] = []

  if (layer) {
    content.push(
      layer({
        uid,
        frame: () => frame,
        time: timing.time,
        clock: timing.clock,
        hold: timing.hold,
        ink: () => ink,
      }),
    )
  } else {
    const mask = [
      h('path', { d: frame.bodyPath, fill: '#fff' }),
      ...frame.eyes.map((eye) =>
        h('path', { key: eye.side, d: eye.d, transform: eye.matrix, opacity: r4(eye.alpha), fill: '#000' }),
      ),
    ]

    if (notch) {
      mask.push(h('circle', { cx: r2(notch.x), cy: r2(notch.y), r: r4(notch.r), fill: '#000' }))
    }

    defs.push(h('mask', { id: maskId, maskUnits: 'userSpaceOnUse', ...bounds }, ...mask))

    const dots = h(
      'g',
      { key: 'dots' },
      ...frame.dots.map((dot, key) => {
        const fill =
          dot.color ??
          (dot.depth === undefined ? ink : `color-mix(in srgb, ${paper}, ${ink} ${r4(dot.depth * 100)}%)`)
        const opacity = r4(dot.opacity)
        const x = r4(dot.x)
        const y = r4(dot.y)

        return dot.d
          ? h('path', {
              key,
              fill,
              opacity,
              d: dot.d,
              transform: `translate(${x} ${y}) rotate(${dot.rot ?? 0}) scale(${BODY_RADIUS})`,
            })
          : h('circle', { key, fill, opacity, cx: x, cy: y, r: r4(dot.r) })
      }),
    )

    const body = h(
      'g',
      { key: 'body', opacity: frame.bodyAlpha },
      h('path', { d: frame.bodyPath, fill: paper }),
      h('g', { mask: `url(#${maskId})` }, h('rect', { ...bounds, fill: ink })),
    )

    content.push(...(frame.dotsBehind ? [dots, body] : [body, dots]))

    if (notif) {
      content.push(h('circle', { cx: r2(notif.x), cy: r2(notif.y), r: r4(notif.r), fill: NOTIF_BLUE }))
    }
  }

  for (const { id, grad } of arcs) {
    defs.push(
      h(
        'linearGradient',
        {
          key: id,
          id: `${uid}-${id}`,
          gradientUnits: 'userSpaceOnUse',
          x1: grad.x1,
          y1: grad.y1,
          x2: grad.x2,
          y2: grad.y2,
        },
        ...grad.stops.map((stop, key) =>
          h('stop', { key, offset: key / (grad.stops.length - 1), stopColor: stop }),
        ),
      ),
    )
  }

  return h(
    'svg',
    {
      width: size,
      height: size,
      viewBox: `${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`,
      role: 'img',
      'aria-label': props.ariaLabel ?? 'Animated Bloub avatar',
      ...attributes,
    },
    h('defs', {}, ...defs),
    currents('back'),
    ...content,
    currents('front'),
  )
}

export { renderAvatar }
export type { SvgFactory }
