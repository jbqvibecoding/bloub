# Animation and playback

Set `state` when the animation follows an event in your app. For example, show `thinking` while a request is pending and return to `idle` when it finishes. To play gestures in a fixed order, give `BloubBot` a [cycle](#flat-animation-cycles).

## Animation states

Both avatars start in `idle`. A gesture stays selected until you choose another state or advance the cycle.

| State                    | Style | What you see                                                                                   |
| ------------------------ | ----- | ---------------------------------------------------------------------------------------------- |
| `idle`                   | Both  | The avatar rests with its selected expression.                                                 |
| `thinking`               | Both  | The flat avatar turns into three pulsing dots. The plush avatar shows the dots above its head. |
| `wink`                   | Both  | One eye closes.                                                                                |
| `wide`                   | Both  | Both eyes open wide.                                                                           |
| `notify`                 | Both  | A blue badge appears.                                                                          |
| `alert`, `exclaim`       | Flat  | The avatar becomes a tilted, shaking exclamation mark or an upright one.                       |
| `sleep`                  | Flat  | The avatar shrinks to a bouncing dot.                                                          |
| `egg`, `hexagon`, `play` | Flat  | The body becomes an egg, a hexagon, or a triangular play button.                               |
| `orbit`, `swirl`         | Flat  | Rings surround a spinning triangle in `orbit` or the selected shape in `swirl`.                |
| `burst`, `comet`         | Flat  | The avatar shrinks and reappears amid particles or comet trails.                               |
| `asleep`                 | Plush | The eyes close and Zs float above the avatar.                                                  |
| `failed`                 | Plush | The avatar shakes its head as it changes to a sad expression.                                  |

The `STATES` array describes each flat animation. Its `baseFace` and `baseBody` flags tell you when the animation uses your selected [expression and shape](./api.md#presets).

## Motion and still frames

Both styles accept these options. Time values are in seconds.

| Prop           | Effect                                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------------------------ |
| `follow`       | Track a mouse or pen in `idle`. Flat avatars can also follow in `swirl`.                                     |
| `paused`       | Stop advancing the cycle and let transitions settle. Pointer tracking can still move the avatar.             |
| `frozenAt`     | Show a fixed pose at a time within the current state. This stops the clock and skips plush body transitions. |
| `initialPhase` | Start at an offset within the state or cycle. Read once on mount and ignored when `frozenAt` is set.         |
| `fps`          | Limit frames per second. Omit it or pass 0 to follow the display refresh rate.                               |
| `autoPause`    | Pause offscreen or in a hidden tab by default. Set to `false` to keep requesting frames.                     |

For a still preview, use `frozenAt`. Zero selects the first frame. `POSES` gives a suggested preview time for each flat state. Pass `undefined` to resume live playback.

```tsx
import { BloubBot, POSES } from '@meowsora/bloub-react'

function WinkPreview({ still }: { still: boolean }) {
  return (
    <BloubBot
      shape="cloud"
      color="#449bee"
      state="wink"
      frozenAt={still ? POSES.wink : undefined}
      size={96}
    />
  )
}

export { WinkPreview }
```

## Flat animation cycles

Set `playing` on `BloubBot` to loop the built-in sequence. For a custom sequence, pass `cycle` an array of blocks. Each block has a state and a positive duration in seconds, including the transition into that state.

This example starts idle, thinks for three seconds, then winks and repeats. `makeBlock` uses the state’s default duration.

```tsx
import { BloubBot, makeBlock } from '@meowsora/bloub-react'

const cycle = [
  makeBlock('idle'),
  {
    state: 'thinking',
    duration: 3,
  },
  makeBlock('wink'),
] as const

function LoopingAvatar() {
  return <BloubBot size={96} cycle={cycle} playing />
}

export { LoopingAvatar }
```

`defaultCycle().blocks` returns the built-in sequence in `SEQUENCE` order. You can include `swirl` in a custom cycle.

### Playback controls

| Goal                                          | Control                                                                                                                   |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Stay on a block while its animation continues | Set `playing` to `false`. Use `paused` to let the motion settle.                                                          |
| Select a block                                | Set `block` to its zero-based index.                                                                                      |
| Start partway through a block                 | Set `elapsed` on mount or when resuming. Changing it alone leaves playback in place.                                      |
| Jump during playback                          | Call `seek(index, offset)`. The offset defaults to zero seconds.                                                          |
| Preview a frame                               | Call `renderAt(seconds)` with a time in the cycle. The clock stays in place and the next live frame replaces the preview. |

Access `svg`, `seek`, and `renderAt` on the vanilla instance, through a ref in React, Vue, or Solid, or through `bind:this` in Svelte. For the sequence above, `seek(1, 0.5)` jumps half a second into `thinking`.

### Select or draw a frozen frame

With `frozenAt` set, `seek()` changes the playback position and sends the usual callbacks. The visible frame stays in place until a redraw. Use `renderAt()` to draw immediately. Its argument is a time in the entire cycle, measured from the start of the first block.

For example, with the built-in cycle and `frozenAt: 1`, these calls select the second block and preview a frame in it.

```ts
bot.seek(1)
bot.renderAt(3.4)
```

The preview shows `thinking`. Playback will resume from the position selected by `seek()`. For a custom cycle, use `offsetOf(cycle, index) + offset` as the preview time.

You can also change the `block` prop to a different block to draw it at the existing `frozenAt` time. In vanilla JavaScript, use `bot.update({ block: 1 })` to move from the first block to the second. Echoing the index already selected by `seek()` leaves the current frame in place.

### Build a timeline

Use `totalDuration(cycle)` for the timeline length, `offsetOf(cycle, index)` for a block’s start, and `blockAt(cycle, seconds)` to find a position. Times wrap in either direction.

When playback or a seek changes blocks, the avatar calls `onBlockChange(index)`, `onElapsedChange(seconds)`, then `onStateChange(state)`. A seek within the same block reports only elapsed time and state. In Vue templates, listen for `@block-change`, `@elapsed-change`, and `@state-change`.

`renderAt()` calls `onStateChange(state)` on the first preview and whenever the preview moves to a different block. Consecutive previews within the same block trigger the callback only once.

A new seek or an unmount inside a callback cancels the remaining notifications for the old position. After unmount, saved playback controls have no effect.

### Edit a cycle

In React and vanilla JavaScript, pass a new array with new objects for the blocks you edit. Vue, Solid, and Svelte also track changes to reactive block fields.

- Replacing the cycle with identical values keeps your position. Editing a later block leaves the selected state in place.
- Changing the active block’s state wraps its elapsed time within the new duration. If you also set a new `state` on the avatar, that prop selects the displayed animation.
- Shortening only the duration carries excess time into the following blocks on the next frame.
- An empty cycle resets progress and displays `state`, which defaults to `idle`. When you add blocks again, playback starts at `block` if valid, or at the first block.

## Custom gaze and rendering

A flat avatar accepts a `gaze` function that maps elapsed seconds to a `Look`. Pass `spinLook` for one full turn. Active pointer tracking takes priority over the script.

Use `layer` to replace the body, eyes, particles, and badge. The orbit paths still pass behind and in front of your artwork.

| Environment                       | How to draw the layer                                                         |
| --------------------------------- | ----------------------------------------------------------------------------- |
| React                             | Return SVG elements from `layer(context)`.                                    |
| Vue                               | Use the [`layer` slot](../packages/vue/README.md#draw-a-custom-layer).        |
| Vanilla JavaScript, Solid, Svelte | Draw into the persistent SVG group in `layer(context, group)` in the browser. |

The `BotLayerContext` provides `frame()` for geometry, `time()` for the displayed frame, and `clock()` for live playback. Use `ink()` for the resolved color and `uid` to give masks and gradients unique IDs. Call `hold(seconds)` to let a transition finish before pausing.

During live playback, each `seek()` requests another frame. Calling it on every draw in `layer` keeps the avatar rendering even when `paused` is `true`. Call `seek()` from an event handler or only when the target position changes.

For a custom renderer, [sample the engine directly](../packages/core/README.md#sample-a-frame). If a transition continues while playback is paused, `setPoseTime(elapsed, now)` restores the pose’s elapsed time without restarting the transition.
