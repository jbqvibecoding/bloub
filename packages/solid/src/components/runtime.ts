import { createEffect, onCleanup, untrack } from 'solid-js'
import { dynamic, isServer } from '@solidjs/web'
import type { JSX } from '@solidjs/web'

interface Avatar<Props> {
  preview(): { attributes: Record<string, unknown>; content: string }
  disconnect?(): void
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

  let disposed = false
  onCleanup(() => {
    disposed = true
    if (mounted) {
      mounted.destroy()
    } else {
      avatar.disconnect?.()
    }
  })

  return Svg({
    ref(svg: SVGSVGElement) {
      mounted = avatar.mount({ svg })

      // The initial playback callback can dispose the owner before mount returns.
      if (disposed) {
        mounted.destroy()
        return
      }

      if (current !== undefined) {
        mounted.update(current)
      }

      if (!disposed) {
        attach(svg)
      }
    },
  })
}

export { renderSvg }
