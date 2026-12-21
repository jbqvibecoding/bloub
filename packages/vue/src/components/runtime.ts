import { h, onBeforeUnmount, onMounted, shallowRef, watch } from 'vue'
import type { ComputedRef, PropType, PublicProps, ShallowRef, VNode, VNodeChild } from 'vue'
import type { BotExpression, ExpressionId, ShapeId } from '@meowsora/bloub-core'
import { attributeName } from '@meowsora/bloub-core/dom'
import type { PlaybackOptions } from '@meowsora/bloub-core/internal'
import type { InputProps, Player } from '@meowsora/bloub-core/runtime'

// Allow undefined for avatar props and listeners. Preserve Vue's own key and ref types.
type InputComponent<C extends new () => { $props: object }> = Pick<C, keyof C> & {
  new (): Omit<InstanceType<C>, '$props'> & { $props: InputProps<InstanceType<C>['$props']> & PublicProps }
}

const commonProps = {
  size: Number,
  shape: String as PropType<ShapeId>,
  expression: [String, Object] as PropType<ExpressionId | BotExpression>,
  color: String,
  ariaLabel: String,
  frozenAt: Number,
  follow: Boolean,
  fps: Number,
  autoPause: {
    type: Boolean,
    default: true,
  },
  paused: Boolean,
  initialPhase: Number,
}

function svgNode(tag: string, attributes: Record<string, unknown>, ...children: VNodeChild[]): VNode {
  for (const key in attributes) {
    const name = attributeName(key)

    if (name !== key) {
      attributes[name] = attributes[key]
      delete attributes[key]
    }
  }

  return h(tag, attributes, children)
}

function usePlayer<Props extends PlaybackOptions, Frame>(
  options: ComputedRef<Props>,
  player: Player<Props, Frame>,
): { svg: ShallowRef<SVGSVGElement | undefined>; frame: ShallowRef<Frame> } {
  const svg = shallowRef<SVGSVGElement>()
  const frame = shallowRef<Frame>(player.frame())
  let stopObserving: (() => void) | undefined
  let unsubscribe: (() => void) | undefined
  let unmount: (() => void) | undefined
  let disposed = false

  function syncObserver() {
    stopObserving?.()
    stopObserving =
      svg.value && options.value.frozenAt === undefined ? player.observe(svg.value) : undefined
  }

  onMounted(() => {
    unsubscribe = player.subscribe(() => {
      frame.value = player.frame()
    })
    unmount = player.mount(svg.value!)

    // A playback event can synchronously unmount the app during mount.
    if (disposed) {
      unmount()
      return
    }

    syncObserver()
  })

  watch(options, (next, previous) => {
    player.update(next)

    if (!disposed && (next.frozenAt === undefined) !== (previous.frozenAt === undefined)) {
      syncObserver()
    }
  })

  onBeforeUnmount(() => {
    disposed = true
    unsubscribe?.()
    stopObserving?.()
    unmount?.()
  })

  return { svg, frame }
}

export { commonProps, svgNode, usePlayer }
export type { InputComponent }
