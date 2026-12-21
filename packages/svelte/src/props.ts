import type { Component } from 'svelte'
import type { BloubBotRef, InputProps } from '@meowsora/bloub-core/runtime'
import type { FlatOptions } from '@meowsora/bloub-core/dom'
import type { PlushOptions } from '@meowsora/bloub-plush/dom'

type SvelteProps<Props> = InputProps<
  Omit<Props, 'className'> & {
    /** CSS classes applied to the root SVG. */
    class?: string
  }
>

/** Appearance, playback and callbacks for the Svelte flat avatar. */
type BloubBotProps = SvelteProps<FlatOptions>

/** Textures, transitions and callbacks for the Svelte plush avatar. */
type PlushBotProps = SvelteProps<PlushOptions>

/** Component signature including the controls exposed by bind:this. */
type FlatComponent = Component<BloubBotProps, BloubBotRef, ''>

/** Component signature including the root SVG exposed by bind:this. */
type PlushComponent = Component<PlushBotProps, { readonly svg: SVGSVGElement }, ''>

export type { BloubBotProps, PlushBotProps, FlatComponent, PlushComponent }
