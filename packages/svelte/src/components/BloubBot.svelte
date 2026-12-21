<script lang="ts">
  import { untrack } from 'svelte'
  import { definedOptions, snapshotCycle } from '@meowsora/bloub-core/runtime'
  import { createFlatDom } from '@meowsora/bloub-core/dom'
  import type { FlatOptions } from '@meowsora/bloub-core/dom'
  import type { BloubBotProps } from '../props.js'
  import { renderSvg } from './runtime.js'

  const props: BloubBotProps = $props()
  const id = $props.id()

  const options = $derived.by(() => {
    const { class: className, cycle, ...rest } = props
    return definedOptions<FlatOptions>({ ...rest, className, cycle: snapshotCycle(cycle) })
  })

  const initial = untrack(() => options)
  const avatar = createFlatDom(initial, 'svelte-' + id)
  const { seek, renderAt } = avatar
  const view = renderSvg(avatar, initial)
  const svg = $derived(view.svg)

  $effect(() => {
    const next = options
    untrack(() => view.update(next))
  })

  export { svg, seek, renderAt }
</script>

{@render view.root()}
