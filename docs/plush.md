# Plush avatars

Import `PlushBot` from your [package’s `/plush` entry](./avatars.md#imports). Choose a character for a ready-made face and body, or combine a shape and a color to tint a texture.

## Plush characters and transitions

The six character IDs are `nexo`, `vita`, `cloe`, `malu`, `yoshi`, and `fred`. A character supplies the artwork and default face, taking precedence over `shape` and `color`. You can still set `expression`.

The first avatar below uses a character. The second uses the octopus from the README.

```tsx
import { PlushBot } from '@meowsora/bloub-react/plush'

function PlushExamples() {
  return (
    <>
      <PlushBot character="nexo" size={96} />
      <PlushBot shape="octopus" color="#17b49a" expression="confused" size={96} />
    </>
  )
}

export { PlushExamples }
```

Change `character`, `shape`, or `color` to trigger a transition. When switching from a character to a custom shape, clear `character` in the same update.

| `transition` | Effect                                                                                           |
| ------------ | ------------------------------------------------------------------------------------------------ |
| `flip`       | Flip to the new body. This is the default.                                                       |
| `pop`        | Shrink the current body and pop the new one into view.                                           |
| `dissolve`   | Fade between the two bodies.                                                                     |
| `warp`       | Morph one texture into the other with WebGL 2. If initialization fails, the change is immediate. |
| `cut`        | Switch as soon as the new textures are ready.                                                    |

If you change the target during a transition, the visible character stays in place while the new textures load. For `warp` and `dissolve`, the player keeps the original character until the blend reaches 50%, then keeps the destination. The next transition starts from that character and skips the superseded target.

The `/plush` entry exports `PLUSH_CHARACTERS` with each preset’s details. `PLUSH_SHAPES`, `PLUSH_TRANSITIONS`, and `PLUSH_STATES` list the supported IDs.

## Small plush avatars

Pass the display width in CSS pixels as `size`. For example, `<PlushBot shape="ghost" size={24} />` widens the default eyes by 22%. CSS resizing alone leaves their proportions unchanged. In browsers with `ResizeObserver`, mounted avatars adjust eye texture overlap to the displayed size, even when frozen.

In `idle` and `thinking`, a tinted shape with two narrow eyes gains extra eye width and a little height. Eye spacing stays the same. Character presets and custom `BotExpression` objects keep their original proportions.

| Display width         | Extra eye width |
| --------------------- | --------------: |
| Up to 20 px           |             34% |
| Over 20 through 32 px |             22% |
| Over 32 through 70 px |             15% |
| Over 70 px or omitted |              0% |

Set `eyeScale` to override automatic sizing. Use `1` for the original proportions, `1.2` to increase eye size and spacing by 20%, or `0` to hide the eyes.

## Texture loading

The current avatar stays visible until the replacement body and eyes are ready. If a texture fails to load, select another avatar and switch back to retry. If the first tint fails, a flat silhouette shows the requested shape and color until a texture loads.

Use `onTextureStatus` to show loading or retry controls. It reports changes to `'loading'`, `'ready'` or `'error'` for the requested body and visible eyes. Readiness means the transition can begin. Optional decorations and prefetched orientations do not block it.

For a character that appears in the initial HTML, [host the textures](./ssr.md#hosting-textures) and pass `assetBase`. For motion controls and supported states, see [animation and playback](./animations.md).
