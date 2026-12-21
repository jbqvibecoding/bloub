# Avatar appearance

Use `shape` and `color` for the body, `expression` for the resting face, and `state` for what the avatar is doing. For example, set `expression="curious"` once. Switch `state` from `wink` back to `idle` to bring back the curious face.

These options work with [every package](./avatars.md#imports). In vanilla JavaScript, pass them to the constructor or `update()`. In a framework, pass them as component props.

## Options

| Option       | Default         | What it controls                                                                                              |
| ------------ | --------------- | ------------------------------------------------------------------------------------------------------------- |
| `size`       | `320`           | Width and height of the SVG in CSS pixels.                                                                    |
| `shape`      | `circle`        | Resting outline of a flat avatar or a custom plush body.                                                      |
| `color`      | `ink`           | Body color as a palette name or a six-digit hex value such as `#3b93f0`.                                      |
| `expression` | `neutral`       | Resting face as a preset ID or a `BotExpression`.                                                             |
| `state`      | `idle`          | [Animation](./animations.md#animation-states) to display.                                                     |
| `ariaLabel`  | Varies by style | Accessible name for the SVG.                                                                                  |
| `paper`      | `#f9f9f9`       | CSS color behind the eyes and distant particles on `BloubBot`. Match the page background for a cutout effect. |

A [plush character](./plush.md) supplies its own body and default expression. For custom artwork on a flat avatar, use a [layer](./animations.md#custom-gaze-and-rendering).

## Presets

| Prop         | Accepted names                                                                                                                                                        |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shape`      | `circle`, `pebble`, `squircle`, `capsule`, `triangle`, `hexagon`, `cloud`, `droplet`, `square`, `diamond`, `pentagon`, `ghost`, `jellyfish`, `octopus`                |
| `color`      | `ink`, `cream`, `brown`, `red`, `orange`, `amber`, `green`, `turquoise`, `blue`, `purple`, `pink`, `gray`                                                             |
| `expression` | `neutral`, `attentive`, `surprised`, `excited`, `happy`, `laughing`, `angry`, `sad`, `scared`, `wary`, `confused`, `curious`, `proud`, `shy`, `unimpressed`, `sleepy` |

To build a picker, import `SHAPES`, `COLORS`, and `EXPRESSIONS` from your package’s main entry. Each item has an `id` you can pass to the corresponding option. Colors also include a `hex` value.

### Custom expressions

Start with a built-in face and adjust its gaze, eye spacing (`split`), or eye shapes (`eyes`). Give the new face an `id` and pass it as `expression`. For example, this face looks to the left.

```ts
import { EXPRESSIONS } from '@meowsora/bloub'
import type { BotExpression } from '@meowsora/bloub'

const curious = EXPRESSIONS.find((face) => face.id === 'curious')!

const lookingLeft: BotExpression = {
  ...curious,
  id: 'looking-left',
  gaze: {
    ...curious.gaze,
    yaw: -20,
  },
}
```

Pass a new object when you change the face. The selected expression appears in `idle` and `swirl` on flat avatars and in `idle` and `thinking` on plush avatars.

## Styling and accessibility

Set `className` in vanilla JavaScript and React, or `class` in Vue, SolidJS, and Svelte. The class and `style` apply to the root SVG. In vanilla JavaScript, SolidJS, and Svelte, pass inline styles as a CSS string.

If the avatar conveys status, update `ariaLabel` along with `state`. For example, use “Assistant is thinking” while waiting for a reply. For a still pose, set [`frozenAt`](./animations.md#motion-and-still-frames).

## Reset an option

In vanilla JavaScript, `avatar.update({ color: undefined })` restores the default color. Omitting `color` from an update keeps the current color. All packages accept `undefined` for optional props, including projects that enable TypeScript’s `exactOptionalPropertyTypes`.
