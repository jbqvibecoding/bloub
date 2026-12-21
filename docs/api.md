# Avatar API

Import `BloubBot` from your [package](../README.md#choose-a-package) and `PlushBot` from its `/plush` entry. The same appearance options work across adapters.

Use `expression` for the resting face and `state` for what the avatar is doing. With `expression="curious"`, switching from `state="wink"` to `state="idle"` brings back the curious face.

## Appearance

Without props, both components render a 320 × 320 px circle in `ink` with a `neutral` expression.

All adapters accept `undefined` for optional props, even with TypeScript's `exactOptionalPropertyTypes` enabled. For example, `color={theme?.color}` uses the default color when the value is missing. In vanilla JavaScript, `update({ color: undefined })` resets the color. Omitting `color` from an update keeps its current value.

| Prop                 | What it controls                                                                                                  |
| -------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `size`               | Width and height of the SVG in CSS pixels.                                                                        |
| `shape`              | Resting body outline, such as `ghost` or `octopus`.                                                               |
| `color`              | Body color. Use a palette name or a six-digit hex value such as `#3b93f0`.                                        |
| `expression`         | A face preset or a custom `BotExpression` object.                                                                 |
| `className`, `style` | CSS classes and inline styles on the root SVG. Use `class` and `style` in Vue, SolidJS and Svelte.                |
| `ariaLabel`          | Accessible name for the SVG. If the avatar conveys status, describe it in words, such as "Assistant is thinking". |

### Presets

| Prop         | Accepted names                                                                                                                                                        |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shape`      | `circle`, `pebble`, `squircle`, `capsule`, `triangle`, `hexagon`, `cloud`, `droplet`, `square`, `diamond`, `pentagon`, `ghost`, `jellyfish`, `octopus`                |
| `color`      | `ink`, `cream`, `brown`, `red`, `orange`, `amber`, `green`, `turquoise`, `blue`, `purple`, `pink`, `gray`                                                             |
| `expression` | `neutral`, `attentive`, `surprised`, `excited`, `happy`, `laughing`, `angry`, `sad`, `scared`, `wary`, `confused`, `curious`, `proud`, `shy`, `unimpressed`, `sleepy` |

To build a picker, import `SHAPES`, `COLORS`, and `EXPRESSIONS` from the flat entry for your environment. Pass each item's `id` to the corresponding prop. Each color also has a `hex` value.

A custom `BotExpression` defines head orientation (`gaze`), eye spacing (`split`), and the shape of each eye (`eyes`). Give it a string `id` and pass a new object when the face changes.

### Flat colors

On `BloubBot`, `paper` sets the color behind the eyes and affects distant particles. It accepts CSS colors and defaults to `#f9f9f9`. Match it to the background to make the eyes look like cutouts.

See [animation controls](./animations.md) for `state`, `follow`, `paused` and `frozenAt`. [Plush avatars](./plush.md) also accept `character`, `eyeScale`, `transition` and [`assetBase`](./ssr.md#hosting-textures).
