# Contributing

**Working on your first pull request?** Learn how from the free series
[How to Contribute to an Open Source Project on GitHub](https://egghead.io/series/how-to-contribute-to-an-open-source-project-on-github).

## Setup

Requirements: Node.js 26.13+ for development (pinned in [.nvmrc](.nvmrc); the published packages still support
Node 22+) and pnpm 12 (pinned through `packageManager` in [package.json](package.json)). Node 25 and later no longer
ship corepack, so install pnpm directly, for example with `npm install --global pnpm@12`; pnpm then switches to the
pinned `packageManager` version on its own.

```bash
git clone https://github.com/rnw-community/rnw-community.git
cd rnw-community
pnpm install
pnpm build
```

`pnpm install` also activates the Husky git hooks through the root `prepare` script: the pre-commit hook runs
lint-staged and `pnpm ts`, and the commit-msg hook runs commitlint. Set `HUSKY=0` to skip installing them.

## Commands

Root commands run across every package through Turbo:

```bash
pnpm build          # dual ESM + CJS build into each package's dist/
pnpm ts             # tsrs type check
pnpm lint           # type-aware oxlint on tsrs + the typed ESLint rules (pnpm lint:fix to auto-fix)
pnpm format         # oxfmt (pnpm format:check is the CI gate)
pnpm test:tooling   # native compiler/linter regression checks
pnpm test           # Vitest (pnpm test:coverage for the 99.9% coverage gate)
pnpm ts:nodenext    # type check under nodenext resolution
pnpm publint        # publint + @arethetypeswrong/cli on built packages
pnpm smoke:esm      # pack and import every publishable package under ESM and CommonJS
pnpm assert:docs    # check relative links and anchors in the root docs and llms.txt
pnpm deadcode       # knip
pnpm deps:check     # lockfile dedupe check + dev and runtime dependency version consistency
pnpm cpd            # copy-paste detection
```

Build, type check and test scripts also exist per package: `cd packages/<name> && pnpm exec vitest` (watch mode). Lint and
formatting run from the root only. Build once after installing so workspace types resolve.

Type checks and type-aware lint run through `effect-tsgo`, which bundles its own `tsrs`. Builds and declaration emit call
the pinned `tsrs` binary directly. React Native libraries retain bob for Babel builds.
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

1. `pnpm ts && pnpm lint && pnpm test` pass, and coverage stays at the 99.9% threshold.
2. Packaging changes also pass `pnpm build`, `pnpm publint`, `pnpm ts:nodenext`, and `pnpm smoke:esm`; dependency
   changes also pass `pnpm deps:check`.
3. New or changed public exports are documented in the package `readme.md`.
4. Commits and the PR title follow [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/):
   `type(scope): description`, where the scope is a package directory name (or `deps` / `deps-dev`) and the header is
   at most 100 characters. Commitlint enforces this through a Husky hook; the PR title becomes the squash commit that
   drives the release version bump.
5. No AI-tool or review-bot names in code, tests, docs, commit messages, or PR descriptions.

Every review thread must be answered — with a fixing commit or a concrete refutation — before merge; see
[PR Review & Merge Policy](AGENTS.md#pr-review--merge-policy). Report vulnerabilities privately as described in
[SECURITY.md](SECURITY.md), never in a public issue.
