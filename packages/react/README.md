# @meowsora/bloub-react

Animated SVG avatars for React. Use props to match an avatar’s expression and motion to your app’s state.

[Playground](https://bloub.meowsora.com/) · [Avatar reference](https://github.com/meowsora/bloub/blob/main/docs/avatars.md) · [Server rendering](https://github.com/meowsora/bloub/blob/main/docs/ssr.md) · [MIT License](https://github.com/meowsora/bloub/blob/main/LICENSE)

```sh
npm install @meowsora/bloub-react@next
```

Upgrading from Bloub 2.x? [Switch your React imports](https://github.com/meowsora/bloub/blob/main/docs/migration.md) to `@meowsora/bloub-react` and `@meowsora/bloub-react/plush`.

## Show when a reply is in progress

The ghost follows the pointer while idle. When `thinking` is true, it turns into three pulsing dots.

```tsx
import { BloubBot } from '@meowsora/bloub-react'

function AssistantAvatar({ thinking }: { thinking: boolean }) {
  return (
    <BloubBot
      shape="ghost"
      color="#7561ee"
      expression="curious"
      size={96}
      state={thinking ? 'thinking' : 'idle'}
      ariaLabel={thinking ? 'Assistant is thinking' : 'Assistant'}
      follow
    />
  )
}

export { AssistantAvatar }
```

## Use a plush character

Import `PlushBot` from `/plush`. Choose a character or pair a shape with a color. In the `thinking` state, the dots float above the character’s head.

```tsx
import { PlushBot } from '@meowsora/bloub-react/plush'

function PlushAvatars() {
  return (
    <>
      <PlushBot character="nexo" state="thinking" size={96} />
      <PlushBot shape="triangle" color="#ffa32b" expression="excited" size={96} />
    </>
  )
}

export { PlushAvatars }
```

## Control playback with a ref

Set `playing` on `BloubBot` to loop the built-in sequence. The first block is `idle` and the second is `thinking`. Use `seek` to change the playback position or `renderAt(seconds)` to preview a frame.

```tsx
'use client'

import { useRef } from 'react'
import { BloubBot } from '@meowsora/bloub-react'
import type { BloubBotRef } from '@meowsora/bloub-react'

function Timeline() {
  const avatar = useRef<BloubBotRef>(null)

  return (
    <>
      <BloubBot ref={avatar} size={96} playing />
      <button type="button" onClick={() => avatar.current?.seek(1)}>
        Jump to thinking
      </button>
    </>
  )
}

export { Timeline }
```

Both avatars work in Server Components. Use a Client Component for refs and function props such as `onStateChange`, `gaze`, or `layer`. A custom `layer` receives a `BotLayerContext`. Call `context.frame()` to read the current geometry and return your own SVG elements.

Explore [shapes and expressions](https://github.com/meowsora/bloub/blob/main/docs/api.md), [animation states and cycles](https://github.com/meowsora/bloub/blob/main/docs/animations.md), and [plush characters](https://github.com/meowsora/bloub/blob/main/docs/plush.md).
