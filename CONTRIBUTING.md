# Contributing to Bloub

## Report a bug

Try to reproduce the issue in the [playground](https://bloub.meowsora.com/), then [open an issue](https://github.com/meowsora/bloub/issues). Include the package name, the component and options you used, what you expected, and what happened. For visual issues, a screenshot or short recording and your browser version help others reproduce the behavior.

## Run the playground locally

Use Node.js 26 to match CI and the pnpm version listed in `package.json`. Install dependencies and start the playground from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the URL printed by Vite. The React playground renders both styles side by side. Select an animation to preview it, or select it again to replay it.

## Make a change

- `packages/core/` calculates animation frames and provides the shared player. Keep the engine independent of frameworks, the DOM and the system clock.
- `packages/plush/` contains the textures, presets and transitions. Run `pnpm assets` after changing the WebP files or `tools/assets.ts`.
- `packages/vanilla/`, `packages/react/`, `packages/vue/`, `packages/solid/` and `packages/svelte/` implement the public APIs for each environment.
- `playground/` contains the interactive React demo.
- `agent/` contains the [agent avatar](./agent/README.md), its demo, its icons and the native packages in `agent/native/`. It uses the frame loop of `packages/core/` and is not published. Run `pnpm --filter agent-avatar icons` and `pnpm --filter agent-avatar gallery` after changing how the character looks.
- Component and engine tests live alongside the source. Cross-package tests live in `tests/integration/` and shared test utilities in `tests/helpers/`. Run `pnpm build` to build the workspace in dependency order.

## Test a package

Run `pnpm test:package vue` to build the Vue package and its dependencies, install the tarballs in an isolated project, and check types, server rendering, and both browser bundles. Replace `vue` with `vanilla`, `react`, `solid`, or `svelte` to check another package.

For React, Vue, and Svelte, the same checks run in separate projects with the workspace version and the minimum version declared in the packed adapter’s `peerDependencies`. The React project pairs `react` and `react-dom` at the same version.

Set `BLOUB_BROWSER=1` to exercise the examples in `tests/consumers/` in Chrome. Run `pnpm test:package` without arguments to verify all five consumers and generate the release manifest.

## Document a change

For public API changes, update the types, [main README](./README.md), relevant package READMEs, and [avatar reference](./docs/avatars.md) together. Add a focused regression test for a bug fix.

Describe user-visible changes under `## Unreleased` in the [changelog](./CHANGELOG.md). Compare with the last published release. Include upgrade steps and fixes for issues users could encounter in that release. Leave out issues introduced and fixed during development.

## Licensing

All contributions must be compatible with the [MIT License](./LICENSE). Document the source and license of third-party code and artwork.

## Submit a pull request

Run `pnpm verify` before submitting. It checks formatting, lint, types and tests, then builds the playground and verifies all seven tarballs. Isolated consumers check server rendering and flat and plush bundles. Use `BLOUB_BROWSER=1 pnpm verify` with Chrome installed to exercise the production builds as CI does.

Use [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) and write commit messages in English. In your pull request, describe the behavior that changed and how you verified it. Include a visual comparison for changes to appearance or motion.

## Prepare a release

Set the same version in the root manifest and every publishable package manifest under `packages/`. Move the release notes under a heading that matches that version, such as `## 1.2.0` or `## 1.2.0-rc.1`. Use `###` for subsections. Keep `## Unreleased` at the top for future changes.

Preview the entry with `node tools/release-notes.ts`. After the changes land on `main`, push the matching tag (for example, `v1.2.0`) on the release commit. CI verifies the workspace and publishes the verified tarballs in dependency order. The GitHub Release uses the same notes and links to the full diff.

If publishing stops partway through, rerun the workflow for the same tag. It skips versions with matching integrity and stops on a conflict.
