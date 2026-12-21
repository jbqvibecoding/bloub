# @meowsora/bloub-solid

Animated SVG avatars for SolidJS. Drive the animation with a signal or use a ref to jump to a specific pose.

[Playground](https://bloub.meowsora.com/) · [Avatar reference](https://github.com/meowsora/bloub/blob/main/docs/avatars.md) · [Server rendering](https://github.com/meowsora/bloub/blob/main/docs/ssr.md) · [MIT License](https://github.com/meowsora/bloub/blob/main/LICENSE)

```sh
npm install @meowsora/bloub-solid@next
```

## Animate an avatar

Read the same signal in both avatars to keep them in sync. In the `thinking` state, the ghost turns into three dots and the octopus shows them above its head.

```tsx
import { createSignal } from 'solid-js'
import { BloubBot } from '@meowsora/bloub-solid'
import { PlushBot } from '@meowsora/bloub-solid/plush'

function Avatars() {
  const [thinking, setThinking] = createSignal(false)

  return (
    <>
      <button type="button" onClick={() => setThinking(!thinking())}>
        Toggle thinking
      </button>
      <BloubBot
        shape="ghost"
        color="#7561ee"
        expression="curious"
        size={96}
        state={thinking() ? 'thinking' : 'idle'}
        follow
      />
      <PlushBot
        shape="octopus"
        color="#17b49a"
        expression="confused"
        size={96}
        state={thinking() ? 'thinking' : 'idle'}
      />
    </>
  )
}

export { Avatars }
```

## Control playback

Set `playing` to loop the built-in sequence. A `ref` callback on `BloubBot` receives the root `svg` and the `seek` and `renderAt` methods. A `ref` callback on `PlushBot` receives the SVG element itself.

```tsx
import { createSignal } from 'solid-js'
import { BloubBot } from '@meowsora/bloub-solid'
import type { BloubBotRef } from '@meowsora/bloub-solid'

function Timeline() {
  const [avatar, setAvatar] = createSignal<BloubBotRef>()

  return (
    <>
      <BloubBot size={96} playing ref={setAvatar} />
      <button type="button" onClick={() => avatar()?.seek(1)}>
        Jump to thinking
      </button>
    </>
  )
}

export { Timeline }
```

For TypeScript, use the JSX types from `@solidjs/web`. For custom flat artwork, use `layer(context, group)` to draw into a persistent SVG group in the browser. For server-rendered apps, see [SolidJS hydration](https://github.com/meowsora/bloub/blob/main/docs/ssr.md#manual-solidjs-hydration).

Explore [shapes and expressions](https://github.com/meowsora/bloub/blob/main/docs/api.md), [animation states and cycles](https://github.com/meowsora/bloub/blob/main/docs/animations.md), and [plush characters](https://github.com/meowsora/bloub/blob/main/docs/plush.md).
