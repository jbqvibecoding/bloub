import { defineComponent, useId } from 'vue'
import type { PropType, SlotsType, VNodeChild } from 'vue'
import type { Block, GazeScript, StateId } from '@meowsora/bloub-core'
import { createPlayer, renderAvatar, snapshotCycle } from '@meowsora/bloub-core/runtime'
import type { AvatarProps, BloubBotRef, BotLayerContext } from '@meowsora/bloub-core/runtime'
import { commonProps, svgNode, usePlayer } from './runtime.js'

/** Playback and appearance of the flat Vue avatar. Use the layer slot for custom SVG. */
type BloubBotProps = Omit<AvatarProps, 'cut'>

/** Renders an animated SVG. Template refs expose the SVG, seek and renderAt. */
const BloubBot = defineComponent({
  name: 'BloubBot',
  props: {
    ...commonProps,
    paper: String,
    playing: Boolean,
    elapsed: Number,
    block: Number,
    cycle: Array as PropType<readonly Block[]>,
    state: String as PropType<StateId>,
    gaze: Function as PropType<GazeScript | null>,
  },
  emits: {
    blockChange: (index: number) => Number.isInteger(index),
    stateChange: (state: StateId) => typeof state === 'string',
    elapsedChange: (seconds: number) => Number.isFinite(seconds),
  },
  slots: Object as SlotsType<{
    layer: BotLayerContext
  }>,
  setup(props, { slots, emit, expose }) {
    const uid = useId()

    function options(): BloubBotProps {
      const { cycle, ...rest } = props

      return {
        ...rest,
        cycle: snapshotCycle(cycle),
        onBlockChange: (index) => emit('blockChange', index),
        onStateChange: (state) => emit('stateChange', state),
        onElapsedChange: (seconds) => emit('elapsedChange', seconds),
      }
    }

    const player = createPlayer(options())
    const { svg, frame } = usePlayer(options, player)

    expose({
      svg,
      seek: player.seek,
      renderAt: player.renderAt,
    })

    return () =>
      renderAvatar<VNodeChild>(svgNode, props, player, frame.value, uid, { ref: svg }, slots.layer)
  },
})

export { BloubBot }
export type { BloubBotProps, BloubBotRef, BotLayerContext }
