# @meowsora/bloub-plush

Character presets, texture loading, and transitions for Bloub’s plush avatars.

## Display a plush avatar

Import `PlushBot` from your environment’s `/plush` entry. That package includes the WebP textures.

| Environment                                                                                  | Import path                    |
| -------------------------------------------------------------------------------------------- | ------------------------------ |
| [Vanilla JavaScript](https://github.com/meowsora/bloub/blob/main/packages/vanilla/README.md) | `@meowsora/bloub/plush`        |
| [React](https://github.com/meowsora/bloub/blob/main/packages/react/README.md)                | `@meowsora/bloub-react/plush`  |
| [Vue](https://github.com/meowsora/bloub/blob/main/packages/vue/README.md)                    | `@meowsora/bloub-vue/plush`    |
| [Solid](https://github.com/meowsora/bloub/blob/main/packages/solid/README.md)                | `@meowsora/bloub-solid/plush`  |
| [Svelte](https://github.com/meowsora/bloub/blob/main/packages/svelte/README.md)              | `@meowsora/bloub-svelte/plush` |

## Read the presets

For a custom character picker, install `@meowsora/bloub-plush` and import its preset data. Each character has an ID, body shape, color, and default face.

```ts
import { PLUSH_CHARACTERS, PLUSH_TRANSITIONS } from '@meowsora/bloub-plush/presets'

const characters = PLUSH_CHARACTERS.map(({ id }) => id)
const transitions = [...PLUSH_TRANSITIONS]
```

If you already use `PlushBot`, its `/plush` entry exports the same presets.

[Plush guide](https://github.com/meowsora/bloub/blob/main/docs/plush.md) · [Hosting textures](https://github.com/meowsora/bloub/blob/main/docs/ssr.md#hosting-textures) · [MIT License for code and artwork](https://github.com/meowsora/bloub/blob/main/LICENSE)
