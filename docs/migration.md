# Upgrade a React app from Bloub 2.x to 3.0

The package name `@meowsora/bloub` now belongs to the vanilla JavaScript API. The React components moved to `@meowsora/bloub-react`. Keep your JSX, props, and playback refs as they are.

## 1. Replace the dependency

```sh
npm uninstall @meowsora/bloub
npm install @meowsora/bloub-react@next
```

## 2. Update imports

Change the package name wherever you import components, presets, helpers, or TypeScript types. Keep the `/plush` suffix for textured avatars.

```diff
- import { BloubBot, makeBlock } from '@meowsora/bloub'
- import type { BloubBotRef } from '@meowsora/bloub'
- import { PlushBot } from '@meowsora/bloub/plush'
+ import { BloubBot, makeBlock } from '@meowsora/bloub-react'
+ import type { BloubBotRef } from '@meowsora/bloub-react'
+ import { PlushBot } from '@meowsora/bloub-react/plush'
```

If you use TypeScript’s `exactOptionalPropertyTypes`, you can now pass `undefined` to optional avatar props. When forwarding those props to a component that requires a value for every key present, omit keys whose value is `undefined`.

## 3. Update any texture copy step

If your build copies WebP files for [server-rendered plush characters](./ssr.md#hosting-textures), change the source directory in that step.

```diff
- node_modules/@meowsora/bloub/dist/plush/assets/
+ node_modules/@meowsora/bloub-react/dist/plush/assets/
```

Keep the destination directory and `assetBase` unchanged. If your bundler handles the textures, you can skip this step.

See the [React guide](../packages/react/README.md) for complete examples of both styles.
