# @meowsora/bloub-react

Animated SVG avatars for React `^19.3.1`. See the [2.x migration guide](https://github.com/meowsora/bloub/blob/main/docs/migration.md) if your project imports React components from `@meowsora/bloub`.

```sh
npm install @meowsora/bloub-react
```

## Playback

Pass a `BloubBotRef` to control a flat avatar. Use `renderAt(seconds)` to preview a frame or `seek(index, offset)` to jump to a block during playback.

```tsx
import { useRef } from 'react'
import { BloubBot } from '@meowsora/bloub-react'
import type { BloubBotRef } from '@meowsora/bloub-react'

function Timeline() {
  const avatar = useRef<BloubBotRef>(null)

  return (
    <>
      <BloubBot ref={avatar} shape="ghost" color="purple" size={96} playing />
      <button onClick={() => avatar.current?.seek(1)}>Jump to thinking</button>
    </>
  )
}

export { Timeline }
```

## Plush avatars

Choose a `character` or pair `shape` with `color` to tint a bundled WebP texture. In `thinking`, the dots float above the character.

```tsx
import { PlushBot } from '@meowsora/bloub-react/plush'

function PlushAvatars() {
  return (
    <>
      <PlushBot character="nexo" size={96} state="thinking" />
      <PlushBot shape="triangle" color="#ffab31" state="wide" size={96} />
    </>
  )
}

export { PlushAvatars }
```

See the [API](https://github.com/meowsora/bloub/blob/main/docs/api.md), [animation controls](https://github.com/meowsora/bloub/blob/main/docs/animations.md), [server rendering guide](https://github.com/meowsora/bloub/blob/main/docs/ssr.md) and [MIT License](https://github.com/meowsora/bloub/blob/main/LICENSE).
