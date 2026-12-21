# @meowsora/bloub-svelte

Animated SVG avatars for Svelte 5.63 and later in the Svelte 5 series.

```sh
npm install @meowsora/bloub-svelte
```

```svelte
<script lang="ts">
  import { BloubBot } from '@meowsora/bloub-svelte'
  import { PlushBot } from '@meowsora/bloub-svelte/plush'

  let thinking = $state(false)
</script>

<button onclick={() => thinking = !thinking}>Toggle thinking</button>
<BloubBot shape="ghost" size={96} state={thinking ? 'thinking' : 'idle'} follow />
<PlushBot character="nexo" size={96} />
```

## Playback

In Svelte 5, use `bind:this` to access `svg`, `seek` and `renderAt` on a flat avatar. A plush avatar exposes `svg`. Pass callbacks such as `onStateChange` as props. Use `layer(context, group)` to draw a custom flat layer in the browser.

```svelte
<script lang="ts">
  import { BloubBot } from '@meowsora/bloub-svelte'
  import type { BloubBotRef, StateId } from '@meowsora/bloub-svelte'

  let avatar: BloubBotRef
  let state = $state<StateId>('idle')
</script>

<BloubBot bind:this={avatar} playing onStateChange={(next) => state = next} />
<button onclick={() => avatar.seek(1)}>Jump to thinking</button>
<output>{state}</output>
```

SvelteKit and the Svelte Vite plugin compile the components for your app. A Node server can use `render` from `svelte/server` directly with the package's server entry.

See the [API](https://github.com/meowsora/bloub/blob/main/docs/api.md), [animation controls](https://github.com/meowsora/bloub/blob/main/docs/animations.md), [server rendering guide](https://github.com/meowsora/bloub/blob/main/docs/ssr.md) and [MIT License](https://github.com/meowsora/bloub/blob/main/LICENSE).
