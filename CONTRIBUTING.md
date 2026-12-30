# Contributing

**Working on your first pull request?** Learn how from the free series
[How to Contribute to an Open Source Project on GitHub](https://egghead.io/series/how-to-contribute-to-an-open-source-project-on-github).

## Setup

Requirements: Node.js 26.13+ (pinned in [.nvmrc](.nvmrc); the published packages still support Node 22+) and
Bun 1.5.0, pinned through `packageManager` in [package.json](package.json). Bun installs, runs the scripts, formats,
lints, type checks and runs most tests; Lerna, ESLint, Turbo, Playwright, Vitest and Metro run on Node.

```bash
git clone https://github.com/rnw-community/rnw-community.git
cd rnw-community
bun install
bun run build
```

`bun install` also activates the Husky git hooks through the root `prepare` script: the pre-commit hook runs
lint-staged and `bun run ts`, and the commit-msg hook runs commitlint. Set `HUSKY=0` to skip installing them.

## Commands

Root commands run across every package through Turbo:

```bash
bun run build          # dual ESM + CJS build into each package's dist/
bun run ts             # tsrs type check
bun run lint           # type-aware bun lint + the rules that need types (bun run lint:fix to auto-fix)
bun run format         # bun fmt (bun run format:check is the CI gate)
bun run test:tooling   # native compiler/linter regression checks
bun run test           # bun test or Vitest (bun run test:coverage for the coverage gate)
bun run ts:nodenext    # type check under nodenext resolution
bun run publint        # publint + @arethetypeswrong/cli on built packages
bun run smoke:esm      # pack every publishable package, then load and call it on Node under ESM and CommonJS
bun run assert:docs    # check relative links and anchors in the root docs and llms.txt
bun run deadcode       # knip
bun run deps:check     # lockfile dedupe check + dev and runtime dependency version consistency
bun run cpd            # copy-paste detection
```

Build, type check and test scripts also exist per package: `cd packages/<name> && bun run test --watch`. Lint and
formatting run from the root only. Build once after installing so workspace types resolve.

Type checks run on `bun check` and type-aware lint on `bun lint`. Builds and declaration emit call the
pinned `tsrs` binary directly. React Native libraries retain bob for Babel builds.
Native TypeScript 7 remains a reference compiler, and CI checks shipped types independently with TypeScript 5.9, TypeScript 7 and tsrs. The TypeScript 6 JavaScript API
shim remains for ESLint, knip and bob. See [Tooling performance](docs/tooling-performance.md) for benchmark commands,
measurements and compiler upgrade checks.

## Where things live

- [packages/](packages) — one directory per package; each has a `readme.md` (public API, one example per export) and an
  `AGENTS.md` (layout, patterns, dependencies, coverage).
- [AGENTS.md](AGENTS.md) — the repository conventions: one exported entity per file, zero-comments policy,
  `@rnw-community/shared` primitives, decorator patterns, ESM build invariants.
- [llms.txt](llms.txt) — index of every package for tools and agents.
- [RELEASE.md](RELEASE.md) — how versions and npm releases are produced.
- [SECURITY.md](SECURITY.md) — supported versions and private vulnerability reporting.

## Before opening a pull request

1. `bun run format:check && bun run ts && bun run lint` and the tests you changed pass (what to run beyond that: [Pre-commit Checks](AGENTS.md#pre-commit-checks)). CI runs the whole suites of the affected packages, and coverage stays at the gate (100% of lines and functions for the `bun test` packages, 99.9%
   of every metric for the three React Native UI packages that run on Vitest).
2. In CI, packaging changes also pass `bun run build`, `bun run publint`, `bun run ts:nodenext`, and `bun run smoke:esm`; dependency
   changes also pass `bun run deps:check`.
3. New or changed public exports are documented in the package `readme.md`.
4. Commits and the PR title follow [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/):
   `type(scope): description`, where the scope is a package directory name (or `deps` / `deps-dev`) and the header is
   at most 100 characters. Commitlint enforces this through a Husky hook; the PR title becomes the squash commit that
   drives the release version bump.
5. No AI-tool or review-bot names in code, tests, docs, commit messages, or PR descriptions.

Every review thread must be answered — with a fixing commit or a concrete refutation — before merge; see
[PR Review & Merge Policy](AGENTS.md#pr-review--merge-policy). Report vulnerabilities privately as described in
[SECURITY.md](SECURITY.md), never in a public issue.
