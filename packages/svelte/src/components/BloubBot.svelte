<script lang="ts">
  import { onMount, untrack } from 'svelte'
  import { snapshotCycle } from '@meowsora/bloub-core/runtime'
  import { createFlatDom } from '@meowsora/bloub-core/dom'
  import type { BloubBotProps } from '../props.js'

  const props: BloubBotProps = $props()
  const id = $props.id()

  function options() {
    const { class: className, cycle, ...rest } = props
    return { ...rest, className, cycle: snapshotCycle(cycle) }
  }

  const avatar = createFlatDom(untrack(options), 'svelte-' + id)
  const initial = avatar.preview()
  const { seek, renderAt } = avatar
  let svg: SVGSVGElement
  let mounted: ReturnType<typeof avatar.mount> | undefined

  onMount(() => {
    mounted = avatar.mount({ svg })
    return mounted.destroy
  })

  $effect(() => {
    const next = options()
    untrack(() => mounted?.update(next))
  })

  export { svg, seek, renderAt }
</script>

<svg {...initial.attributes} bind:this={svg}>{@html initial.content}</svg>
