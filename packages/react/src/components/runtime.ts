import { useCallback, useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import type { PlaybackOptions } from '@meowsora/bloub-core/internal'
import type { Player } from '@meowsora/bloub-core/runtime'

function useElement<T extends Element>() {
  const element = useRef<T>(null)
  const attach = useCallback((node: T | null) => {
    element.current = node
  }, [])

  return { element, attach }
}

function usePlayer<Props extends PlaybackOptions, Frame>(props: Props, player: Player<Props, Frame>) {
  const { element, attach } = useElement<SVGSVGElement>()
  const frame = useSyncExternalStore(player.subscribe, player.frame, player.frame)
  const frozen = props.frozenAt !== undefined

  // Keep props stable across frames. An extra update can clear a pending preview before its state is echoed.
  useLayoutEffect(() => player.update(props), [player, props])

  useLayoutEffect(() => player.mount(element.current!), [player, element])

  useLayoutEffect(() => {
    if (!frozen) {
      return player.observe(element.current!)
    }
  }, [player, element, frozen])

  return { element, attach, frame }
}

export { useElement, usePlayer }
