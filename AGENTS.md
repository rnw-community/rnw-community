# AGENTS.md

This file provides guidance to AI coding agents when working with code in this repository.

## AI Model Requirements

**ALWAYS use the latest and most capable model available.** As of now, that is **Claude Opus 4.7** (`claude-opus-4-7`). Never use older or less capable models for this codebase — the strict type system, high coverage thresholds, and complex decorator patterns require top-tier reasoning.

## Project Overview

TypeScript monorepo with 22 packages providing NestJS, React, React Native, and React Native Web utilities. Uses Bun 1.5.0 (pinned in `packageManager` and `engines.bun`) for install, scripts, formatting, lint, type checks and
unit tests, Turbo for task orchestration, and Lerna for publishing. Lerna, Turbo, Playwright, Vitest (three React
Native packages), Metro and the shipped smoke tests run on Node.

**Node versions.** Development runs on the consumer apps' Node line, pinned in `.nvmrc` (26.13.0) and the root
`engines.node`. The published packages keep `engines.node >=22.0.0`, so `pr.yml`'s `code-quality` job runs twice: on
`.nvmrc`, and on Node 22.x as the consumer-floor leg. Only the Vitest packages run their unit tests on that Node,
because `bun test` runs on Bun's runtime. What proves the other published builds there is `bun run smoke:esm`, which
the 22.x leg runs on the packed tarballs. It loads every package plain Node can load through `require` and `import`
(`platform`, `react-native-collapsible-header`, `react-native-screen-chrome` and `react-native-payments` are resolved
only), and `scripts/smoke-behaviour.mjs` calls into the decorator packages, `lock-decorator`, `shared`, the NestJS
packages and the React Native free modules of `react-native-payments`. `eslint-plugin`, `fast-style`,
`object-field-tree`, `redux-loadable`, `rxjs-errors` and `wdio` are loaded but not called. `package-manager-smoke`
installs packed tarballs on Node 22.x. `vitest-native` needs Node 22.22.3 or later on the 22 line, and the
self-hosted runners' tool cache holds an older 22 release, so the compatibility leg passes `check-latest: true` and
setup-node downloads the newest 22 release. Each leg passes only one of `node-version` and `node-version-file`, and
each exports its Node major as `NODE_LINE`, a Turbo `globalEnv`, so the legs never replay each other's cached
results. Codecov uploads run on the `.nvmrc` leg only. Every other job reads `.nvmrc`. The example app targets keep
their `engines`, because mobile-ci picks the Node line their native builds run on.

## Common Commands

```bash
# Root-level (runs across all packages via Turbo)
bun run build              # Build all packages (dual ESM + CJS output to dist/)
bun run ts                 # Type check all packages
bun run lint               # build, then two `bun lint` passes over packages/*/src
bun run lint:rules         # bun lint --type-aware (native and JS-plugin rules)
bun run lint:typed         # the JavaScript rules that need types (see Lint toolchain)
bun run lint:fix           # both lint passes with --fix
bun run test               # Run all tests
bun run test:coverage      # Run tests with coverage
bun run test:tooling       # Negative type/lint fixtures for the toolchain
bun run format             # bun fmt all files
bun run format:check       # bun fmt check (CI gate)
bun run cpd                # Copy-paste detection
bun run deadcode           # Find unused code (knip)
bun run deps:check         # Lockfile dedupe check, then devDependency and runtime dependency version consistency
bun run assert:pack        # Pack-content gate: llms.txt shipped, no specs/build junk, entry targets present (needs build)
bun run assert:docs        # Root llms.txt/README/AGENTS/CONTRIBUTING/RELEASE/SECURITY: relative links and #anchors resolve

bun run --filter '@rnw-community/docs-site' docs:dev   # Serve package documentation locally
bun run --filter '@rnw-community/docs-site' docs:build # Build the site and check links

# Single package (cd into package first)
cd packages/shared
bun run test               # Run tests for this package only
bun run test --watch       # Watch mode
bun run test:coverage      # Tests with coverage
bun run build              # Build this package only
bun run ts                 # Type check this package only
```

Lint and formatting run from the repository root only (`bun run lint`, `bun run lint:fix`, `bun run format`).

`bun run deps:check` joins two checks: `bun dedupe --check` (the lockfile holds no duplicate that could collapse) and `check-dependency-version-consistency`, a
pinned root devDependency. The consistency check runs in two passes with no per-dependency exemptions:
`deps:check:dev` compares every `devDependencies` range across the workspace, and `deps:check:runtime` compares the
`dependencies`, `optionalDependencies` and `resolutions` ranges, skipping only the `@rnw-community/*` ranges that lerna
manages. Splitting the passes keeps the published runtime ranges, which deliberately span NestJS 11/12 and ioredis 5/6,
apart from the development ranges, which track the newest major. The code-quality job runs it on the `.nvmrc` leg.

## Architecture

### Package Categories

- **shared** — Core utility hub (type guards, helpers, types); many packages depend on it
- **decorators-core** — Framework-agnostic interceptor primitive for building method decorators (foundation for log/histogram/lock)
- **log-decorator, histogram-metric-decorator, lock-decorator** — Universal method decorators built on decorators-core
- **nestjs-\*** — NestJS 11/12 modules (enterprise decorators, rxjs-logger, rxjs-metrics, rxjs-lock, rxjs-redis, typed-config, webpack-swc)
- **rxjs-errors** — RxJS error utilities
- **react-native-payments** — Payment Request API for Apple Pay/Google Pay
- **react-native-payments-example** — private example package: shared `src/` screens plus `apps/bare` (React Native CLI) and `apps/expo` (Expo) app targets
- **docs-site** — private VitePress site rendering each published package's `readme.md` and `docs/` tree, deployed to GitHub Pages by `.github/workflows/docs.yml`
- **react-native-collapsible-header** — Generic slot-based Reanimated header transition with provider-based scroll wiring, snap, overlay mode, and React Compiler precompiled output
- **react-native-collapsible-header-example** — private example package: shared `src/` demo screen plus `apps/bare` and `apps/expo` app targets, its e2e suite lives in the root `e2e/tests/collapsible-header`, and it carries the readme demo-GIF recording flow
- **react-native-screen-chrome** — Safe-area screen structure, progressive edge fades, and compound collapsible chrome
- **react-native-screen-chrome-example** — private example package: `apps/bare` and `apps/expo` app targets; its e2e suites live in the root `e2e/tests/screen-chrome` and `e2e/tests/screen-chrome-harness`
- **platform, fast-style, redux-loadable** — React Native/Web utilities
- **object-field-tree** — Object field combination trees
- **wdio** — WebDriverIO page objects and commands
- **eslint-plugin** — Custom ESLint plugin

