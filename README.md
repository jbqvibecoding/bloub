# Bloub

Animated SVG avatars for vanilla JavaScript, React, Vue, Solid, and Svelte.

[Try the playground](https://bloub.meowsora.com/) · [Avatar reference](./docs/avatars.md) · [Changelog](./CHANGELOG.md) · [Contributing](./CONTRIBUTING.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/avatars-dark.webp" />
  <img src="./docs/avatars.webp" alt="Flat and plush versions of a curious ghost, a winking cloud, a puzzled octopus, an excited triangle, and a squircle with a notification badge." />
</picture>

Use `state` to show what your app is doing. A chat assistant can follow the pointer while idle, show three dots while thinking, and display a badge when a reply arrives.

- **`BloubBot`** animates the flat shapes in the top row. Pick a shape, color, and expression, or build a sequence of timed gestures.
- **`PlushBot`** animates the textured characters in the bottom row. Choose a preset or tint a shape, then switch between looks with a flip, pop, or dissolve.

Both styles support server rendering and include TypeScript definitions. [See the settings for all five pairs](./docs/avatars.md#presets).

## Choose a package

Each package exports `BloubBot` from its main entry and `PlushBot` from `/plush`. Importing just `BloubBot` keeps plush textures and rendering code out of your bundle.

| Guide                                              | Install                                   |
| -------------------------------------------------- | ----------------------------------------- |
| [Vanilla JavaScript](./packages/vanilla/README.md) | `npm install @meowsora/bloub@next`        |
| [React](./packages/react/README.md)                | `npm install @meowsora/bloub-react@next`  |
| [Vue](./packages/vue/README.md)                    | `npm install @meowsora/bloub-vue@next`    |
| [Solid](./packages/solid/README.md)                | `npm install @meowsora/bloub-solid@next`  |
| [Svelte](./packages/svelte/README.md)              | `npm install @meowsora/bloub-svelte@next` |

**Upgrading from Bloub 2.x?** React components moved to `@meowsora/bloub-react`. [Update your imports and texture paths](./docs/migration.md).

## Try it in vanilla JavaScript

This ghost follows the pointer while idle. Check the box to see its thinking animation.

```html
<div id="avatar"></div>
<label><input id="thinking" type="checkbox" /> Thinking</label>
```

Run this module after the elements are on the page.

```js
import { BloubBot } from '@meowsora/bloub'

const avatar = new BloubBot({
  target: document.getElementById('avatar'),
  shape: 'ghost',
  color: '#7561ee',
  expression: 'curious',
  size: 96,
  follow: true,
  ariaLabel: 'Assistant',
})

document.getElementById('thinking').addEventListener('change', (event) => {
  const thinking = event.target.checked

  avatar.update({
    state: thinking ? 'thinking' : 'idle',
    ariaLabel: thinking ? 'Assistant is thinking' : 'Assistant',
  })
})
```

Call `avatar.destroy()` when you remove the avatar. For a plain HTML page, use the [browser modules](./packages/vanilla/README.md#html-without-a-bundler).

## Try the plush style

For the octopus in the preview, replace the import and constructor above. The same event handler now makes three dots float above its head.

```js
import { PlushBot } from '@meowsora/bloub/plush'

const avatar = new PlushBot({
  target: document.getElementById('avatar'),
  shape: 'octopus',
  color: '#17b49a',
  expression: 'confused',
  size: 96,
  follow: true,
  ariaLabel: 'Assistant',
})
```

## Explore the API

- [Appearance](./docs/api.md) — choose a preset, design a face, or set an accessible name.
- [Animation](./docs/animations.md) — preview a pose, loop a sequence, or draw your own SVG layer.
- [Plush avatars](./docs/plush.md) — switch characters, tint shapes, and size the eyes for small icons.
- [Server rendering](./docs/ssr.md) — render the first frame and serve textures from your app.
- [Animation engine](./packages/core/README.md) — sample a frame at a specific time for a custom renderer.

## Show what an AI agent is doing

<p>
  <img src="./agent/icons/stills/idle.png" width="120" alt="A blue fur ball with cream-colored eyes and a bent antenna." />
  <img src="./agent/icons/stills/thinking.png" width="120" alt="It looks up at three dots." />
  <img src="./agent/icons/stills/asking.png" width="120" alt="It tilts its head under a question mark." />
  <img src="./agent/icons/stills/success.png" width="120" alt="It smiles under a check mark." />
</p>

[`agent/`](./agent/README.md) contains a separate character for personal agents. It has ten states, from listening to asking for approval, comes in 12 shapes, 6 materials and 91 art styles, and has packages for macOS, Windows, iOS, Android, Electron, React Native and Flutter. It is part of this repository and not published to npm.

## License and credits

The [MIT License](./LICENSE) covers Bloub and all bundled artwork.

Bloub adapts [Bloub v0.7.0](https://github.com/NorbertBodziony/bloub/tree/4194610ee60664a7497c1055d2215e8f0f65b92f), including Jérémy Perret’s animation engine and Synthetify Labs’ plush code and artwork. Fur contrast, edge fading, and eye sizing follow the [MIT-licensed v0.7.1 update](https://github.com/NorbertBodziony/bloub/tree/220137d3522afa3e9b54c3c808b01c8c3f6b013a).

The drawings of the agent avatar adapt [claymation](https://github.com/jbqvibecoding/claymation) by Narinthon Yangngam under the MIT License. See the [notices](./agent/THIRD_PARTY_NOTICES.md).
