import { createEffect, onCleanup, untrack } from 'solid-js'
import { dynamic, isServer } from '@solidjs/web'
import type { JSX } from '@solidjs/web'

interface Avatar<Props> {
  preview(): { attributes: Record<string, unknown>; content: string }
  mount(root: { svg: SVGSVGElement }): { update(props: Props): void; destroy(): void }
}

const Svg = dynamic(() => 'svg')

// Solid owns the root and its hydration key. Only the shared SVG renderer touches the animated children.
function renderSvg<Props>(
  avatar: Avatar<Props>,
  options: () => Props,
  attach: (svg: SVGSVGElement) => void,
): JSX.Element {
  let mounted: ReturnType<typeof avatar.mount> | undefined
  const initial = untrack(options)
  let current: Props | undefined

  // Solid 2 assigns hydration IDs to effects on both sides of the render.
  createEffect(options, (next) => {
    if (next !== initial) {
      current = next
      mounted?.update(next)
    }
  })

  if (isServer) {
    const { attributes, content } = avatar.preview()
    return Svg({ ...attributes, innerHTML: content })
  }

  onCleanup(() => mounted?.destroy())

  return Svg({
    ref(svg: SVGSVGElement) {
      mounted = avatar.mount({ svg })

      if (current !== undefined) {
        mounted.update(current)
      }

      attach(svg)
    },
  })
}

export { renderSvg }
