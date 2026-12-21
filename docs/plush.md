# Plush avatars

## Plush characters and transitions

On `PlushBot`, a `character` supplies the artwork and default face, overriding `shape` and `color`. You can still set `expression`. See the [component licenses](../LICENSE) for plush usage terms.

| Prop         | Options                                                                                                                                         |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `character`  | `nexo`, `vita`, `cloe`, `malu`, `yoshi`, `fred`. Omit it to customize the body.                                                                 |
| `eyeScale`   | Override [automatic sizing](#small-plush-avatars) with a multiplier for eye size and spacing.                                                   |
| `transition` | Animation when changing the character, shape, or color. Choose `flip` (default), `pop`, `warp`, or `dissolve`. Use `cut` to skip the animation. |

The current textured avatar stays visible until the replacement body and eyes are ready. If a texture fails to load, select another avatar and switch back to retry. When the first tint fails, a flat silhouette follows the requested shape and color until a texture loads.

Only `warp` uses WebGL 2. If WebGL initialization fails, the avatar switches without animating.

The plush entry exports `PLUSH_CHARACTERS` with each preset's details. `PLUSH_SHAPES`, `PLUSH_TRANSITIONS`, and `PLUSH_STATES` are arrays of IDs.

## Small plush avatars

Pass the display width in CSS pixels as `size`. For example, `<PlushBot shape="ghost" size={24} />` widens the default eyes by 22%. Resizing with CSS alone leaves the proportions unchanged.

In `idle` and `thinking`, `PlushBot` widens both eyes and adds a little height without changing their spacing. This applies only to tinted shapes with two narrow eyes. Character presets and custom `BotExpression` objects keep their proportions.

| Display width         | Extra eye width |
| --------------------- | --------------: |
| Up to 20 px           |             34% |
| Over 20 through 32 px |             22% |
| Over 32 through 70 px |             15% |
| Over 70 px or omitted |              0% |

Set `eyeScale` to override automatic sizing. Use `1` for the original proportions, `1.2` to increase eye size and spacing by 20%, or `0` to hide the eyes.

For a server-rendered character, [host the textures](./ssr.md#hosting-textures) and set `assetBase`. See [animation states](./animations.md#animation-states) for the motions supported by each style.
