<script lang="ts">
  import { PlushBot } from '@meowsora/bloub-svelte/plush'
  import type { PlushCharacterId } from '@meowsora/bloub-svelte/plush'

  let character = $state<PlushCharacterId>('nexo')
</script>

<PlushBot {character} size={96} eyeScale={character === 'vita' ? 1.2 : undefined} transition="warp" />
<button onclick={() => character = character === 'nexo' ? 'vita' : 'nexo'}>Switch character</button>
