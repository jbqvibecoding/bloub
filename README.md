# Bloub

Animated SVG avatars for vanilla JavaScript, React, Vue, SolidJS and Svelte.

[Playground](https://bloub.meowsora.com/) · [Reference](./docs/avatars.md) · [Changelog](./CHANGELOG.md) · [Contributing](./CONTRIBUTING.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/meowsora/bloub/main/docs/avatars-dark.webp" />
  <img src="https://raw.githubusercontent.com/meowsora/bloub/main/docs/avatars.webp" alt="Flat avatars above plush avatars in the idle, thinking, wink, wide, and notify states." />
</picture>

Use `BloubBot` for a flat shape or `PlushBot` for a textured character. Both can follow the pointer, wink or signal that a reply is on the way. The flat entry keeps plush code and images out of your bundle.

## Choose a package

Install one package in your app. Each guide covers setup, playback and framework-specific controls.

| Guide                                      | Install                              | Peer dependencies                        |
| ------------------------------------------ | ------------------------------------ | ---------------------------------------- |
| [Vanilla JS](./packages/vanilla/README.md) | `npm install @meowsora/bloub`        | None                                     |
| [React](./packages/react/README.md)        | `npm install @meowsora/bloub-react`  | `react ^19.3.1`                          |
| [Vue](./packages/vue/README.md)            | `npm install @meowsora/bloub-vue`    | `vue ^3.5.2`                             |
| [SolidJS](./packages/solid/README.md)      | `npm install @meowsora/bloub-solid`  | `solid-js ^2.0.0`, `@solidjs/web ^2.0.0` |
| [Svelte](./packages/svelte/README.md)      | `npm install @meowsora/bloub-svelte` | `svelte ^5.63.0`                         |

Upgrading a React project from 2.x? [Move your imports to `@meowsora/bloub-react`](./docs/migration.md). The original package name now targets vanilla JavaScript.

## Quick start

With `<div id="avatar"></div>` on the page, mount a flat avatar and change its state.

```js
import { BloubBot } from '@meowsora/bloub'

const bot = new BloubBot({
  target: document.getElementById('avatar'),
  shape: 'ghost',
  color: 'purple',
  size: 96,
  follow: true,
})

bot.update({ state: 'thinking' })
```

Call `bot.destroy()` when the container is removed. For a textured avatar, import `PlushBot` from the package’s `/plush` entry.

## Guides

- [Appearance and presets](./docs/api.md) covers shapes, colors, expressions and accessibility.
- [Animation and playback](./docs/animations.md) covers states, still frames, cycles and custom SVG layers.
- [Plush avatars](./docs/plush.md) covers characters, transitions and eye sizing.
- [Server rendering](./docs/ssr.md) covers initial HTML and hosting WebP textures.

For custom renderers, [the shared engine](./packages/core/README.md) can sample any animation at a given time without a DOM.

## License and credits

The [MIT License](./LICENSE) covers Bloub and all bundled artwork.

Bloub adapts [Bloub v0.7.0](https://github.com/NorbertBodziony/bloub/tree/4194610ee60664a7497c1055d2215e8f0f65b92f), including Jérémy Perret’s animation engine and Synthetify Labs’ plush code and artwork. Fur contrast, edge fading, and eye sizing follow the [MIT-licensed v0.7.1 update](https://github.com/NorbertBodziony/bloub/tree/220137d3522afa3e9b54c3c808b01c8c3f6b013a).
