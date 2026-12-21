# Animation and playback

## Animation states

Set `state` to one animation at a time. The default is `idle`. To return to the resting face after a gesture, change the state back to `idle` or use a [flat animation cycle](#flat-animation-cycles).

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

`BloubBot` uses your `expression` in `idle` and `swirl`. `PlushBot` uses it in `idle` and `thinking`. Other states supply their own faces. In the exported `STATES` array, `baseFace` and `baseBody` indicate whether each flat state uses your expression and shape.

## Motion and still frames

Both components accept these controls. Time values are in seconds.

| Prop           | Effect                                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------------------------ |
| `follow`       | Track a mouse or pen in `idle`. Flat avatars can also follow in `swirl`.                                     |
| `paused`       | Stop advancing the cycle and let transitions settle. Pointer tracking can still move the avatar.             |
| `frozenAt`     | Show a fixed pose at a time within the current state. This stops the clock and skips plush body transitions. |
| `initialPhase` | Start at an offset within the state or cycle. Read once on mount and ignored when `frozenAt` is set.         |
| `fps`          | Limit frames per second. Omit it or pass 0 to follow the display refresh rate.                               |
| `autoPause`    | Pause offscreen or in a hidden tab by default. Set to `false` to keep running.                               |

Use `frozenAt={0}` for the first frame or pass `undefined` to resume live playback. The `POSES` export gives a suggested preview time for each flat state.

```tsx
import { BloubBot, POSES } from '@meowsora/bloub-react'

function WinkPreview({ still }: { still: boolean }) {
  return <BloubBot state="wink" frozenAt={still ? POSES.wink : undefined} size={96} />
}

export { WinkPreview }
```

## Flat animation cycles

Pass `playing` to `BloubBot` to loop the built-in sequence. To choose the order and timing, pass an array of blocks to `cycle`. Each block has a state and a positive duration in seconds, including the transition into that state. Use `makeBlock` for the state's default duration.

```tsx
import { BloubBot, makeBlock } from '@meowsora/bloub-react'

const cycle = [makeBlock('idle'), { state: 'thinking', duration: 3 }, makeBlock('wink')] as const

function LoopingAvatar() {
  return <BloubBot size={96} cycle={cycle} playing />
}

export { LoopingAvatar }
```

`defaultCycle().blocks` returns the built-in blocks in `SEQUENCE` order. You can add `swirl` to a custom cycle.

In React and vanilla JavaScript, pass a new array with new objects for the blocks you edit. Vue, Solid and Svelte also track edits to a reactive block’s `state` and `duration`. Replacing a cycle with identical values preserves playback progress. Editing a later block keeps the selected state.

Changing the active block’s state wraps its elapsed seconds within the new duration. If you also change the avatar’s `state` prop, that prop selects the displayed animation. If you shorten only the duration, the next playback tick carries any excess time into subsequent blocks.

Passing `cycle={[]}` resets progress to zero and displays the selected `state`, which defaults to `idle`. When you supply blocks again, playback starts at the selected `block` or the first block if the index is missing or invalid.

### Playback controls

- Set `playing={false}` to stay on the current block while its animation continues. Use `paused` to let the avatar come to rest.
- Change `block` to jump to a zero-based index. Set `elapsed` to start partway through a block on mount or when playback resumes. Changing `elapsed` alone leaves the current position unchanged.
- Use `onBlockChange`, `onStateChange`, and `onElapsedChange` to display the current block, animation, and elapsed seconds within the block.
- To build a timeline, use `totalDuration(cycle)` for its length, `offsetOf(cycle, index)` for a block's start, and `blockAt(cycle, seconds)` to locate a time. `blockAt` wraps in either direction.

`BloubBot` exposes its root `svg` and two playback methods. Use the instance in vanilla JavaScript, a ref in React, Vue or SolidJS, or `bind:this` in Svelte.

| Method                | Effect                                                                                                     |
| --------------------- | ---------------------------------------------------------------------------------------------------------- |
| `seek(index, offset)` | Move live playback to a block and an optional offset in seconds. The offset defaults to 0.                 |
| `renderAt(seconds)`   | Preview a frame at a time in the cycle without moving the clock. The next live frame replaces the preview. |

When a seek or automatic playback moves to a different block, `onBlockChange` runs first, followed by `onElapsedChange` and `onStateChange`. A seek within the current block reports only the elapsed time and state. Calling `seek()` or `destroy()` synchronously inside a callback stops the remaining notifications for the old block. After unmount or destruction, calls to a saved `seek` or `renderAt` have no effect.

### Custom gaze and rendering

Pass a `gaze` function that maps elapsed seconds to a `Look`. For a full turn, pass the built-in `spinLook` function. Active pointer tracking takes priority over the script.

Use `layer` to replace the body, eyes, particles, and badge with your own SVG content. Orbit paths still pass behind and in front of that content. The layer receives a `BotLayerContext` with `frame()` for geometry, `time()` for the displayed frame, and `clock()` for live playback.

To sample geometry in plain TypeScript, import `BotEngine` from `@meowsora/bloub-core` and call `sample(seconds)`. It returns a `BotFrame` without advancing an internal clock. If a transition continues while playback is paused, call `setPoseTime(elapsed, now)` to restore the pose's elapsed seconds at the current time without restarting the transition.
