# Changelog

## Unreleased

### React migration

The main package now targets vanilla JavaScript. Install `@meowsora/bloub-react` and update both React imports. Prop names, refs and playback methods are unchanged.

```tsx
import { BloubBot } from '@meowsora/bloub-react'
import { PlushBot } from '@meowsora/bloub-react/plush'
```

If you copy WebP files for server rendering, update the source directory to `node_modules/@meowsora/bloub-react/dist/plush/assets/`.

### New environments

- Mount flat and plush avatars with `new BloubBot({ target })` and `new PlushBot({ target })`. Use `update()` for changes, `destroy()` for cleanup and the static `renderToString()` methods for server rendering.
- Use `createAvatars()` to initialize elements marked with `data-bloub`. The package includes browser modules for sites without a bundler.
- Added support for Vue `^3.5.2` through `@meowsora/bloub-vue` and `@meowsora/bloub-vue/plush`, including server rendering, playback controls and the `layer` slot.
- Added SolidJS 2 components in `@meowsora/bloub-solid` and `@meowsora/bloub-solid/plush` with reactive props, server rendering and playback refs.
- Added Svelte 5.63 support in `@meowsora/bloub-svelte` and `@meowsora/bloub-svelte/plush`, including server rendering and `bind:this` playback controls.
- All adapters share the same animation engine and texture playback through a pnpm workspace.

### Playback

`renderAt()` keeps the preview when a parent applies the state from `onStateChange`, even after a re-render. Without a listener, changing `state` shows the new pose at `frozenAt`.

- If a frame timestamp moves backward, playback holds steady and resumes from the latest timestamp.
- Changing the active block’s state wraps elapsed time within its new duration, even when playback resumes in the same update. An explicit `state` change in that update selects the displayed animation.
- A paused avatar clears the previous `renderAt()` preview when an edit selects the live state again.
- A seek, new preview or unmount inside `gaze` cancels the interrupted frame and its remaining notifications.
- Echoing a selected state or freezing a frame during a seek preserves its elapsed and state notifications.
- Unmounting during the first elapsed callback cancels the remaining state notification. Svelte ignores playback controls even when removed before its mount effect runs.
- SolidJS and Svelte skip playback and initial notifications when the first `layer` callback unmounts the avatar.
- Switching to a sleeping character or revealing hidden eyes during sleep shows closed eyes without loading open-eye textures.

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
