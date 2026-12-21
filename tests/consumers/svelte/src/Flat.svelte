<script lang="ts">
  import { BloubBot } from '@meowsora/bloub-svelte'
  import type { BloubBotRef, StateId } from '@meowsora/bloub-svelte'

  let avatar: BloubBotRef
  let state = $state<StateId>('idle')
</script>

<BloubBot bind:this={avatar} shape="ghost" size={96} follow onStateChange={(next) => state = next} />
<button onclick={() => avatar.seek(state === 'idle' ? 1 : 0)}>Toggle thinking</button>
<output>{state}</output>
