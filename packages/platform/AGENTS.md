# @rnw-community/platform

React Native/Web platform detection constants, conditional styling helpers, and a cross-platform env-variable getter.

## Package Commands

```bash
bun run test && bun run test:coverage && bun run build && bun run ts
# lint and formatting run from the repository root: bun run lint:fix && bun run format
```

## Architecture

```text
src/
  platform/
    platform.ts       — isWeb, isIOS, isAndroid, isMobile: booleans derived once from react-native's Platform.OS
    platform.mock.ts   — vi.mock('react-native', ...) stub forcing Platform.OS to the sentinel 'no'
  platform-style/
    platform-style.ts  — webStyles, mobileStyles, iosStyles, androidStyles (all built on one internal platformStyles helper)
  get-env/
    get-env.ts         — getEnv(key): reads react-native-config's Config[key] (native/RN target)
    get-env.web.ts      — getEnv(key): reads process.env[`REACT_APP_${key}`] (web target, resolved via the .web.ts suffix)
  index.ts             — re-exports the platform booleans, the 4 style helpers, and getEnv
```

### Key Patterns

- `.web.ts` suffix on `get-env.web.ts` is the Metro/webpack platform-resolution convention: bundlers pick it over
  `get-env.ts` when building for web, so `getEnv` has one call-site contract with two source implementations
- `platformStyles(isPlatform: boolean, style: T): R | object` is **not curried** — it takes both the platform flag and
  the style object as plain arguments and returns `style` if `isPlatform` is true, else `{}`; each exported helper
  (`webStyles`, `mobileStyles`, `iosStyles`, `androidStyles`) is a thin single-arg wrapper that closes over one of the
  imported `is*` booleans
- `platform.mock.ts` sets `Platform.OS` to the non-standard string `'no'` (not `'ios'`/`'android'`/`'web'`), so every
  boolean is `false` by default when a spec imports the mock; specs that need a specific platform then stub the
  exported getter (`vi.spyOn(constants, 'isWeb', 'get').mockReturnValue(true)`), since the module has no setter API
- `getEnv` has no shared implementation between targets: the RN version delegates entirely to `react-native-config`'s
  default export indexed by `key`; the web version indexes `process.env` with a hardcoded `REACT_APP_` prefix
- Specs run through the `vitest-native` plugin (`reactNative({ presets: [] })` in `vitest.config.mts`), which resolves
  React Native's platform files and mocks its native modules

### Publication

`tsconfig.build-esm.json`/`tsconfig.build-cjs.json` exclude `**/*.mock.*` (matching `wdio`'s existing pattern) so
`platform.mock.ts` is type-checked by `bun run ts` but never compiled into `dist/` or shipped in the npm tarball — it is
a test-only fixture for `platform-style.spec.ts`, not a public export.

### Dependencies

- No runtime `dependencies` — this package has none
- Peers: `react` (>=18), `react-native` (>=0.72), `react-native-config` (>=1.4) — all three are also devDependencies
  for local type-checking and the `platform.mock.ts` module mock

### Coverage

Default monorepo threshold: 99.9% on all metrics.
