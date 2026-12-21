import { createFlatDom, uniqueId } from '@meowsora/bloub-core/dom'
import type { FlatOptions, MountOptions } from '@meowsora/bloub-core/dom'
import { definedOptions } from '@meowsora/bloub-core/runtime'
import type { BloubBotRef, BotLayerContext, InputProps } from '@meowsora/bloub-core/runtime'
import { mergeUpdates } from '../update.js'

/** Appearance, playback and event handlers for the flat avatar. */
type BloubBotProps = InputProps<FlatOptions>

/** A flat SVG avatar with a playback clock and optional pointer tracking. */
class BloubBot implements BloubBotRef {
  /** The SVG appended to the target. */
  readonly svg: SVGSVGElement

  /** Merge changes without restarting the clock. Pass `undefined` to reset an option. */
  readonly update: (changes: BloubBotProps) => void

  /** Release subscriptions, event handlers and the mounted SVG. */
  readonly destroy: () => void

  /** Select a cycle block and an optional offset in seconds. */
  readonly seek: BloubBotRef['seek']

  /** Sample a cycle time in seconds without advancing playback. */
  readonly renderAt: BloubBotRef['renderAt']

  constructor({ target, ...input }: BloubBotProps & MountOptions) {
    const props = definedOptions<FlatOptions>(input)
    const player = createFlatDom(props)
    const avatar = player.mount({ target })

    this.svg = avatar.svg
    this.update = mergeUpdates(props, avatar)
    this.destroy = avatar.destroy
    this.seek = (index, offset) => {
      if (avatar.active()) {
        player.seek(index, offset)
      }
    }
    this.renderAt = (seconds) => {
      if (avatar.active()) {
        player.renderAt(seconds)
      }
    }
  }

  /** Return inline SVG without mounting a player or accessing the DOM. */
  static renderToString(props: Omit<BloubBotProps, 'layer'> = {}) {
    return createFlatDom(definedOptions<FlatOptions>(props), uniqueId('bloub-static')).renderToString()
  }
}

export { BloubBot }
export type { BloubBotProps, BloubBotRef, BotLayerContext }
