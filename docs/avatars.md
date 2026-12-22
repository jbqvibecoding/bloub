# Avatar reference

Use the [playground](https://bloub.meowsora.com/) to compare a flat shape with its textured counterpart. Each package uses the same names for [animation states](./animations.md#animation-states).

## Imports

Import `BloubBot` from the main entry for flat SVG shapes and timed sequences. Import `PlushBot` from `/plush` for textured characters and transitions.

| Environment                                         | `BloubBot`               | `PlushBot`                     |
| --------------------------------------------------- | ------------------------ | ------------------------------ |
| [Vanilla JavaScript](../packages/vanilla/README.md) | `@meowsora/bloub`        | `@meowsora/bloub/plush`        |
| [React](../packages/react/README.md)                | `@meowsora/bloub-react`  | `@meowsora/bloub-react/plush`  |
| [Vue](../packages/vue/README.md)                    | `@meowsora/bloub-vue`    | `@meowsora/bloub-vue/plush`    |
| [Solid](../packages/solid/README.md)                | `@meowsora/bloub-solid`  | `@meowsora/bloub-solid/plush`  |
| [Svelte](../packages/svelte/README.md)              | `@meowsora/bloub-svelte` | `@meowsora/bloub-svelte/plush` |

For React projects using Bloub 2.x, follow the [migration guide](./migration.md).

## Presets

To recreate the [README gallery](../README.md), pass the same options to `BloubBot` and `PlushBot`. Use `frozenAt` to hold each pose at the time shown.

| `shape`    | `color`   | `state`  | `expression` | `frozenAt` (seconds) |
| ---------- | --------- | -------- | ------------ | -------------------: |
| `ghost`    | `#7561ee` | `idle`   | `curious`    |                    1 |
| `cloud`    | `#449bee` | `wink`   | Default      |                  0.8 |
| `octopus`  | `#17b49a` | `idle`   | `confused`   |                    1 |
| `triangle` | `#ffa32b` | `idle`   | `excited`    |                    1 |
| `squircle` | `#f46179` | `notify` | Default      |                  0.9 |

Omit `frozenAt` for live animation. See [all shapes, colors, and expressions](./api.md#presets) and [animation states](./animations.md#animation-states) for more combinations.

## Flat animation cycles

Use `playing` on `BloubBot` to loop the built-in sequence. [Build a custom cycle](./animations.md#flat-animation-cycles) to set the order and timing, or [control playback](./animations.md#playback-controls) to jump to a particular gesture.

## Small plush avatars

Pass the display width as `size` to adapt narrow eyes for small icons. See [eye sizing](./plush.md#small-plush-avatars) for the thresholds and [plush characters](./plush.md) for preset IDs and transitions.

## Server rendering and plush assets

[Render the first frame](./ssr.md) as inline SVG. Use [`onTextureStatus`](./plush.md#texture-loading) to track the requested plush textures. For a plush character, [host the textures](./ssr.md#hosting-textures) and set `assetBase` to show the character before the client loads.
