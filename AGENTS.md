# Bloub

Use English throughout the repository, including filenames, code, documentation and UI labels.

## Library

- Support browser and server rendering from `@meowsora/bloub` (vanilla JS), `@meowsora/bloub-react`,
  `@meowsora/bloub-vue`, `@meowsora/bloub-solid`, `@meowsora/bloub-svelte` and their `/plush` entries.
  Flat-only builds must exclude plush code and images.
- Keep React external. Match its version range in `peerDependencies` and `devDependencies`.
- Keep Vue, Solid and Svelte external in their respective adapters. Keep the vanilla package free of framework dependencies.
- Build with `tsconfig.lib.json`. Use `.js` in relative module paths so Node can resolve the compiled files.
- Keep public exports, types and README examples in sync.
- Keep the engine independent of React, the DOM and wall-clock time. Preserve measured constants.
- Keep the React demo and its Vite configuration in `playground/`. Use public IDs as labels.
- Keep shared code independent of plush modules.
- Ship the MIT `LICENSE` and preserve upstream credits and copyright notices.

## Upstream licensing

- [NorbertBodziony/bloub v0.8.0](https://github.com/NorbertBodziony/bloub/tree/37daa9b63205ebbd5fba7008df150f80ba263b05) is the last fully MIT-licensed upstream release.
- Implement later plush improvements independently. Do not import noncommercial code or artwork.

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

## Development

- Use the pnpm version pinned in `package.json`. Install with `pnpm install --frozen-lockfile`.
  Start the playground with `pnpm dev`.
- Choose compatible stable dependencies. Commit `pnpm-lock.yaml` with dependency changes.
- Run `pnpm assets` after changing WebP files or `tools/assets.ts`.
- Run `pnpm verify` after code or configuration changes.
  Use `pnpm test:package` to check each installed package and build flat and plush examples separately.
- Run only `pnpm build` in `prepack`. Verification packs the workspace with lifecycle scripts disabled.
- Exclude build output, tarballs and temporary projects from Git. Publish to npm only on explicit request.

## Git Commit

Write commit messages in English using Conventional Commits.

```text
<type>[optional scope][!]: <description>

[optional body]
```

| Allowed type | Use for                                                    |
| ------------ | ---------------------------------------------------------- |
| `feat`       | New features                                               |
| `fix`        | Bug fixes                                                  |
| `refactor`   | Restructuring code without adding features or fixing bugs  |
| `perf`       | Performance improvements                                   |
| `docs`       | Documentation changes                                      |
| `test`       | Adding, changing or removing tests                         |
| `style`      | Formatting or whitespace changes that preserve behavior    |
| `build`      | Build system or dependency changes                         |
| `chore`      | Maintenance that preserves application behavior            |
| `ci`         | Continuous integration configuration, scripts or workflows |

- Make the subject clear without the diff. Name the affected component or behavior and what changed.
  Avoid vague subjects like `fix issues`.
- Put an optional scope in parentheses. To mark a breaking change, place `!` immediately before `:`,
  as in `refactor(api)!: remove internal helpers from public exports`.
- Use the optional body for context. Use `- ` bullets for multiple items.
- Omit `Co-Authored-By`, AI credits, generated-by notices and all other attribution trailers.

# Git Branch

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
