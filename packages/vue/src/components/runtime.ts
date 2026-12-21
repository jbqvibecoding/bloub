import {
  getCurrentInstance,
  h,
  onBeforeMount,
  onBeforeUnmount,
  onMounted,
  shallowRef,
  useId,
  watch,
} from 'vue'
import type { ComputedRef, PropType, PublicProps, ShallowRef, VNode, VNodeChild } from 'vue'
import type { BotExpression, ExpressionId, ShapeId } from '@meowsora/bloub-core'
import { attributeName, uniqueId } from '@meowsora/bloub-core/dom'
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

const mountedIds = new Set<string>()

function useAvatarId(): ShallowRef<string> {
  const base = useId()
  const uid = shallowRef(base)
  // Vue IDs are local to an app. Keep server IDs through hydration, then resolve any collisions.
  const register = getCurrentInstance()!.vnode.el ? onMounted : onBeforeMount

  register(() => {
    while (mountedIds.has(uid.value)) {
      uid.value = uniqueId(`${base}-bloub`)
    }

    mountedIds.add(uid.value)
  })

  onBeforeUnmount(() => {
    mountedIds.delete(uid.value)
  })

  return uid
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
  // The first elapsed event can dispose the app before player.mount returns.
  let unmount = player.disconnect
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

export { commonProps, svgNode, useAvatarId, usePlayer }
export type { InputComponent }
