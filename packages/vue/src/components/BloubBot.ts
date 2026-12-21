import { computed, defineComponent, getCurrentInstance } from 'vue'
import type { PropType, SlotsType, VNodeChild } from 'vue'
import type { Block, GazeScript, StateId } from '@meowsora/bloub-core'
import { createPlayer, definedOptions, renderAvatar, snapshotCycle } from '@meowsora/bloub-core/runtime'
import type { AvatarProps, BloubBotRef, BotLayerContext, InputProps } from '@meowsora/bloub-core/runtime'
import { commonProps, svgNode, useAvatarId, usePlayer } from './runtime.js'
import type { InputComponent } from './runtime.js'

/** Playback and appearance of the flat Vue avatar. Use the layer slot for custom SVG. */
type BloubBotProps = InputProps<Omit<AvatarProps, 'cut'>>

const Flat = defineComponent({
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
  expose: ['svg', 'seek', 'renderAt'],
  setup(props, { slots, emit }) {
    const uid = useAvatarId()
    const instance = getCurrentInstance()!
    let onceFired = false

    // Vue can replace listeners without updating props and keeps .once handlers after they fire.
    function hasStateListener() {
      const listeners = instance.vnode.props
      return !!(listeners?.onStateChange || (!onceFired && listeners?.onStateChangeOnce))
    }

    function onStateChange(state: StateId) {
      onceFired ||= !!instance.vnode.props?.onStateChangeOnce
      emit('stateChange', state)
    }

    const options = computed(() =>
      definedOptions<AvatarProps>({
        ...props,
        cycle: snapshotCycle(props.cycle),
        onBlockChange: (index) => emit('blockChange', index),
        onStateChange,
        onElapsedChange: (seconds) => emit('elapsedChange', seconds),
      }),
    )

    const player = createPlayer(options.value, hasStateListener)
    const { svg, frame } = usePlayer(options, player)

    return {
      get svg() {
        return svg.value!
      },

      seek: player.seek,
      renderAt: player.renderAt,

      renderSvg() {
        return renderAvatar<VNodeChild>(
          svgNode,
          options.value,
          player,
          frame.value,
          uid.value,
          { ref: svg },
          slots.layer,
        )
      },
    }
  },

  render() {
    return this.renderSvg()
  },
})

/** Renders an animated SVG. Template refs expose the SVG, seek and renderAt. */
const BloubBot: InputComponent<typeof Flat> = Flat

export { BloubBot }
export type { BloubBotProps, BloubBotRef, BotLayerContext }
