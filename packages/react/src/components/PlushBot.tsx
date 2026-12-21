'use client'

import { createElement, memo, useId, useMemo, useState } from 'react'
import type { CSSProperties, ReactElement, ReactNode } from 'react'
import { definedOptions, equalContent, renderAvatar } from '@meowsora/bloub-core/runtime'
import type { BotLayerContext, InputProps } from '@meowsora/bloub-core/runtime'
import { ASSET_URLS } from '#textures'
import { createPlushPlayer } from '@meowsora/bloub-plush'
import type { PlushProps } from '@meowsora/bloub-plush'
import { renderEye, renderLayer } from '@meowsora/bloub-plush/runtime'
import type { EyeProps } from '@meowsora/bloub-plush/runtime'
import { PlushBody } from '../plush/body.js'
import { usePlayer } from './runtime.js'

interface PlushOptions extends PlushProps {
  /** CSS class names applied to the root SVG. */
  className?: string
  /** Inline styles applied to the root SVG. */
  style?: CSSProperties
}

/** Appearance, texture loading and playback controls for a plush React avatar. */
type PlushBotProps = InputProps<PlushOptions>

const Eye = memo(function Eye(props: EyeProps) {
  return renderEye(createElement, props)
}, equalContent)

/** Renders a textured character preset or a custom shape and color. */
function PlushBot(input: PlushBotProps) {
  const props = useMemo(() => definedOptions<PlushOptions>(input), [input])
  const [player] = useState(() => createPlushPlayer(props, ASSET_URLS))
  const uid = useId()
  const {
    attach,
    frame: { view, frame },
  } = usePlayer(props, player)

  function layer(context: BotLayerContext) {
    return view.ready
      ? renderLayer<ReactNode>(
          createElement,
          context,
          view,
          (body) => <PlushBody {...body} />,
          (eye) => <Eye key={eye.eye.side} {...eye} />,
        )
      : null
  }

  // A parent layout effect can read the SVG before the updated player snapshot is rendered.
  const { size = 320, ariaLabel = 'Animated plush Bloub avatar' } = props

  return renderAvatar<ReactNode, ReactElement>(
    createElement,
    { ...view.avatar, size, ariaLabel },
    player,
    frame,
    uid,
    {
      ref: attach,
      className: props.className,
      style: props.style,
    },
    view.fallback ? undefined : layer,
  )
}

export { PlushBot }
export type { PlushBotProps }
