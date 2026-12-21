import type { FlatComponent } from './props.js'
import Flat from './components/BloubBot.svelte'

/** Animated flat SVG avatar for Svelte 5. */
const BloubBot: FlatComponent = Flat

export { BloubBot }
export * from '@meowsora/bloub-core'

export type { BloubBotProps } from './props.js'
export type { BloubBotRef, BotLayerContext } from '@meowsora/bloub-core/runtime'
