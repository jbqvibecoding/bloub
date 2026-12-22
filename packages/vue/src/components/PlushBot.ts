import { computed, defineComponent } from 'vue'
import type { PropType, VNodeChild } from 'vue'
import { definedOptions, renderAvatar } from '@meowsora/bloub-core/runtime'
import type { BotLayerContext, InputProps } from '@meowsora/bloub-core/runtime'
import { ASSET_URLS } from '#textures'
import { createPlushPlayer } from '@meowsora/bloub-plush'
import type { PlushProps, PlushCharacterId, PlushState, PlushTransition } from '@meowsora/bloub-plush'
import { renderEye, renderLayer } from '@meowsora/bloub-plush/runtime'
import { plushBody } from '../plush/body.js'
import { commonProps, svgNode, useAvatarId, usePlayer } from './runtime.js'
import type { InputComponent } from './runtime.js'

/** Appearance, texture loading and playback controls for a plush Vue avatar. */
type PlushBotProps = InputProps<PlushProps>

const Plush = defineComponent({
  name: 'PlushBot',
  props: {
    ...commonProps,
    character: String as PropType<PlushCharacterId>,
    state: String as PropType<PlushState>,
    transition: String as PropType<PlushTransition>,
    eyeScale: Number,
    assetBase: String,
    onTextureStatus: Function as PropType<PlushProps['onTextureStatus']>,
  },
  setup(props) {
    const uid = useAvatarId()
    const options = computed(() => definedOptions<PlushProps>(props))
    const player = createPlushPlayer(options.value, ASSET_URLS)
    const { svg, frame } = usePlayer(options, player)

    return () => {
      const { view, frame: sample } = frame.value

      function layer(context: BotLayerContext) {
        if (!view.ready) {
          return null
        }

        return renderLayer<VNodeChild>(
          svgNode,
          context,
          view,
          (body) => plushBody(body, uid.value),
          (eye) => renderEye(svgNode, eye),
        )
      }

      return renderAvatar<VNodeChild>(
        svgNode,
        view.avatar,
        player,
        sample,
        uid.value,
        { ref: svg },
        view.fallback ? undefined : layer,
      )
    }
  },
})

/** Renders a textured character preset or a custom shape and color. */
const PlushBot: InputComponent<typeof Plush> = Plush

export { PlushBot }
export type { PlushBotProps }
