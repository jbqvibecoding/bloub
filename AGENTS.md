# Bloub

Use English for filenames, code, documentation, UI labels and Git messages.

## Package boundaries

- `packages/core/src/engine/` samples animation frames. Keep it independent of frameworks,
  the DOM and the system clock. Preserve measured constants.
- `packages/core/src/runtime/` owns playback, scheduling and shared SVG rendering.
  `packages/core/src/dom/` mounts and patches SVG nodes. Neither may depend on plush code.
- `packages/plush/` owns character data, WebP sources, tinting, transitions and texture loading.
  Each adapter ships its own `dist/plush/assets/`. Flat bundles must contain no plush code or images.
- `@meowsora/bloub` is vanilla JavaScript. React, Vue, Solid and Svelte use the
  `-react`, `-vue`, `-solid` and `-svelte` packages. Support browser and server rendering for
  the flat entry and `/plush` in each package.
- Keep framework dependencies external and vanilla framework-free. Develop against
  current releases, but do not raise a peer range just to match. Test the minimum before changing it.
  Keep framework lifecycle and reactivity in the adapters.
- React and Vue render native nodes. Solid and Svelte retain the root SVG across hydration
  and delegate its children to the DOM renderer. Vanilla owns the SVG it appends.
- Keep the React demo and Vite configuration in `playground/`. Use public IDs as labels.

## Public API and types

- Keep entry points, declarations, README examples and the [reference](./docs/avatars.md) in sync.
  Describe user-visible changes under `## Unreleased` in [CHANGELOG.md](./CHANGELOG.md).
- Check the installed declarations when changing props, events, refs or exports. Keep required
  fields required. In vanilla updates an omitted field keeps its value and `undefined` resets it.
- Export shared internals only where another module needs them. Review the adapter re-exports
  before adding to a shared entry. Check declaration output before removing a type export.
- Build with `tsconfig.lib.json`. Use `.js` for relative imports between compiled modules.

## Code style

Apply these rules to new and changed code, tests, templates and examples. Leave unrelated code alone.

- Start with imports, then types and interfaces, then implementation. Use `import type` for types.
- Declare members locally. End with explicit `export { ... }` followed by `export type { ... }`.
  Adapters may re-export a complete shared API with `export *` from a curated entry point.
  Use `export default name` only when tooling requires it.
- Document public declarations with JSDoc. Include units, defaults and examples where useful.
  Use `//` for internal notes.
- Prefer named functions for components and helpers. Use arrows for inline callbacks, lexical `this`
  or type narrowing.
- Always use braces and multiline bodies for `if`, `else` and loops, even for one statement.
- Leave exactly one blank line between functions, including methods and nested functions.
  Keep leading comments directly above their functions.
- Separate multiline declarations and distinct steps with one blank line. Group related short declarations.
- Write one configuration property per line. Expand nested objects even with one property.

## Development and verification

- Use Node.js 26 and the pnpm version in `package.json`. Run `pnpm install --frozen-lockfile`
  at the root. Start the playground with `pnpm dev`.
- Choose compatible stable dependencies and commit `pnpm-lock.yaml` with dependency changes.
  The Vue consumer has a separate compiler for `vue-tsc`. Verify its templates before changing that setup.
- Run `pnpm assets` after editing WebP files or `tools/assets.ts`.
- Add focused regression tests beside the code that owns the behavior. Cover shared playback
  once in core or plush. Test framework-specific behavior in its adapter. Use `tests/integration/`
  for cross-package comparisons and `tests/consumers/` for installed packages.
- Run `pnpm verify` after code or configuration changes. With Chrome installed, use
  `BLOUB_BROWSER=1 pnpm verify` to include CI's browser interactions.
  For a focused check, run `pnpm test:package vue` or replace `vue` with another adapter name.
- Keep build output, tarballs and temporary projects out of Git. Run only `pnpm build` in
  `prepack`. The full package check builds once, packs with scripts disabled and records the
  verified tarballs. Publish only on explicit request. See [release steps](./CONTRIBUTING.md#prepare-a-release).

## Licensing

Ship the MIT `LICENSE` and preserve upstream credits and copyright notices.
[NorbertBodziony/bloub v0.8.0](https://github.com/NorbertBodziony/bloub/tree/37daa9b63205ebbd5fba7008df150f80ba263b05)
is the last fully MIT-licensed upstream release. Implement later plush improvements independently.
Do not import noncommercial code or artwork.

## Git Branch

Use the following branch naming format:

```text
<type>/<short-description>
```

Allowed types:

- `feat`: Introduces a new feature to the codebase.
- `fix`: Patches a bug in the codebase.
- `refactor`: Refactors code without fixing a bug or adding a feature.
- `perf`: Improves code performance.
- `docs`: Changes documentation.
- `test`: Adds, removes, or modifies tests.
- `style`: Changes code style without affecting its meaning, such as formatting or whitespace.
- `build`: Changes the build system, dependencies, or external dependencies.
- `chore`: Performs maintenance tasks that do not modify application behavior.
- `ci`: Changes continuous integration configuration, scripts, or workflows.

Requirements:

- Write branch names in English.
- Format the short description in lowercase kebab-case.
- Keep the short description concise and specific.

## Git Commit

Use Conventional Commits:

```text
<type>[optional scope][!]: <description>

[optional body]
```

Allowed types:

- `feat`: Introduces a new feature to the codebase.
- `fix`: Patches a bug in the codebase.
- `refactor`: Refactors code without fixing a bug or adding a feature.
- `perf`: Improves code performance.
- `docs`: Changes documentation.
- `test`: Adds, removes, or modifies tests.
- `style`: Changes code style without affecting its meaning, such as formatting or whitespace.
- `build`: Changes the build system, dependencies, or external dependencies.
- `chore`: Performs maintenance tasks that do not modify application behavior.
- `ci`: Changes continuous integration configuration, scripts, or workflows.

Requirements:

- Write commit messages in English.
- The optional `!` indicates a breaking change and must appear immediately before `:`.
- The commit body is optional and may provide additional context about the changes. Use `- ` bullets for multiple items.
- Do not add `Co-Authored-By`, AI attribution, generated-by notices, or other attribution trailers.
