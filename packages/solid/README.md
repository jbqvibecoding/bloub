# @meowsora/bloub-solid

Animated SVG avatars for SolidJS 2.

```sh
npm install @meowsora/bloub-solid solid-js@^2 @solidjs/web@^2
```

```tsx
import { createSignal } from 'solid-js'
import { BloubBot } from '@meowsora/bloub-solid'
import { PlushBot } from '@meowsora/bloub-solid/plush'

function Avatars() {
  const [thinking, setThinking] = createSignal(false)

  return (
    <>
      <button onClick={() => setThinking(!thinking())}>Toggle thinking</button>
      <BloubBot shape="ghost" size={96} state={thinking() ? 'thinking' : 'idle'} follow />
      <PlushBot character="nexo" size={96} />
    </>
  )
}

export { Avatars }
```

## Playback

Use Solid 2 and the `@solidjs/web` JSX types. Pass a callback to `ref` on `BloubBot` to receive a `BloubBotRef` with `svg`, `seek` and `renderAt`. On `PlushBot`, the ref receives the SVG itself. For a browser-only custom flat layer, draw into the persistent group supplied to `layer(context, group)`.

```tsx
import { createSignal } from 'solid-js'
import { BloubBot } from '@meowsora/bloub-solid'
import type { BloubBotRef } from '@meowsora/bloub-solid'

function Timeline() {
  const [avatar, setAvatar] = createSignal<BloubBotRef>()

  return (
    <>
      <BloubBot playing ref={setAvatar} />
      <button onClick={() => avatar()?.seek(1)}>Jump to thinking</button>
    </>
  )
}

export { Timeline }
```

For manual SSR, include the output of `generateHydrationScript()` from `@solidjs/web` once in the page head before the client entry runs. Use the same initial props with `renderToString` and `hydrate`. If your framework already provides the hydration script, use its setup.

See the [API](https://github.com/meowsora/bloub/blob/main/docs/api.md), [animation controls](https://github.com/meowsora/bloub/blob/main/docs/animations.md), [server rendering guide](https://github.com/meowsora/bloub/blob/main/docs/ssr.md) and [component licenses](https://github.com/meowsora/bloub/blob/main/LICENSE).