### Build Output

All packages publish dual format via `exports` field:

- `dist/esm/` — ES Modules (ES2021)
- `dist/cjs/` — CommonJS (ES2021)
- Type declarations at `dist/esm/index.d.ts`

## How an agent works in this repo

This list links to the sections that define each rule instead of repeating them.

1. **Orient.** The root [`llms.txt`](llms.txt) links to every package's `llms.txt`, `readme.md` and `AGENTS.md`. Read
   the target package's `AGENTS.md` before you edit it.
2. **Plan.** Write a plan in `.plans/` before any multi-step change (see [Planning Convention](#planning-convention)).
3. **Branch from an up-to-date master.** Run `git fetch origin && git switch -c <type>/<topic> origin/master`. Never
   commit directly to `master`.
4. **Reuse before writing.** Look in [`@rnw-community/shared`](#always-use-rnw-communityshared-primitives) for guards,
   types and helpers first. Follow the file organization, comment and test-only-code rules in
   [Code Style & Conventions](#code-style--conventions).
5. **Run the checks that apply to your change:**
    - for every change: `bun run ts && bun run lint && bun run test` ([Pre-commit Checks](#pre-commit-checks))
    - if you changed `package.json`, `exports`, build config or dependencies, also run
      `bun run build && bun run publint && bun run ts:nodenext && bun run smoke:esm`
    - if you changed headings in a package's `readme.md` or its `llms.txt`: `bun run build && bun run assert:pack <package-dir>`
    - if you changed a root doc (`README.md`, `llms.txt`, `AGENTS.md`, …): `bun run assert:docs`
6. **Commit and open the PR.** Use Conventional Commits. The scope is the package directory name, or `deps`/`deps-dev`
   for dependency bumps; changes that only touch the repository root can leave the scope out. The PR title becomes the
   squash commit, and that commit decides the release version bump ([RELEASE.md](RELEASE.md)). Fill in
   [the PR template](.github/PULL_REQUEST_TEMPLATE.md).
7. **Resolve every review thread** using the steps in [PR Review & Merge Policy](#pr-review--merge-policy). The PR cannot
   merge until each thread is resolved.

**Adding a package:** copy the layout of the most similar existing package. React Native libraries build with bob;
Node and NestJS packages use the tsrs dual build. Then register the new package everywhere CI and the docs list
packages:

- `codecov.yml` (a flag and a coverage target)
- a coverage upload step in `.github/workflows/pr.yml`
- `scripts/smoke-esm.mjs` (`scripts/publint.sh` discovers publishable packages on its own)
- the package dropdown in `.github/ISSUE_TEMPLATE/bug_report.yml`
- `knip.json`, if the package needs entry overrides
- the root `llms.txt`, the `README.md` package tables and [Package Categories](#package-categories)

The docs site picks up published packages automatically from the root `llms.txt`. Add one entry under the appropriate
category, following the existing description and `Docs:` link format.

Commitlint reads the allowed scopes from the workspace, so it needs no change.

**Adding a method decorator:** build it on `createInterceptor` from `@rnw-community/decorators-core`. The "Build your own
decorator" section of that package's readme shows how. Follow the rules for
[`experimentalDecorators`](#decorator-factories--experimentaldecorators-only),
[decorators without paren wrapping](#decorator-application--no-paren-wrapping) and
[automatic type narrowing](#automatic-type-narrowing--core-feature).

## Code Style & Conventions

### File Organization (strict: one exported entity per file; folder only to group related siblings)

**One exported entity per file.** Every file exports exactly one public entity. A file that exports two types, an interface + a constant, or multiple helpers MUST be split. Barrel files (`index.ts`) are allowed and re-export only; they are not "multi-export files" in the semantic sense.

**Folder only when there is more than one sibling file for the same entity.** Put source + spec (+ optional `.md`) together in a named folder when grouping makes sense; a single lone file does NOT need its own folder.

When an entity has a `.spec.ts` and/or a focused `.md`, use the folder layout:

```
src/<category>/<entity-name>/<entity-name>.<suffix>.ts
src/<category>/<entity-name>/<entity-name>.spec.ts
src/<category>/<entity-name>/<entity-name>.md         (optional — short, one example)
```

When an entity has **only** a source file (no spec, no `.md`) — e.g., many `.interface.ts` / `.type.ts` / constant files — place it flat at the category level, **without** a surrounding one-file folder:

```
src/interface/execution-context.interface.ts          (good — single file, no folder needed)
src/type/pre-decorator-function.type.ts               (good)
src/interface/execution-context-interface/            (BAD — folder with a single `.interface.ts` inside)
    execution-context.interface.ts
```

Create folders only to group siblings that share an entity (source + spec + md). Never create a folder that wraps a single file with nothing to group it with.

Suffix patterns:

- `.type.ts` for `export type` entities
- `.interface.ts` for `export interface` entities
- `.assert.ts` for runtime validation functions under `src/assert/`
- `.config.ts` for configuration values and resolvers under `src/config/`
- `.hook.ts` for React hooks under `src/hooks/`
- `.context.ts` for React contexts under `src/context/`
- `.ts` for values (functions, constants, classes)
- `.decorator.ts` / `.util.ts` for kind-specific clarity (legacy packages)

### Comments policy — prefer zero comments

**Do NOT write code comments.** Replace explanatory commentary with:

- **Descriptive names** — rename the variable / function / type until the name reveals intent
- **Composition** — extract a small helper with a good name instead of writing a block comment
- **`readme.md`** at the package root — documents what each public export does, with one minimal usage example per entity
- **Per-entity `<entity>.md`** (optional) — a 5–20 line file next to the source with a focused example

Allowed pragma comments only (the scoped public-API TSDoc below is the single other exception):

- `// oxlint-disable-next-line <rule>` / `// eslint-disable-next-line <rule>` — suppressing a specific lint rule with
  good reason, using the directive of the lint pass that owns the rule (see [Lint toolchain](#lint-toolchain--two-bun-lint-passes))
- `/* istanbul ignore <next|else|if> -- <why> */` — **last resort** for truly unreachable branches; PREFER restructuring code to eliminate the dead branch entirely

**Scoped TSDoc on the public API — the one sanctioned documentation comment.** Every EXPORTED public API declaration
(class, method, interface, type, function reachable from a package's `index.ts`) carries a TSDoc block of exactly this
shape, and nothing else may:

- one sentence: what it is and when to reach for it (mirrors the entity doc's "why" line)
- `@see` links only: the entity's canonical doc target and the governing spec (W3C / Apple / Google) where one exists.
  The canonical doc target is resolved in this order: the package's `docs/api/<entity>.md` (once a docs tree exists) →
  the colocated `<entity>.md` → the package `readme.md` section anchor for that export. Every public export always has
  at least the readme anchor, so the rule is always satisfiable.

**Members of exported interfaces** may additionally carry a one-sentence TSDoc line, plus `@defaultValue` when the
consuming code applies a default for an omitted member. Readme tables never reach IDE hovers or published `.d.ts`
readers — the member one-liner is the only documentation surface that does. Same limits as entity-level TSDoc: one
sentence, no `@example`, no prose paragraphs.

Still forbidden everywhere, including on public API: `@example` (examples live in the docs), narrative/multi-paragraph
blocks, `@param`/`@returns` prose that restates the types, TSDoc on non-exported or private declarations, and all other
inline comments per the rules above. Rationale: consumers' IDEs and AI agents read the published `.d.ts` — the
one-liner + `@see` gives them the entry point without duplicating the docs. Enforced by the
`@rnw-community/public-api-tsdoc` rule (`packages/eslint-plugin`), enabled for every `packages/*/src` file in
`typed-lint.config.mjs`: TSDoc is required on exports reachable from a package entry point and reported everywhere else,
including every file of a private package.

No JSDoc usage examples in source. Examples live in the docs tree and per-entity `.md` files.

### Decorator factories — `experimentalDecorators` only

This codebase ships method decorators built on TypeScript's `experimentalDecorators` mode. TC39 stage-3 decorators are NOT supported. The decision is driven by test-runtime ergonomics: the specs and the published builds compile decorators with `experimentalDecorators` and `emitDecoratorMetadata` (`tsconfig.json`), and the NestJS packages inject by that metadata. Consumers must enable `experimentalDecorators: true` in their tsconfig. Decorator factories carry NO `createLegacy*` / `Legacy*` prefix — the `experimentalDecorators` runtime is a package-wide invariant, not a per-factory variant.

### Decorator application — no paren wrapping

Apply decorator factories with plain `@Name(...)`, never `@(Name(...))`. Wrapping in parens is not idiomatic and usually only needed to disambiguate factory-level generic type arguments (`@Log<[string]>(...)`). Since factories in this codebase are designed for inference from annotated callback params (see "Automatic type narrowing" below), explicit factory generics are not required and `@(...)` wrapping must not appear in source or tests.

### Automatic type narrowing — core feature

Every decorator factory in this codebase MUST let TypeScript infer callback parameter types from either the decorated method's signature or from the annotated callback params themselves. Consumers must NOT be forced to spell out factory generics like `@Log<[string, number], string>(...)` just to get typed `productId` / `qty`. Factory call shapes vary by package — documented in each package's readme:

- **Log / HistogramMetric / `nestjs-enterprise`'s `PreDecoratorFunction`**: spread form — `(...args: TArgs) => ...`. Preferred when TS needs to infer TArgs from the callback's own annotated params.
- **Lock factories (`createSequentialLockDecorator`, `createExclusiveLockDecorator`)**: array form — `(args: TArgs) => ...`. Callers access params via `args[0]` or destructure (`([id]) => ...`).
- **Histogram `labels`**: array form — `(args: TArgs) => ...`. Both destructure and indexed access work.

The spread-form example below uses `Log` as the representative:

```ts
@Log(
    (productId: string, qty: number) => `placing order ${productId} qty=${qty}`,
    (receiptId: string, productId: string, qty: number) => `placed ${productId} -> ${receiptId}`
)
async placeOrder(productId: string, qty: number): Promise<string> { ... }
```

Factory generic shape is `<TArgs extends readonly unknown[] = readonly unknown[], TResult = unknown>` with DEFAULT values so string-only hook forms (`@Log('enter')`) do not require generics. `experimentalDecorators` has a known limitation: the method's own signature cannot flow backward into the factory's generic slots. The SOTA workaround is therefore annotated callback params, NOT explicit factory generics. Tests and readmes demonstrate this pattern as the canonical shape.

### Always use `@rnw-community/shared` primitives

The `shared` package exists so the rest of the monorepo does NOT re-invent guards, no-ops, or TS utility types. Before introducing any inline check, no-op function, or ad-hoc helper, scan `shared` first — if a primitive exists there, use it. This is a hard rule, not a suggestion. New packages gain `@rnw-community/shared` as a direct dependency rather than shadowing its surface.

**Type guards — use instead of inline checks:**

- `isDefined(v)` instead of `v !== null && v !== undefined`
- `isPromise(v)` instead of `v instanceof Promise` (also catches thenables and cross-realm promises)
- `isError(v)` instead of `v instanceof Error`
- `isArray(v)` instead of `Array.isArray(v)` when the input type is unknown; keep `Array.isArray` only for function-vs-array unions where the shared guard's intersection-narrow cannot collapse the function side to `never`
- `isNotEmptyArray(v)` / `isEmptyArray(v)`
- `isString(v)` / `isNotEmptyString(v)` / `isEmptyString(v)` instead of `typeof v === 'string'` (+ optional length check)
- `isNumber(v)` / `isPositiveNumber(v)` instead of `typeof v === 'number'`
- `isBoolean(v)`

**Types — import from `shared`, never redefine:**

- `EmptyFn` — `(...args: any[]) => void`; use as the type for no-arg/no-return callbacks, abort-listener cleanup handlers, and placeholder slots
- `AnyFn` — generic function constraint for decorator method type parameters
- `Maybe<T>` — `T | null`
- `ClassType<T>` / `AbstractConstructor<T>` — DI/reflection constructor shapes
- `MethodDecoratorType<K>` — typed method-decorator factory result
- `IsNotEmptyArray<T>` / `ReadonlyIsNotEmptyArray<T>` — tuples asserting at least one element
- `Enum<D>` — enum-like record
- `OnEventFn<T, R>` — single-event callback

**Utilities — prefer over ad-hoc:**

- `emptyFn` — the canonical no-op. Use `.catch(emptyFn)` instead of `.catch(() => void 0)`; initialize `let cleanup: EmptyFn = emptyFn;` instead of `() => void 0`; pass `emptyFn` to any callback slot that deliberately does nothing
- `wait(ms)` — Promise-based sleep; never re-implement with `new Promise(r => setTimeout(r, ms))`
- `getErrorMessage(err, fallback?)` — type-safe `.message` extraction in catch blocks
- `getDefined(value, defaultFn)` — lazy default when `value` is nullish

If a needed primitive does NOT exist in `shared`, extend `shared` rather than creating it locally — that is where all cross-package utility surface lives.

### Never re-export types from other packages

A package MUST NOT re-export (`export type { X } from '@rnw-community/other'`) a type owned by another workspace package. Consumers import the type directly from its origin: `import type { MethodDecoratorType } from '@rnw-community/shared'`, not `from '@rnw-community/decorators-core'`. Re-exports create phantom ownership, bloat bundles with duplicate type graphs, and make refactors ambiguous ("which package owns this?"). The rule is hard: one type, one home, direct imports everywhere.

### Docs location

- `readme.md` at the package root — short summary + badges + per-export section with one usage example
- `<entity>.md` (optional) colocated next to source — 5–20 line file with focused example
- `AGENTS.md` at the package root — agent-facing architecture notes (commands, layout, patterns, dependencies, coverage)
- `llms.txt` at the package root of every publishable package ([llmstxt.org](https://llmstxt.org) format) — H1 with the
  exact package name, a `>` blockquote summary, then link sections: one `## API reference` bullet per export of
  `src/index.ts` pointing at its `readme.md#<anchor>`, plus colocated `<entity>.md` / `AGENTS.md` links. It ships in the
  npm tarball (`"llms.txt"` in `files`; npm always adds `readme.md`), so relative links may only target files inside the
  tarball — anything else (`AGENTS.md`, per-entity `.md` under `src/`, `CHANGELOG.md`, other packages) uses an absolute
  `https://github.com/rnw-community/rnw-community/blob/master/...` URL. Update it whenever an export is added, removed,
  or renamed, or a readme heading changes
- **Pack-content gate** — `bun run assert:pack` (`scripts/assert-pack-contents.mjs`, run in the `pr.yml` code-quality job
  after `bun run publint`, which builds every package first) runs `npm pack --dry-run --json` for each non-private
  package and fails if the tarball is missing `package.json`/`readme.md`/`llms.txt`, ships a spec/test/mock file,
  `__tests__`/fixtures/e2e/coverage directory, `*.tsbuildinfo`, or native build output (`ios/build*`, `android/build*`,
  `.gradle`, `Pods`), lacks any `main`/`module`/`types`/`exports` target, has an object `browser` map naming a file
  the tarball lacks or leaving a shipped `*.web.js` unmapped, or if `llms.txt` has a wrong H1, no
  blockquote, a relative link to a file outside the tarball, or a `readme.md#anchor` with no matching heading. Pass
  package directory names (`bun run assert:pack shared wdio`) to check a subset
- **TSDoc `@see` gate** — `bun run assert:see-anchors` (`scripts/assert-tsdoc-see-anchors.mjs`, run in the `pr.yml`
  code-quality job right after the pack-content gate) scans the non-spec `src` files of every non-private package and
  fails when an `@see` link into this repository (`https://github.com/rnw-community/rnw-community/{blob,tree}/master/...`)
  targets a missing file, or carries a `#anchor` with no matching heading in the target markdown (a directory link
  resolves to its `readme.md`). External spec links are not fetched. Pass package directory names to check a subset

### TypeScript — Strict mode with all strict flags enabled, decorators enabled

**Production compiler and separate compatibility/API compilers, by design:**

- `tsrs` (pinned to `0.25.0-ts7.1.0-beta`) runs the Node/NestJS ESM/CJS JavaScript and declaration builds.
  Package build scripts call this binary directly. The package ships a binary for every supported platform and honours `TSRS_BINARY`, which Turbo forwards
  and hashes, so a custom binary never reuses cached results. React Native packages keep bob's Babel
  module/commonjs targets and pass `../../node_modules/.bin/tsrs` as the `typescript` target's `tsc` option for
  declarations. It ports the TypeScript 7.1 beta compiler to Rust and supports legacy decorator metadata. Keep it
  pinned and compare fresh JavaScript/declaration output and consumer types when upgrading.
- `bun check` (Bun 1.5.0) runs the `ts` and `ts:nodenext` no-emit checks, and `bun lint --type-aware` the typed lint.
  Specs take their `bun:test` types from `bun-types/test`, which adds no `Bun` global, so shipped code that reaches for a
  Bun API fails the type check and the build. `scripts/profile-tooling.py` measures type checks, builds and lint with
  process elapsed time and peak RSS.
- `@typescript/native` (`npm:typescript@7.1.2`) provides the reference `tsc` binary for diagnostics, emit comparison and
  performance tests. Production build scripts use `tsrs`, and check scripts use `bun check`. The consumer package-manager smoke matrix runs both
  `tsrs`, native TypeScript 7 and TypeScript 5.9 against shipped declarations to preserve consumer coverage.
- `typescript` (`npm:@typescript/typescript6@^6`) provides the TypeScript 6.0 **JavaScript API** (and a `tsc6`
  binary) for tools that `import 'typescript'`: the parser and typed JavaScript rules of the lint passes, knip, bob's declaration rewriter.
  TypeScript 7.0 ships no JS API yet and typescript-eslint's peer range stops below 7. A root `overrides` entry
  pins every `typescript` peer in the graph to this shim; `@arethetypeswrong/core` keeps its own pinned compiler.
- Replace the JavaScript API shim only after typescript-eslint and the custom typed rule support the native API
  (typescript-eslint/typescript-eslint#10940). Keep a reference compiler for compatibility and profiling.
- TypeScript 6/7 removed `moduleResolution: "node"` and infer `rootDir` from the tsconfig's own directory: the root
  build tsconfigs set `"rootDir": "${configDir}/src"` so every package keeps emitting `dist/<format>/index.js`.

### Formatting (bun fmt)

- `bun fmt` reads `.oxfmtrc.json`: single quotes, 125 char width, 4-space indent, semicolons required, trailing commas ES5, no parens on
  single arrow params; it also sorts every `package.json` (`sortPackageJson`)
- `bun run format` writes, `bun run format:check` is the CI gate

### Import Order (`sortImports`)

Groups: builtin → external → `@rnw-community/*` → parent → sibling → index → type, alphabetized, newlines between
groups. `bun fmt` applies the order on format, so no lint rule checks it

### Lint Key Rules

- Max function lines: 85 (blank lines/comments excluded)
- Max statements per function: 12
- Max params: 4 (`max-params`)
- Complexity limit: 25
- Enum members: UPPER_CASE or PascalCase
- Class member ordering: fields → constructor → getters → setters → methods (public → protected → private)
- JSX only in `.tsx` files, max depth 4
- Unused vars with `_` prefix are allowed (`argsIgnorePattern: ^_`)
- Every test asserts: `bun-test-preload.ts` calls `expect.hasAssertions()` before each `bun test` case and the shared
  Vitest config sets `expect.requireAssertions`, so a test that runs no assertion fails (no lint rule checks it).
  `expect.assertions(n)` still pins an exact count where a test asserts inside callbacks. `eslint-plugin` is the one
  exception: its `RuleTester` specs assert through `node:assert`, which neither runner counts

### Lint toolchain — two `bun lint` passes

`bun run lint` builds the workspace (so typed rules resolve current declarations), then runs two passes over
`packages/*/src`, the same shape as the consumer apps:

- **`bun run lint:rules`** — `bun lint --type-aware --deny-warnings` with the root `.oxlintrc.json`.
  The four enforced categories and rule exceptions are documented in [Lint rule exceptions](docs/lint-rejected-rules.md). Rules
  run natively wherever oxlint has a native rule that reports the same findings; the rest run as oxlint JS plugins with
  the original ESLint implementation and options, under an alias where oxlint reserves the plugin name:
    - `import-x-js` (`export` and `no-duplicates`, with the TypeScript parser and resolver in `settings`), `react-js`, `n` and `rxjs`
      (`@smarttools/eslint-plugin-rxjs`)
    - The consumer apps' plugins run as JS plugins with the apps' rule selection: `regexp`, `eslint-react`
      (`@eslint-react/eslint-plugin`), `react-effect` (`eslint-plugin-react-you-might-not-need-an-effect`),
      `react-native`, `@react-native`, `slop`, `no-comment-slop`, `@stylistic` and this repo's own `@rnw-community`
      (`no-complex-jsx-logic`); the apps' native `unicorn`, `oxc` and extra `react`/`typescript` rules run natively
    - Skipped from the apps, by design: the `lingui`, Next.js and Effect (`effecttsgo`) rules and the apps' own
      plugins (no translations, Next.js or Effect code here); `jsx-a11y` and the DOM-only `react` rules
      (`button-has-type`, `checked-requires-onchange-or-readonly`, `iframe-missing-sandbox`, `jsx-no-script-url`),
      because the libraries render React Native, not DOM, JSX; `react/todo`; `eslint-react`'s `no-context-provider`,
      `no-use-context` and `no-forward-ref`, which require React 19 APIs while the peers allow `react >=18`;
      `grouped-accessor-pairs`, which contradicts `typescript/member-ordering` (every getter before every setter);
      the native `react/jsx-max-depth`, `import/export` and `import/no-duplicates`, which already run through
      `react-js` and `import-x-js` with the options native rules lack; and `typescript/strict-boolean-expressions`,
      which the typed pass owns
    - Bun runs `typescript/consistent-return`, `typescript/dot-notation` and `typescript/no-invalid-this` in place of the
      core rules of the same name, so configure one name only: an `off` on one silences both
    - One override for `**/*.ts` and `**/*.tsx` holds the common rules, a `**/*.ts` override adds the Node globals and
      the `n`, `node` and `rxjs` rules, and a `**/*.spec.ts`/`**/*.spec.tsx` override adds the native `vitest` and `bun:test` rules (each mostly fires on specs that import from its own runner; suuudokuuu's selection plus
      `consistent-test-it` and `hoisted-apis-on-top`) and the test exceptions, among them `react/no-multi-comp`: a
      spec declares the fixture components that own hooks, props or refs next to the tests that render them. The Jest-only `no-deprecated-functions`,
      `no-jasmine-globals` and `no-export` have no Vitest counterpart. Bun has no `bun:test` version of five rules.
      `vitest/no-import-node-test`, `no-mocks-import` and `prefer-called-exactly-once-with` still fire on `bun:test`
      specs; `hoisted-apis-on-top` and `require-local-test-context-for-concurrent-snapshots` do not
    - Every type-aware rule oxlint supports is listed, as `off` when it is not enforced
    - An override must list the native plugin of every rule it sets (`"plugins": ["promise", "react", "typescript",
      "vitest"]` in the spec override): oxlint silently ignores a setting whose plugin the override does not list, and
      `bun run test:tooling` fails on one
- **`bun run lint:typed`** — `bun lint` with `typed-lint.config.mjs`, a flat config. `bun lint` passes types to a
  JavaScript rule only under a flat config, so the rules that need them live here: nine `rxjs` rules,
  `@rnw-community/public-api-tsdoc` and `@typescript-eslint/strict-boolean-expressions`. The `eslint` package is not involved
    - A JavaScript rule sees the flags, the symbol name and the call signature count of a type and nothing else.
      `lint-rules/rxjs-typed.mjs` supplies the base classes of the rxjs types for the rules that ask for them. A class of
      your own that extends `Observable` or `Subject` needs an entry there
    - The rules cannot see union or intersection members, so they miss `subject?.unsubscribe()` and
      `Subject<T> & Extra`, and `no-async-subscribe` treats every nullable receiver of `.subscribe()` as an Observable
    - Not run: `rxjs/no-unsafe-subject-next`, because `bun check` already rejects `next()` without its value (a tooling
      test proves it), and `@typescript-eslint/no-unsafe-class-instance-assignment`, which needs a full type checker
      and has no native version
- A rule runs in exactly one pass. `lint-rules/enforced-rules.json` lists every enforced rule and its severity per
  file kind across both passes, and the options it runs with, as configured; after an intended rule change, regenerate it with
  `bun scripts/lint-rule-inventory.mjs --write`. `bun run test:tooling` fails if the resolved rules or options differ from it, if a
  rule is active in both passes, if a type-aware oxlint rule has no explicit policy, if any JS plugin, moved native
  rule or typed rule stops reporting on its fixture, or if an unused disable directive is accepted
- Each pass honours only its own directives (`respectEslintDisableDirectives: false`): suppress an oxlint rule with
  `// oxlint-disable-next-line <rule>` using its oxlint name (`typescript/no-explicit-any`, `max-params`,
  `max-statements`, `typescript/member-ordering`), and a rule of the typed pass with
  `// eslint-disable-next-line <rule>` (`@typescript-eslint/strict-boolean-expressions`). Both passes report unused
  directives as errors
- Keep the Bun version and the JS plugins aligned with the consumer apps. After a bump, run `bun run lint` and `bun run test:tooling`
- `typed-lint.config.mjs` loads `@rnw-community/eslint-plugin` from its built `dist`; `bun run lint` builds it, and the
  pre-commit hook runs `bun run lint:plugin:build` first. Run `bun run lint:plugin:build` before invoking the typed pass directly
  (editor integration included) in a fresh checkout
- `scripts/profile-tooling.py` measures type checks, builds and both lint passes with elapsed time and peak RSS. See
  [Tooling performance](docs/tooling-performance.md)

### Commit Messages (Conventional Commits, enforced by commitlint + husky)

Format: `type(scope): description` — scope must be a package name (e.g., `shared`, `react-native-payments`). Header ≤100 chars.

### No AI-tool or bot attribution anywhere

**Never** mention AI tools, review bots, or any assistant by name in:

- source code (no `CODEX-fix`, `// fix per Claude`, describe blocks named after tools, etc.)
- test names / describe blocks (describe sections by behaviour, not by who requested them)
- commit messages (no `Co-Authored-By: Claude …`, no `per review bot X …`)
- PR titles / descriptions (no `addresses CODEX review`, `macroscope flagged`, etc.)
- readme / AGENTS / .md docs

Describe **what changed and why** in code-intrinsic terms. A regression fix is documented by the invariant it restores, not by the reviewer that noticed the bug.

### Testing

- Test files are colocated next to the source they cover: `src/**/<entity>/<entity>.spec.ts`. The consumer apps keep
  their tests under `test/`; this repo keeps the colocated layout every package's docs and `exports` assume
- Two runners. `platform`, `react-native-collapsible-header` and `react-native-screen-chrome` run on **Vitest**: they load
  React Native through the `vitest-native` Vite plugin, and Bun cannot parse React Native's Flow source. Every other
  package runs on **`bun test`** (`bun run test` in the package). Import from the runner the package uses; globals are off
- `bun test` settings live in the root `bunfig.toml`, which each package script names with `--config`, and in
  `bun-test-preload.ts`. Each file runs isolated (`--isolate`); `nestjs-enterprise` also shuffles (`--randomize`)
- **Coverage threshold, `bun test` packages: 100%** of lines and functions, over the files the specs load. Bun reports no
  statement or branch coverage. `lock-decorator` and `react-native-payments`, where every source file must count, run
  `scripts/assert-coverage-files.mjs` after the tests: it fails when a file with runtime code is missing from
  `coverage/lcov.info`. `coveragePathIgnorePatterns` leaves out mocks, `*.web.ts`, other packages and the `wdio`
  wrappers around the WebdriverIO globals that no test loads
- **Coverage threshold, Vitest packages: 99.9%** of statements, branches, functions and lines
  (`get-vitest.config.mts`, at most 4 workers and 2 in CI). `vitest-ignore-generated-coverage-node.mts` drops the
  `typeof X === "undefined" ? Object : X` guard of emitted decorator metadata, and the two React Compiler packages set
  `coverage.ignoreNode` to `vitest-ignore-react-compiler-coverage-node.mts`, which also drops the compiler's
  `$[<number>]` cache-slot checks and writes and its `const $ = _c(<n>)` declarator
- `clearMocks` stays off: specs that need fresh mocks reset them themselves
- A mock that code under test calls with `new` must be a `function` (`vi.fn(function redlockMock() { … })`); arrow
  mocks cannot be constructed. Values a `vi.mock` factory uses eagerly come from `vi.hoisted`
- NestJS integration packages support NestJS 11 and 12 (`^11.1.28 || ^12.0.0` peers) and test against 12. The
  `nestjs-compatibility` PR job re-runs their `ts` + `test:coverage` with root `package.json` `overrides` pinning the
  minimum supported stacks (`@nestjs/*` 11.1.28 + `@nestjs/config` 4.0.4, and 12.0.0 + 12.0.1), then runs
  `bun run smoke:esm --nestjs`, which installs those versions and runs the built packages on the `.nvmrc` Node
- The React Native packages run through the
  [`vitest-native`](https://www.npmjs.com/package/vitest-native) plugin, which resolves React Native's platform files
  and mocks its native modules. The Reanimated packages transform their sources with their own `babel.config.js`
  (`projectBabel: 'always'`), so specs exercise the same React Compiler and worklets output that bob publishes, and
  call Reanimated's `setUpTests()` from `vitest-setup.ts`. Both load the root `vitest-react-native-find-node-handle.mts`
  setup first, which points React Native's lazy `findNodeHandle` export at the renderer implementation
- Mock files matching `*.mock.ts` are excluded from coverage — legacy `wdio` scaffolding only; see the next subsection
- Test the BEHAVIOR, not the comments — behavior is self-documenting when a comment would otherwise be needed

### Test-only code lives inside the spec that needs it — never as a separate file in `src/`

**Do NOT create helpers, fixtures, factories, or any code whose sole consumers are test files** (e.g. `foo.mock.ts` used only by `foo.spec.ts` and `bar.spec.ts`). Inline the fixture directly inside the spec file(s) that use it, even at the cost of duplication across specs.

Rationale:

- A file in `src/` that only specs import still reads as part of the package to reviewers, IDE code-navigation, and anyone browsing the tree. It inflates the perceived public surface even when the build tsconfig excludes it.
- Readers of a spec then have to jump across files to understand what the test's fixture actually does, breaking the "a test should be readable top-to-bottom in one file" property.
- Any documentation written around the fixture (readme, per-entity `.md`, AGENTS layout tree) becomes a source of stale or misleading claims about the package API.
- Deletion or refactoring of the fixture requires coordinated edits across multiple folders rather than a single spec.

**Also:** test-only code must NEVER be exported from the package's `index.ts`, linked from `readme.md`, or described in per-entity `.md` files. If you find yourself documenting it, that is the signal to inline it.

**Exception:** the pre-existing `packages/wdio/src/**/*.mock.ts` scaffolding predates this rule and forms a large, tightly cross-referenced web of fixtures; leave it alone unless a dedicated refactor is in scope. New packages and packages already restructured to this rule must follow it.

## Planning Convention

Always write plans to `.plans/` as `.md` files before executing multi-step changes. Plans are gitignored and serve as working documents for complex tasks.

## React Native library builds — react-native-builder-bob

**Every publishable React Native library package MUST build with `react-native-builder-bob`** (targets
`["module", { esm: true }]` + `["commonjs", { esm: true }]` + `typescript`, output `dist`), not the hand-rolled tsrs
dual-build described below. Bob owns what the dual compiler pipeline reimplements by hand — ESM extension rewriting, per-tree
`package.json` markers, and split declaration trees — and, being Babel-based, it takes `babel-plugin-react-compiler`
(target `'18'`, `panicThreshold: 'all_errors'`) through a `babel.config.bob.js` so published dist ships precompiled
React Compiler output (`react-compiler-runtime` as a runtime dependency). `'worklet'` directives pass through for the
consumer app's worklets plugin. The enforcement gates stay identical: `assert-esm-extensions.mjs` on `dist/module`,
publint + attw, and `smoke:esm` — plus `assert-react-compiler-output.mjs` on both trees for packages that ship
compiler output.
`react-native-collapsible-header` is the reference implementation; `react-native-screen-chrome` ships compiler output
the same way (validated in #759).
Node/NestJS packages (no JSX, no compiler) keep the tsrs pipeline below.

## ESM Modernization Status

The monorepo uses dual ESM + CJS output. Rules:

- `sideEffects: false` (boolean) in every package.json
- Every dual-format package nests `types` **first** under both `import` and `require` in each `exports` block
  (`dist/esm/index.d.ts` for `import`, `dist/cjs/index.d.ts` for `require`). A single shared top-level `types` key
  resolves the wrong module kind for one of the two conditions, which attw reports
- The `build` script of every dual-format package writes `dist/esm/package.json` (`{"type":"module"}`) and
  `dist/cjs/package.json` (`{"type":"commonjs"}`). Package roots carry no `"type"` field, so `babel.config.js` /
  `babel.config.bob.js` stay CommonJS and the Vitest configs use the `.mts` extension (`eslint-plugin` is the exception, see below)
- `moduleResolution: "bundler"` in the root type-check tsconfig (it matches Metro); the ESM build uses
  `"module": "esnext"`, the CJS build `"module": "commonjs"` (TypeScript 6+ removed `node`/`node10` resolution)
- `verbatimModuleSyntax: true` (explicit `import type`), `lib: ["es2021"]` to match the build target
- `node10` resolution is not supported: `bun run publint` runs attw with `--profile node16` (node16/nodenext + bundler),
  and packages declare their Node floor in `engines.node`
- **Invariant: no extensionless relative specifier in published output.** Source stays extensionless
  (`import { x } from './x'`). Lint (`no-restricted-syntax`) rejects a `.js`/`.jsx`/`.mjs`/`.cjs` extension on relative source specifiers
  (`.json` is allowed), because the build adds the extension, so source keeps a single spelling.
  After `build:esm`/`build:cjs`, each `build` script runs `scripts/rewrite-esm-extensions.mjs ./dist/esm`. It appends
  `.js` or `/index.js` to every relative static/dynamic import and export specifier in the emitted `.js` **and**
  `.d.ts` files, resolved against the files on disk, and leaves `require(...)` and bare specifiers alone. Then
  `scripts/assert-esm-extensions.mjs ./dist/esm` re-scans the tree and fails the build on any remaining extensionless
  specifier; this assertion is the enforcement point. Both scripts share `scripts/esm-relative-specifier.mjs`. The CJS
  build needs no rewrite because `require()` tolerates extensionless specifiers. `bun run smoke:esm` (run by the
  `code-quality` job's Node 22.x leg) re-checks the same invariant by importing every packed tarball under real Node ESM
  and CJS
- `bun run ts:nodenext` type-checks `src/` (specs included) with `tsconfig.nodenext-check.json`
  (`module`/`moduleResolution: "nodenext"`, `verbatimModuleSyntax: false`, because without a root `"type"` every
  source file is CommonJS-format under nodenext). It catches nodenext resolution defects such as a wrong `exports`
  subpath. Known gap: it does not catch a spec default-importing a CJS dependency whose `.d.ts` mistypes its default
  export (`import Redis from 'ioredis'`, #536), because that only fires in ESM-format files. Specs never ship, so
  this has no consumer impact
- **`eslint-plugin` ships CommonJS only, by design, not oversight.** Its `src/index.ts` ends in `export = plugin` —
  the shape ESLint's own legacy plugin loader (`@eslint/eslintrc`, string-based `"plugins": ["@rnw-community"]`
  resolution) requires: it `require()`s the module and uses the returned value directly, with no `.default` unwrap.
  Switching to `export default plugin` would satisfy a "real" ESM build but silently break every consumer still on
  legacy `.eslintrc` config. Because `export =` cannot be re-emitted as genuine ESM syntax, the package's own
  `tsconfig.build-esm.json` targets `NodeNext` against a `type`-less source tree so `tsrs` compiles it as CommonJS
  even under `dist/esm/` — both dist trees are byte-equivalent CJS. The package.json reflects this honestly instead of
  papering over it: root-level `"type": "commonjs"` (not per-directory markers, since neither directory is ESM), no
  `"module"` field (there is no real ESM entry to advertise to bundlers), and `bun run publint`'s `attw` invocation for
  this package alone adds `--ignore-rules named-exports` — `attw`'s "TypeScript allows ESM named imports that will
  crash at runtime" finding is exactly the CJS-via-`import`-statement default-interop pattern this package's own
  readme documents as its supported usage (`import rnwcPlugin from '@rnw-community/eslint-plugin'`), never named
  imports of individual properties

## Mobile CI (E2E)

Two workflows, `.github/workflows/ios-e2e.yml` ("iOS E2E") and `.github/workflows/android-e2e.yml` ("Android
E2E"), run the end-to-end suites. Each is a thin caller of the [`rnw-community/mobile-ci`](https://github.com/rnw-community/mobile-ci)
reusable workflow for that platform, pinned to a commit SHA, with one call per platform and `package-manager: bun`. Its
`targets` list covers every example package (payments, collapsible-header and screen-chrome) for both the `bare` and
`expo` app targets. To add an example package, add its targets to both workflows and its tests under `e2e/tests/`.
Planning, building, installing the app, running the suite and uploading the artifacts all happen inside the reusable
workflows.

- **The e2e project:** the tests live in `e2e/` at the repo root, a standalone npm project (its own `package.json` and
  `package-lock.json`, not a workspace member, because mobile-ci's e2e job installs only Node). `e2e/tests/<suite>/<flow>.e2e.ts` holds one test per scenario;
  `e2e/support/<suite>.ts` holds the shared steps and `e2e/support/core.ts` the common helpers. Devices come from
  `@mobile-ci/e2e-simlock` (its `simlockDevices` provider and its `/steps`), which mobile-ci ships and
  installs into `e2e/node_modules` from the workflow's own tag; nothing in this repo copies it. The suites are `payments`, `collapsible-header`, `screen-chrome`,
  `screen-chrome-harness` (the edge-fade harness), `payments-media` (the docs-media Google Pay capture), and the readme
  captures: `screen-chrome-media`, `screen-chrome-example-media`, `collapsible-header-media` and `screen-chrome-playground`.
- **Devices:** every device is leased from the Mac Studio simlock farm (`simlock-url:
  https://simlock.vitaliiyehorov.dev`, secret `SIMLOCK_TOKEN`); no CI host boots a simulator or emulator. The e2e job
  runs on `["self-hosted","linux-portable-2x4"]`. Each target tests on one device and waits
  up to 20 minutes for it in the farm's queue. More `e2e-workers` need `leaseFirst` in `e2e/e2e.config.ts`, or a busy farm
  leaves a target holding one device while it waits for the next. `e2e/e2e.config.ts` defines four targets, all leased under the `rnw-community-e2e` tenant: `ios` (iPhone 17 Pro,
  stills taken by the XCTest runner so they carry no Dynamic Island, like the edge-fade baselines; the payments suite
  leases a full, unslimmed simulator because the Apple Pay sheet needs PassKit), `android` (Galaxy
  Nexus, API 34 `aosp_atd` image, window/transition/animator animations off; the functional suites), `android-gms`
  (Galaxy Nexus, API 35 `google_apis` image with Google Play services, animations off too; the pixel lanes, because ATD returns blank
  screenshots and recordings that never finalize) and `android-pixel` (Pixel 6, the same image with animations on; the
  screen-chrome readme clips).
- **When they run:** on every pull request; on pushes to `master` that touch the payments, collapsible-header or
  screen-chrome packages, `e2e/` or the workflow itself; nightly (iOS at 03:17 UTC, Android at 03:47 UTC); and on manual dispatch.
- **Which suites run:** mobile-ci runs the e2e project once per CI target, and the target name minus a `-bare`/`-expo`
  suffix picks `e2e/tests/<suite>` (`payments-bare` runs `tests/payments`). On a pull request, mobile-ci runs `turbo ls
  --affected` against every target's app package and runs every suite when any of them is affected. A
  documentation-only change (`*.md`, `llms*.txt`, `docs/`) runs no suite, and a change to either workflow or to `e2e/`
  runs every suite. Every other trigger runs every suite.
- **Builds:** the `bare` targets set `buildStrategy: native`, because only an Expo app can be repacked, so they always
  compile. The `expo` targets repack a published base binary with this commit's JavaScript when one exists for their
  native fingerprint, and compile otherwise. A cold native build gets `build-timeout-minutes: 120`.
- **iOS:** builds run on the self-hosted macOS ARM64 runners (their fleet label is in the workflows' `build-runner-labels`) with the pinned Xcode.
- **Android:** builds compile `android-abis: arm64-v8a`, because the farm emulator is arm64.
- **Pinning and results:** every mobile-ci workflow and action is pinned to the commit SHA of a release tag (`# v6.0.0`),
  and each workflow ends with a status job
  that reports a single pass or fail. Both screen-chrome targets gate the result on iOS and Android.
- **iOS native unit check:** `.github/workflows/ios-native.yml` ("iOS Native") is a separate, path-filtered workflow
  (`packages/react-native-payments/ios/**`, `packages/react-native-payments/native-tests/**` and itself), so it is not a
  required check. On a self-hosted macOS runner it runs `sh native-tests/ios/run.sh` and then `--mutations` in that package,
  which build the PassKit network filtering unit for macOS and Mac Catalyst without a simulator or Wallet.
- **Edge-fade harness and docs media:** `pr.yml`'s `edge-fade-ios` and `edge-fade-android` jobs run
  `e2e/tests/screen-chrome-harness` (Android on `android-gms`) and upload the captures in the run's
  `e2e-<platform>-edge-fade--screen-chrome-harness` artifact (the job downloads it through the workflow's
  `e2e-artifact-prefix` output plus the target) under `edge-fade/`. `docs-media.yml`
  records `e2e/tests/payments-media` on `android-gms` and publishes the `docs-media-payments` artifact.
- **Running locally:** `cd e2e && npm ci`, then mobile-ci's `scripts/fetch-e2e-simlock.sh v6.0.0 .` (again after every
  `npm ci`, which wipes it), then set `SIMLOCK_URL`, `SIMLOCK_TOKEN`, `E2E_APP_ID`, `E2E_APP_PATH` (a
  built `.app` or `.apk`) and optionally `E2E_TARGET` (a CI target name, to pick one suite), and run `npx e2e run
  --target ios` (or `android`, `android-gms`). A local run needs a simlock token for the farm.
- **Readme media:** `docs-media.yml` also records every readme demo clip and the screen-chrome
  playground matrix from those capture suites. `docs-media-clips` holds each GIF at its path under `packages/`; the job
  fails on a clip too short to be real, because a recording can come back as a single frame while its test passes.

## PR Review & Merge Policy

**Before merging any PR, read every review comment on it — automated findings AND human/maintainer comments alike**
(every thread, whoever opened it, whatever the current review tooling is) and run this loop for each — it is mandatory
for agents, not optional:

1. **Validate** the finding or question against the actual code — never accept or dismiss it on wording alone.
2. **Valid** → fix it in the same PR (root cause, not suppression) and reply on the thread naming the fixing commit.
3. **Invalid** → reply on the thread with the concrete refutation (evidence: file/line, spec reference, or reproduction).
4. **Maintainer questions get an answer on their thread** with the same evidence standard — including when the answer
   is "already addressed in `<sha>`" or "removed in `<sha>`". A question with no reply blocks the merge exactly like an
   unanswered bot finding.
5. **No silent resolutions** — never mark a thread resolved without a reply naming the fixing commit or the refutation.
6. A thread that is neither fixed nor answered **blocks the merge** — no exceptions without explicit maintainer
   approval, and admin merges are not a bypass. Findings the bot itself marks resolved/outdated are cleared.

## Pre-commit Checks

**IMPORTANT: Always run all checks before committing and pushing:**

```bash
bun run ts && bun run lint && bun run test
```

All three must pass before creating a commit. Do not skip any of these checks.

## Pre-commit Hooks (Husky + lint-staged)

- The root `prepare` script (`husky`) installs the hooks on every `bun install`; `HUSKY=0` skips them, and the
  release workflow sets it so lerna's version commit runs no hooks
- `.husky/pre-commit` builds the ESLint plugin, runs lint-staged, then `bun run ts` (the consumer apps' hook order)
- `.lintstagedrc.js`: staged `packages/*/src` `.ts/.tsx` files get both `bun lint --fix` passes;
  every staged file then goes through `bun fmt`, which also sorts `package.json` files
- Validates commit message format
