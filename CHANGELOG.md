# Changelog

## Unreleased

### Agent avatar

- The repository now includes an [avatar for personal agents](./agent/README.md) with ten states, such as listening, working and asking for approval. Use it on the web or through the packages for macOS, Windows, iOS, Android, Electron, React Native and Flutter. Build it from the repository, because it is not published to npm.
- The agent avatar comes in 12 [shapes](./agent/README.md#shapes-and-materials), such as a cloud, a ghost or an octopus, and in 6 materials: fur, plush, curls, velvet, clay and jelly. Combine them freely with any color. The icon command redraws the app, menu bar and tray icons in the same look.
- `artStyle` redraws the agent avatar in one of 91 [art styles](./agent/README.md#art-styles). 80 of them are known from games and crafts, such as country pixels, a rubber hose cartoon or white test panels, and 11 are general techniques, such as voxels or watercolor. Every package includes a searchable list with pictures, so people can choose one in the settings of your app.
- People can [draw their own agent avatar](./agent/README.md#draw-your-own). Every package includes a drawing pad that turns a few lines into a body with all states, materials and art styles. People can press and pull it like clay, add stickers and letters, and save it as a picture or a short film. The `doodle` option shows the drawing everywhere else, and the icon command turns it into app and tray icons.

### Framework compatibility

- `@meowsora/bloub-react` now accepts React `^19.0.0` (previously `^19.3.1`). React 19.2 apps can keep their existing versions of `react` and `react-dom`.
- `@meowsora/bloub-svelte` now accepts Svelte `^5.46.4` (previously `^5.63.0`).

### Rendering fixes

- Plush avatars wait for the body and the visible eye textures together, including when waking up or restoring hidden eyes. Hosted static SVGs show a vector pose while the required images load.
- Hosted static SVGs hide the placeholder once the textures load, so its color no longer shows through Vita’s translucent fur.
- Plush eye slices now overlap at their inner edges to prevent seams on tilted eyes. Mounted avatars adjust the overlap when CSS resizes the SVG, including frozen previews.
- Animated plush eyes reuse their last texture layout while the gaze moves. Sleeping avatars skip open-eye layout.
- Avatars tracking the pointer at the same frame rate now measure their positions together before drawing.
- The playground fits both previews to the narrower panel and shows the requested and displayed sizes. It adjusts background contrast for light and dark colors and uses the new optional `onTextureStatus` callback to restore the last working selection and offer a retry for presets and custom shapes.
- Selecting another plush character mid-transition starts the new effect from the visible character as soon as its textures are ready. Interrupted warp and dissolve effects keep the character with the larger share of the blend.
- Rapid color changes share one tint in progress even during initial loading. The latest color stays visible on the flat placeholder, and cached colors bypass pending encodes.

### Playback fixes

- Frozen redraws now use the active playback state even when the `state` option is unchanged. While frozen, `seek()` selects a playback position and sends callbacks. Use [`renderAt()`](./docs/animations.md#select-or-draw-a-frozen-frame) to draw a preview immediately.
- Frozen frames and `renderAt()` previews now preserve expression changes made inside `gaze`. When a script removes itself, the avatar returns to its natural gaze.
- Paused avatars now show the new pose when a `gaze` script replaces itself or a `layer` calls `seek()` on the last frame. To avoid continuous redraws, call `seek()` only when the target position changes.
- In React and Vue, passing zero or a negative duration to `hold()` from a custom layer no longer restarts rendering after the avatar pauses.
- After you turn `follow` back on or unfreeze the avatar, pointer tracking resumes on the next pointer movement.

## 3.0.0-rc.2

All seven Bloub packages now use npm trusted publishing through GitHub Actions. The code, TypeScript declarations, and artwork are unchanged from [RC1](https://github.com/meowsora/bloub/releases/tag/v3.0.0-rc.1).

## 3.0.0-rc.1

Bloub now supports vanilla JavaScript, React, Vue, Solid, and Svelte. Each package includes flat and plush avatars, TypeScript definitions, and server rendering.

Install the release candidate with `npm install @meowsora/bloub@next` for vanilla JavaScript or `npm install @meowsora/bloub-react@next` for React. Use the `next` tag for the other frameworks as well.

### Breaking change for React

`@meowsora/bloub` now provides the vanilla JavaScript API. In React apps, replace it with `@meowsora/bloub-react` and update both import paths. Component names, props, and ref methods stay the same.

```diff
- import { BloubBot } from '@meowsora/bloub'
- import { PlushBot } from '@meowsora/bloub/plush'
+ import { BloubBot } from '@meowsora/bloub-react'
+ import { PlushBot } from '@meowsora/bloub-react/plush'
```

For projects that copy WebP files during the build, change the source directory to `node_modules/@meowsora/bloub-react/dist/plush/assets/`. See the [React migration guide](https://github.com/meowsora/bloub/blob/main/docs/migration.md) for the full upgrade steps.

### New ways to use Bloub

- Mount avatars in vanilla JavaScript with `new BloubBot({ target })` or `new PlushBot({ target })`. Browser modules let you use Bloub directly in HTML and initialize flat avatars with `data-bloub`.
- Control playback with Vue template refs in `@meowsora/bloub-vue`, Solid ref callbacks in `@meowsora/bloub-solid`, or Svelte’s `bind:this` in `@meowsora/bloub-svelte`.
- Use the new `@meowsora/bloub-core` package to sample animation frames without installing a UI framework.

### Playback fixes since 2.0.2

- Pending frames and timers no longer restart the animation loop after the last avatar unmounts.
- A backward frame timestamp no longer rewinds playback or produces a negative elapsed time at the start of a block.

## 2.0.2

### License

Restored MIT licensing for the entire package, including `PlushBot` and its textures.

## 2.0.1

Bloub now builds with TypeScript 7.1.2. The JavaScript, type declarations, and avatar textures are unchanged from 2.0.0.

## 2.0.0

### License change for plush avatars

The React API is unchanged. If you use `PlushBot`, review the [license scope](https://github.com/meowsora/bloub/blob/v2.0.0/LICENSE) before upgrading.

New contributions to `@meowsora/bloub/plush` use [PolyForm Noncommercial 1.0.0](https://github.com/meowsora/bloub/blob/v2.0.0/LICENSE-PLUSH.md). The flat entry and shared engine remain under MIT. Earlier MIT grants still cover releases through 1.0.0, including the original textures.

### Appearance

- On custom shapes, `PlushBot` widens narrow eyes when `size` is 70 px or less. Set `eyeScale={1}` to keep their original size.
- The neutral gaze on custom shapes shifts closer to the center.
- Tinted fur has deeper shadows and less haze around the edges.

## 1.0.0

The first stable React release includes `BloubBot` for flat avatars and `PlushBot` for textured avatars.

- Both components round SVG values to prevent hydration mismatches in particles and eyes.
- `PlushBot` skips eye textures when a custom eye rounds to zero width or height.
