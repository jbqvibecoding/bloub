import { createMemo, createUniqueId, untrack } from 'solid-js'
import { definedOptions } from '@meowsora/bloub-core/runtime'
import type { InputProps } from '@meowsora/bloub-core/runtime'
import { createPlushDom } from '@meowsora/bloub-plush/dom'
import type { PlushOptions } from '@meowsora/bloub-plush/dom'
import { ASSET_URLS } from '#textures'
import { renderSvg } from './runtime.js'

/** Appearance and playback options for a Solid textured avatar. */
type PlushBotProps = InputProps<
  Omit<PlushOptions, 'className'> & {
    /** CSS classes on the root SVG. */
    class?: string
    /** Receives the mounted SVG. */
    ref?: (svg: SVGSVGElement) => void
  }
>

/** Render a textured character or custom shape with Solid 2. */
function PlushBot(props: PlushBotProps) {
  const options = createMemo<PlushOptions>(() => {
    const { class: className, ...rest } = props
    return definedOptions<PlushOptions>({ ...rest, className })
  })

  const avatar = createPlushDom(untrack(options), ASSET_URLS, 'solid-' + createUniqueId())

  return renderSvg(avatar, options, (svg) => props.ref?.(svg))
}

export { PlushBot }
export type { PlushBotProps }
