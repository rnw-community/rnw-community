# Type checking and lint performance

Type checks run through `bun check`, and lint through two `bun lint` passes: the main one and one for the JavaScript
rules that need types. Node/NestJS JavaScript builds and all declaration emit call
pinned [tsrs](https://github.com/oxc-project/tsrs) directly. React Native libraries retain bob's Babel JavaScript targets
and select tsrs through bob's declaration compiler option. Native TypeScript 7 remains the reference for compatibility and
profiling. The TypeScript 6 JavaScript API shim remains available to the lint plugins, knip and bob.

The measurements below were taken with pnpm, `effect-tsgo` and Oxlint, before the move to Bun; their commands and tool
names are historical. Remeasure with [Reproduce profiling](#reproduce-profiling).

## Node 26, the consumer apps' lint plugins and Vitest

Measured on 2026-12-18 on the same machine under the same load, Node 26.13.0. Development moved to Node 26.13 (Node 22
stays as the CI compatibility leg), the lint configuration gained the consumer apps' plugins and rules, and every
package moved from Jest 29 with Babel to Vitest 5.1 (`vitest-native` for the React Native packages).

| Wall time                                       | Before (Jest, previous rules) | After (Vitest, apps' rules) |
| ----------------------------------------------- | ----------------------------- | --------------------------- |
| `bun run test --force --concurrency=4`          | 193.1 s                       | 19.8 s                      |
| `bun run test:coverage --force --concurrency=4` | not measured                  | 19.9 s                      |
| `bun run lint` (dependencies already built)     | 25.5 s                        | 16.8 s                      |

Vitest transforms TypeScript with Oxc, so the Babel transform of every spec and of the ESM-only `@nestjs/*` modules is
gone; the React Native packages still run their own Babel config so specs exercise the React Compiler output.

## ESLint removed

Since 2026-12-24 both lint passes run on `bun lint`, and the workspace root no longer depends on `eslint`. The sections
below describe earlier states and keep their old script names.

With 28 planted violations in two packages, the typed pass and ESLint reported the same findings at the same positions,
except `no-unsafe-subject-next`, which `bun check` covers. Both ran on the same busy machine:

| Typed rules over `packages/*/src`   | Wall time | CPU time |
| ----------------------------------- | --------- | -------- |
| ESLint, one process per package     | 74.0 s    | 151.5 s  |
| `bun lint -c typed-lint.config.mjs` | 5.0 s     | 9.2 s    |

## Toolchain parity with the consumer apps

Measured on 2026-12-18 on the same Linux x86_64 AMD Ryzen AI 9 HX 470 machine (24 logical CPUs) with a load average
between 5 and 10 from other work. The repository moved to pnpm 12.18.0, tsrs 0.25.0-ts7.1.0-beta, oxfmt 0.76.0 (in
place of Prettier), matching the consumer apps. oxlint selects the `tsrs-lint` binary that `tsrs` installs on its own,
so lint runs without a wrapper.

| Wall time, three runs                            | Before                        | After                  |
| ------------------------------------------------ | ----------------------------- | ---------------------- |
| `turbo run ts --force --only --concurrency=8`    | 2.82 s, 3.40 s, 3.64 s        | 0.90 s, 0.99 s, 1.13 s |
| Full lint, uncached (dependencies already built) | 21.9 s, 18.8 s, 18.6 s        | 13.6 s, 18.7 s, 14.6 s |
| — of which type-aware oxlint with JS plugins     | per package, inside the above | 5.2 s, 6.2 s, 6.0 s    |
| — of which typed ESLint                          | per package, inside the above | 8.4 s, 12.6 s, 8.6 s   |

"Before" is `turbo run lint --force --only --concurrency=8` (per-package oxlint and ESLint). "After" is
`bun run lint:oxlint` followed by `bun run lint:eslint`. A profiler run measured 789 MiB peak RSS for the oxlint pass and
1,826 MiB for ESLint.

ESLint runs one process per package, at most four at a time (`pnpm -r --workspace-concurrency=4 exec eslint src`). A single repo-wide ESLint
process held every package's TypeScript program at once: it peaked at 2.8 GB RSS under Node 22 and aborted with a
heap out-of-memory error on the 8 GB CI runners, where V8's default heap limit is about 2 GB. Measured under Node
22.22.2:

| Typed ESLint pass                                | Wall time | Peak RSS, all processes | Largest process |
| ------------------------------------------------ | --------- | ----------------------- | --------------- |
| One process over `packages/*/src`                | 21.2 s    | 2,844 MB                | 2,841 MB        |
| One process per package, four at a time          | 13.1 s    | 1,498 MB                | 566 MB          |
| Per package, four CPUs and a 2,048 MB heap limit | 20.6 s    | 1,551 MB                | 537 MB          |
| One process, 2,048 MB heap limit                 | aborts    | —                       | 2,278 MB        |

tsrs 0.25 leaves every emitted file byte-identical: a forced rebuild of all packages compared 4,264 `dist` files, and
only one `.tsbuildinfo` version stamp differs. The package now ships a binary for every supported platform, so the
`scripts/typecheck.mjs` launcher and its native-compiler fallback are gone; `TSRS_BINARY` still overrides the binary.

Rule parity was checked on a corpus of all 839 `packages/*/src` files with every disable directive stripped. The old
pipeline reported 211 findings and the new one 193, matching by file, line, rule and severity. The 18 extra findings
were ESLint `no-implicit-globals` reports on TypeScript overload signatures, which only appeared because ESLint parsed
`.ts` files as CommonJS scripts; the rule does not apply to ES modules. Import order moved from the `sort-imports` and
`import-x/order` lint rules to oxfmt's `sortImports`, which applies the same groups on format.

ESLint keeps 13 typed rules because oxlint passes JS plugins no TypeScript program, and those rules fail with
"requires type information": `@rnw-community/public-api-tsdoc`, `strict-boolean-expressions` (the native rule misses
heterogeneous enums), `naming-convention` and ten type-aware `rxjs` rules. `no-unnecessary-condition` now runs
natively.

### Native rules first

70 rules that first ran as JS plugins now run as native oxlint rules: every Jest, promise and React Hooks rule, 29
ESLint core rules (including `id-length`, with `checkGeneric: false` because ESLint never checks type parameters),
`react/require-render-return` and seven typescript-eslint rules (`max-params` and `no-unused-vars` use the native
ESLint rules, which understand TypeScript). That drops `eslint-plugin-jest`, `eslint-plugin-promise` and
`eslint-plugin-react-hooks`. With every disable directive stripped from `packages/*/src`, the native configuration
reports the same findings by file and rule. `max-params` and `max-lines` report on another line of the same function
or file, so four directives moved. `id-length` also checks parameter names in function types and type-literal keys,
which adds four warnings: one spec renames its parameters and one `$` key keeps a directive.

These stay JS plugins:

| Rule                                    | Reason                                                                         |
| --------------------------------------- | ------------------------------------------------------------------------------ |
| `import-x/export`                       | native `import/export` misses duplicate names across `export *` barrels        |
| `import-x/no-duplicates`                | native reports a module once instead of each duplicate import                  |
| `max-statements`                        | native always skips top-level functions; ESLint still checks a file's only one |
| `react/jsx-max-depth`                   | native counts JSX inside `.map()` callbacks one level deeper (two new errors)  |
| `@typescript-eslint/member-ordering`    | no native rule                                                                 |
| 11 other ESLint core, 11 `n`, 3 `react` | no native rule                                                                 |
| 5 untyped `rxjs` rules                  | no native rule                                                                 |

The React Hooks `config` and `gating` rules only validate React Compiler options, which this repository never passes,
so they were dropped. Native `import` rules only run when the `import` plugin is enabled at the root of the
configuration, not in an override.

| Wall time, three runs (load average 4–9)            | Result                 |
| --------------------------------------------------- | ---------------------- |
| `bun run lint:oxlint` with the remaining JS plugins | 4.0 s, 4.1 s, 4.3 s    |
| The same pass with every JS plugin removed          | 0.58 s, 0.59 s, 0.62 s |
| `bun run lint:eslint`                               | 13.9 s, 15.6 s, 15.6 s |

Most of the oxlint time is the fixed cost of the JS plugin runtime: removing any single JS plugin saves at most
0.7 s.

`lint-rules/enforced-rules.json` lists every enforced rule and its severity for `.ts`, `.tsx`, `.spec.ts` and
`.spec.tsx` files across both linters, and `bun run test:tooling` fails when the resolved configuration differs from it.
Against master it differs only by the import-order rules oxfmt replaced, the two dropped React Hooks rules, and the
renamed rules above.

The inventory also records each rule's options as configured. None of the 13 ESLint-owned rules declares
`meta.defaultOptions`, so `calculateConfigForFile` returns their options exactly as `eslint.config.mjs` sets them. A moved rule keeps the master options, but its native implementation can default an
unset option differently. Probe files for each of the 71 rules that moved from ESLint to native oxlint, linted with no
disable directives by master's ESLint and by this oxlint configuration, found two such rules, now configured
explicitly:

| Rule                   | Native default                            | Explicit option                                 |
| ---------------------- | ----------------------------------------- | ----------------------------------------------- |
| `no-unused-vars`       | ignores variables used only as types      | `reportVarsOnlyUsedAsTypes: true`               |
| `prefer-destructuring` | skips declarations with a type annotation | `enforceForDeclarationWithTypeAnnotation: true` |

The remaining probe differences are stricter on the native side (`max-params` also checks abstract method
signatures; `id-length` also checks interface members and function-type parameters) or come from master's ESLint
reporting `no-implicit-globals` on ES module declarations, where the rule does not apply. The JS-plugin rules run
ESLint's own implementations and match master, defaults included.

## tsrs lint backend (oxlint 1.94)

Oxlint 1.92 and later look for a `tsrs-lint` binary before `tsgolint`. The pinned `tsrs` package ships it, so type-aware lint
runs on tsrs with no configuration change. pnpm still installs `oxlint-tsgolint` as oxlint's optional peer;
`OXLINT_TSGOLINT_PATH=node_modules/.bin/tsgolint` selects it to compare the backends. Oxlint, its migrator and the
ESLint handoff plugin move together to **1.94.0**, and tsrs to **7.1.0-beta.tsrs2**, whose lint fast preset is on by
default.

Measured on 2026-11-18 on the Linux x86_64 AMD Ryzen AI 9 HX 470 machine used for the measurements below, with
oxlint 1.94.0, tsrs 7.1.0-beta.tsrs2 and tsgolint 7.0.2007. Other work kept the load average between 11 and 16 on 24
logical CPUs, so treat the ratios as more reliable than the absolute times.

| Type-aware oxlint (824 files, 213 rules)       |   tsgolint |       tsrs | Speedup |
| ---------------------------------------------- | ---------: | ---------: | ------: |
| Root pass, median of 5 interleaved runs        |     4.06 s |     0.98 s |    4.1× |
| Root pass, largest peak RSS                    | 776.00 MiB | 390.00 MiB |         |
| Package stage, sum of package medians (3 runs) |   11.612 s |    6.812 s |    1.7× |
| Package stage, largest individual peak RSS     | 382.89 MiB | 141.70 MiB |         |

The package stage is the native half of `bun run lint`, measured with `profile-tooling.py native`. Its per-process
startup does not shrink, so it gains less than the single root pass. Both backends report the same five diagnostics
with byte-identical JSON. Oxlint 1.94 now registers `no-unsafe-enum-assignment`, so the generator moves it from
ESLint to oxlint, and a tooling fixture checks that both report it at the same position.

Rebuilding every package with the new tsrs leaves all `.d.ts` files byte-identical. In JavaScript, one ESM file loses
an empty named import (`import Redlock, {} from 'redlock'` becomes `import Redlock from 'redlock'`), with the same
runtime behaviour. Source maps drop an empty `"sourceRoot"` field, and seven of them shift one segment's mapping.

## Full build migration and automation coverage

The complete migration updates oxlint, its migrator and the ESLint handoff plugin together to **1.89.0**.
`sort-imports`, `no-lonely-if` and `no-div-regex` now run natively after diagnostic-position parity tests.

| Compiler emit (42 build configurations) | TypeScript 7 |       tsrs |
| --------------------------------------- | -----------: | ---------: |
| Sum of configuration median times       |      4.057 s |    2.844 s |
| Largest individual peak RSS             |   299.12 MiB | 134.83 MiB |

Three interleaved runs per configuration show **1.43× faster compiler work** and **55% lower peak RSS**. These measure
Node/NestJS ESM/CJS emit and the two bob declaration configurations; Babel JavaScript compilation is excluded.
Both compilers succeed in all configurations. Fresh output comparisons cover 3,400 generated files: JavaScript is
byte-identical, with declaration differences limited to two payments web constructors preserving existing type
aliases rather than inlining them, plus a few declaration maps. Bidirectional assignments between both declaration
forms pass with TypeScript 5.9 and tsrs. Default-emit fixtures also verify legacy decorator metadata and source maps.

| Automation                                                                                       | Compiler and lint coverage                                                                             |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| [PR quality and compatibility](../.github/workflows/pr.yml)                                      | Native builds, type checks, NodeNext and typed lint; NestJS/Reanimated matrix inherits package scripts |
| Packaged consumers (npm, yarn, pnpm, bun)                                                        | TypeScript 5.9, native TypeScript 7 and tsrs check shipped declarations                                |
| [Release](../.github/workflows/release.yml)                                                      | Native builds plus type, lint and tooling regressions before coverage/publishing                       |
| [Android E2E](../.github/workflows/android-e2e.yml), [iOS E2E](../.github/workflows/ios-e2e.yml) | Package builds inherit tsrs; bob retains Babel for React Native JavaScript                             |
| [Documentation media](../.github/workflows/docs-media.yml) and PR web/edge-fade builds           | Existing package build commands inherit tsrs                                                           |
| [VitePress documentation](../.github/workflows/docs.yml)                                         | VitePress handles its own site build; there is no standalone TypeScript compiler command to replace    |
| Local hooks                                                                                      | Staged files use typed oxlint on tsrs, the typed ESLint rules and oxfmt                                |

The older TypeScript consumer leg and attw's own compiler remain deliberate compatibility references.

## Remaining ESLint compatibility

Full oxlint JS-plugin migration was exercised against the custom public-API documentation rule. It fails because
its TypeScript program and ESTree-to-TypeScript maps are unavailable. The [official JS-plugin API support](https://oxc.rs/docs/guide/usage/linter/js-plugins.html#api-support)
excludes type-aware plugins. Removing ESLint would drop required checks.

`no-unnecessary-condition` and `prefer-const` have observed multi-line diagnostic
position differences affecting disable directives; `id-length` additionally reports TypeScript type parameters.
Those rules retain their validated ESLint ownership. The rule generator also retains other documented parity and
plugin exceptions; unsupported checks are never silently disabled.

## Type-aware rule audit

First verified on 2026-10-25 against the [oxlint releases](https://github.com/oxc-project/oxc/releases) and
[tsgolint 7.0.2005 release](https://github.com/oxc-project/tsgolint/releases/tag/v7.0.2005), then re-run on
2026-11-18 for oxlint 1.94.0 and [tsrs 7.1.0-beta.tsrs2](https://github.com/oxc-project/tsrs/releases/tag/v7.1.0-beta.tsrs2),
whose `tsrs-lint` implements all 61 rules of tsgolint 7.0.2007 according to the
[announcement](https://oxc.rs/blog/2026-11-17-faster-type-aware-linting-with-tsrs). Upstream documentation headline counts
vary between the [type-aware guide](https://oxc.rs/docs/guide/usage/linter/type-aware.html) and the
[backend implementation inventory](https://github.com/oxc-project/tsgolint#implemented-rules); they are not counts
of enabled repository rules.

The installed public handoff catalog exposes 61 typed counterparts, including nursery entries for audit purposes.
Production TS and TSX now enable **51 built-in typed policies: 48 native and three ESLint**, plus the custom typed
public-API documentation rule. Existing `.spec.ts` exceptions reduce those files to 48 built-in policies (45 native);
`.spec.tsx` retains the production configuration. This audit preserves those existing differences.

Eleven additional policies are enabled beyond `strictTypeChecked`:

| Rule                             | Purpose                                                                                | Owner  |
| -------------------------------- | -------------------------------------------------------------------------------------- | ------ |
| `switch-exhaustiveness-check`    | Require every union member even with a default branch                                  | Native |
| `require-array-sort-compare`     | Require comparators for numeric/object arrays; ordinary string sorting remains allowed | Native |
| `strict-boolean-expressions`     | Reject ambiguous nullable, unknown and heterogeneous-enum conditions                   | ESLint |
| `consistent-type-exports`        | Mark type-only exports explicitly                                                      | Native |
| `no-unnecessary-qualifier`       | Remove redundant namespace qualification                                               | Native |
| `prefer-find`                    | Avoid allocating a filtered array just to select its first item                        | Native |
| `prefer-includes`                | Use membership operations instead of index sentinels                                   | Native |
| `prefer-nullish-coalescing`      | Make nullish defaults explicit                                                         | Native |
| `prefer-readonly`                | Mark private members that are not reassigned as readonly                               | Native |
| `prefer-regexp-exec`             | Use direct non-global regular-expression execution                                     | Native |
| `prefer-string-starts-ends-with` | Use explicit prefix/suffix operations                                                  | Native |

[Exhaustiveness](https://oxc.rs/docs/guide/usage/linter/rules/typescript/switch-exhaustiveness-check) keeps defensive
`default` branches allowed but sets `considerDefaultExhaustiveForUnions: false`.
[Sort comparison](https://oxc.rs/docs/guide/usage/linter/rules/typescript/require-array-sort-compare) explicitly keeps
`ignoreStringArrays: true`. All eleven policies produce no new repository diagnostics. Negative fixtures test each
policy and ownership, and positive fixtures retain exhaustive switches and intentional string sorting.

`strict-boolean-expressions` stays in ESLint after reproducing a native gap for non-nullable heterogeneous enums
and their boolean unions. The other ESLint typed owners remain `no-unnecessary-condition` (diagnostic positions) and `naming-convention`.
`no-unsafe-enum-assignment` moved to oxlint once oxlint 1.94 registered it.

Recent `no-generated-empty-object-type` and `no-useless-default-assignment` rules were already enabled and native.
`await-thenable` defaults reject mixed and entirely synchronous arrays passed to promise aggregators in both engines.
The newly documented [allowMixedPromiseArrays option](https://typescript-eslint.io/rules/await-thenable/#allowmixedpromisearrays)
is rejected by both installed configuration schemas, so it is intentionally not configured. A negative fixture
locks in the mixed-promise check that works today.

Six available policies remain deliberate opt-outs. `no-unsafe-type-assertion` and `strict-void-return` are now
enforced as errors and `no-deprecated` as a warning, after the consumer-app lint adoption fixed their findings at the
root. Shadow runs cover sources and specs; finding counts are not claims that every occurrence is a bug:

| Policy                              | Shadow findings | Reason                                                                         |
| ----------------------------------- | --------------: | ------------------------------------------------------------------------------ |
| `prefer-readonly-parameter-types`   |             691 | Would change mutable contracts and test fixtures across the libraries          |
| `no-meaningless-void-operator`      |              71 | Explicit void operations are an established cleanup/fire-and-forget convention |
| `promise-function-async`            |              58 | Direct promise forwarding is intentional                                       |
| `require-await`                     |              42 | Uniform async contracts and promise-shaped test callbacks remain valid         |
| `non-nullable-type-assertion-style` |               6 | Prefers non-null assertions that the existing strict policy forbids            |
| `prefer-optional-chain`             |               1 | Nursery implementation; retained as a separate parity/style adoption           |

The two remaining catalog counterparts use the existing core `consistent-return` and `dot-notation` policies.
No rule is silently dropped to increase native counts.

Config generation now checks every typed counterpart exposed by the installed public handoff catalog whose matching
installed typescript-eslint metadata marks it as type-aware. Each needs a resolved policy or an explicit core-rule
alternative. Upgrades adding an unclassified counterpart fail `lint:oxlint:check`. This guard does not discover
native-only rules absent from that metadata; upstream release review remains necessary. Nursery discovery here
does not enable nursery checks at runtime.

The tooling regression tests cover the new policies, enum fallback, mixed promise arrays and catalog guard.
The original eight warnings remain unchanged. Three interleaved runs on `eslint-plugin`, `react-native-payments`
and `react-native-screen-chrome` measured combined ESLint/native work of 9.288 s before and 8.696 s after these
policies, with largest individual RSS 830.39 MiB and 818.88 MiB respectively. This small sample shows no measured
regression; it is not a whole-workspace speedup claim. The full-workspace lint measurement below predates this audit.

## Initial check-only measurements

Measured on 2026-10-25 against baseline `774e92df`, Linux x86_64, AMD Ryzen AI 9 HX 470 (24 logical CPUs), Node 24,
pnpm 11.22.0, native TypeScript 7.0.2, tsrs 0.18.0-ts7.1.0-dev.20260929, oxlint 1.88.0 and tsgolint 7.0.2005.

Each package runs serially with three interleaved repetitions. Times below sum each package's median elapsed time;
they include compiler launch overhead and exclude installation, builds and Turbo. Memory is the largest OS-reported
peak resident set of an individual process across those runs, not the sum of concurrent processes. In particular,
concurrent oxlint and tsgolint RSS is not aggregated; these figures do not measure total native-stage memory. Filesystem caches
are warm; “cold” means compiler incremental state is disabled. Builds and tests do not run concurrently with measurements.

| Type checks (25 packages)        | TypeScript 7 |       tsrs | Speedup |
| -------------------------------- | -----------: | ---------: | ------: |
| Cold compiler state              |      4.596 s |    2.909 s |   1.58× |
| Warm unchanged incremental state |      2.237 s |    1.867 s |   1.20× |
| Largest cold peak RSS            |   337.21 MiB | 194.12 MiB |         |
| Largest warm peak RSS            |   155.22 MiB | 200.05 MiB |         |

Both compilers pass all 25 projects in every measured run. The incremental comparison primes each compiler's own
build-info file before measuring; their caches never share a path. Warm unchanged checks improve less and tsrs's
largest warm memory peak is higher. These measurements do not predict CI concurrency or a particular edited-file workload.

## Updated lint comparison (oxlint 1.89)

| Serial lint work                    |          Before migration |                  Updated migration |
| ----------------------------------- | ------------------------: | ---------------------------------: |
| Sum of package ESLint medians       |                  50.892 s |                           47.092 s |
| Native lint stage                   | 0.081 s (one syntax pass) | 5.975 s (typed checks per package) |
| Combined serial work                |                  50.973 s |                           53.068 s |
| Largest individual process peak RSS |              1,034.42 MiB |                         885.99 MiB |

Three interleaved runs per package still show about **4.1% more serial lint work**. Full native lint migration was
attempted and compatible rules were transferred; required ESLint program construction and the retained typed rules
limit the savings. A native process per package adds work. Per-package execution preserves affected-task caching
and keeps package-local commands complete. These sums do not measure Turbo's parallel wall time.
The standalone root typed oxlint pass measured 1.927 s, but requires every package's dependencies built.

The baseline and migrated pipelines both report the same eight existing warnings by file, rule, severity and line:
three naming warnings, four type-parameter warnings and one nested-promise warning. No library source changes
silence diagnostics. The tooling regression tests cover invalid inputs, default emit, decorator metadata,
newly migrated syntax-rule positions and rules with divergent behavior or ownership aliases.

## Run the checks

```sh
bun install --frozen-lockfile
bun run build
bun run ts
bun run ts:nodenext
bun run lint
bun run test:tooling
bun run format:check
bun run deps:check
```

`bun run lint` builds the workspace, then runs `bun run lint:rules` (type-aware `bun lint` with the JS plugins) and
`bun run lint:typed` (the JavaScript rules that need types) over `packages/*/src`. Lint has no per-package
Turbo task. CI builds once and calls the two passes directly.

`bun run deps:check` runs `bun dedupe --check`, then `check-dependency-version-consistency` twice: once
over `devDependencies`, and once over `dependencies`, `optionalDependencies` and `resolutions` with only the
`@rnw-community/*` ranges skipped. No dependency is exempt, so the published multi-major ranges are only compared with
other runtime ranges.

`bun run test:tooling` builds the workspace, then checks invalid assignments, emit with decorator metadata, the
`TSRS_BINARY` Turbo hash, the enforced rule inventory, an explicit policy for every type-aware oxlint rule, native
typed diagnostics, a fixture for every JS plugin (one rule each, plus the import-x cross-file checks) and for the native
rules that replaced plugin rules, a fixture for each of the 11 rules of the typed pass, single ownership of every rule and
unused disable directives in both passes.

The pinned tsrs release provides binaries for Linux x64/ARM64 (GNU and musl), macOS ARM64/x64 and Windows x64/ARM64.
Build scripts call `tsrs` directly. Turbo's `globalEnv` forwards and hashes `TSRS_BINARY`, so a custom binary never
reuses cached results. Published packages remain platform-neutral. The consumer smoke matrix checks TypeScript 5.9,
native TypeScript 7 and tsrs independently; the smoke fixture takes its compiler versions from the root manifest.

## Reproduce profiling

The profiler requires Python 3.9+ and Linux or macOS for `wait4` peak-RSS accounting. Run these commands without
concurrent builds or tests:

```sh
python3 scripts/profile-tooling.py build --output .plans/build-profile
python3 scripts/profile-tooling.py types --output .plans/types-profile
python3 scripts/profile-tooling.py types --incremental --output .plans/types-warm-profile
python3 scripts/profile-tooling.py lint --output .plans/lint-profile
```

Each output directory contains per-process logs and `results.json`, including exit codes, elapsed time and peak RSS.
A failing measured command makes the profiler fail. The lint summary adds the medians of both `bun lint` passes for the full
lint stage. Use `python3 scripts/profile-tooling.py native --output .plans/native-profile` to remeasure only the `bun lint`
pass. Turbo cache hits are excluded deliberately; use `bun run ts:force` to exercise orchestration separately.

To compare a rule-ownership change, copy the current `typed-lint.config.mjs` to `typed-lint-before.config.mjs` first (it must stay
in the repository root, because it imports `./lint-rules`). After the change run this, then delete the copy:

```sh
python3 scripts/profile-tooling.py lint \
  --reference-typed-config typed-lint-before.config.mjs \
  --output .plans/lint-comparison
```

Inspect diagnostic logs as well as timing, especially for rules moving between passes.

For compiler phase profiling:

```sh
bunx --no-install tsrs -p packages/react-native-payments/tsconfig.json --noEmit --incremental false --extendedDiagnostics
bunx --no-install tsc -p packages/react-native-payments/tsconfig.json --noEmit --incremental false --extendedDiagnostics
```

## Upgrade checks

Keep tsrs pinned. Before upgrading it, compare diagnostics against the existing compiler,
run negative fixtures, NodeNext checks and `bun run test:tooling`, and repeat the benchmarks. Compare JavaScript,
declarations and source maps, then exercise both older and native consumers before accepting compiler emit changes.
