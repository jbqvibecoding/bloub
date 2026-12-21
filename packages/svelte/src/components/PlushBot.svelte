<script lang="ts">
  import { untrack } from 'svelte'
  import { definedOptions } from '@meowsora/bloub-core/runtime'
  import { createPlushDom } from '@meowsora/bloub-plush/dom'
  import type { PlushOptions } from '@meowsora/bloub-plush/dom'
  import { ASSET_URLS } from '#textures'
  import type { PlushBotProps } from '../props.js'
  import { renderSvg } from './runtime.js'

  const props: PlushBotProps = $props()
  const id = $props.id()

  const options = $derived.by(() => {
    const { class: className, ...rest } = props
    return definedOptions<PlushOptions>({ ...rest, className })
  })

  const initial = untrack(() => options)
  const avatar = createPlushDom(initial, ASSET_URLS, 'svelte-' + id)
  const view = renderSvg(avatar, initial)
  const svg = $derived(view.svg)

  $effect(() => {
    const next = options
    untrack(() => view.update(next))
  })

  export { svg }
</script>

{@render view.root()}
