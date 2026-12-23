# Lint rule exceptions

Oxlint enforces `correctness`, `suspicious`, `pedantic` and `perf`. The other categories are opt-in. The audit on 2026-12-22 used Oxlint 1.98.0 with the tsrs 7.1.0 backend across 859 source and spec files. Counts are from that run, before fixes. The rules now run on `bun lint` (Bun 1.5.0), which reads the same `.oxlintrc.json`; a `vitest/*` entry below also covers its `bun:test/*` version.

## Off across the source tree

| Rule                                          | Hits | Reason                                                                                                                      |
| --------------------------------------------- | ---: | --------------------------------------------------------------------------------------------------------------------------- |
| `import/max-dependencies`                     |   21 | Providers, package entry points and test fixtures legitimately assemble more than ten modules.                              |
| `import/no-mutable-exports`                   |    1 | The WDIO web platform shim exposes a mutable binding. Changing it to `const` changes the emitted declaration.               |
| `import/no-named-as-default-member`           |    1 | The Reanimated default object supports `createAnimatedComponent` alongside its named export.                                |
| `import/no-unassigned-import`                 |    2 | The WDIO mocks import module setup for its side effects.                                                                    |
| `no-throw-literal`                            |    2 | `typescript/only-throw-error` covers production. The log decorator fixtures deliberately throw primitive values.            |
| `oxc/no-map-spread`                           |    1 | The example app copies each shipping option before adding fields, preserving its input objects.                             |
| `require-await`                               |   96 | Promise-shaped interfaces and mocks deliberately return or throw without adding an `await`.                                 |
| `typescript/ban-types`                        |    9 | NestJS and TypeORM helpers use `Function` for framework and reflection contracts. Narrowing it would change accepted types. |
| `typescript/parameter-properties`             |   21 | The default preference rewrites constructors and changes emitted class code and declarations.                               |
| `typescript/prefer-reduce-type-parameter`     |    0 | Its autofix turns a `[] as const` initial value into invalid syntax.                                                        |
| `prefer-object-has-own`                       |    0 | `Object.hasOwn` is outside the configured ES2021 library.                                                                   |
| `unicorn/prefer-structured-clone`             |    0 | `structuredClone` is outside the configured library and missing in React Native.                                            |
| `unicorn/prefer-top-level-await`              |    0 | The CommonJS builds cannot use top-level `await`.                                                                           |
| `unicorn/prefer-import-meta-properties`       |    0 | The CommonJS builds cannot use `import.meta`.                                                                               |
| `unicorn/prefer-blob-reading-methods`         |    0 | React Native's `Blob` has no `text()` or `arrayBuffer()`.                                                                   |
| `unicorn/prefer-event-target`                 |    0 | React Native has no `EventTarget`, and the ES2021 library does not type it.                                                 |
| `no-implied-eval`                             |    0 | `typescript/no-implied-eval` covers it.                                                                                     |
| `prefer-promise-reject-errors`                |    0 | `typescript/prefer-promise-reject-errors` covers it.                                                                        |
| `react/checked-requires-onchange-or-readonly` |    0 | DOM only. The libraries render React Native JSX.                                                                            |
| `react/iframe-missing-sandbox`                |    0 | DOM only.                                                                                                                   |
| `react/jsx-no-script-url`                     |    0 | DOM only.                                                                                                                   |
| `react/void-dom-elements-no-children`         |    0 | DOM only.                                                                                                                   |
| `unicorn/custom-error-definition`             |   11 | Several subclasses intentionally inherit a public `Error.name` from their base.                                             |
| `unicorn/new-for-builtins`                    |    1 | `Object` deliberately coerces a slot-like value to an object for inspection.                                                |
| `unicorn/no-array-callback-reference`         |   23 | Direct callbacks preserve the identity and narrowing of shared guards and normalizers.                                      |
| `unicorn/no-array-reverse`                    |    2 | `toReversed` requires ES2023 and changes whether the array is mutated.                                                      |
| `unicorn/no-array-sort`                       |    5 | `toSorted` requires ES2023. Existing callers sort fresh local arrays.                                                       |
| `unicorn/no-object-as-default-parameter`      |    2 | The public swipe helper constructs fresh default offsets for each call.                                                     |
| `unicorn/no-static-only-class`                |    1 | The decorator fixture exercises a class target with static members.                                                         |
| `unicorn/no-useless-undefined`                |   46 | Explicit `undefined` values exercise missing values and document positions in decorator calls and mock expectations.        |
| `unicorn/prefer-array-find`                   |    1 | The TSDoc lookup takes the last non-pragma comment. `find` returns the first.                                               |
| `unicorn/prefer-at`                           |    9 | `.at()` is outside the configured ES2021 library.                                                                           |
| `unicorn/prefer-number-coercion`              |    3 | `Number`, `parseFloat` and `parseInt` accept different strings in the payment example and font parser.                      |
| `unicorn/prefer-type-error`                   |    1 | The motion assertion's error class is observable by callers.                                                                |

## Scoped exceptions

| Rule                                             | Where                                    | Hits | Reason                                                                                                                         |
| ------------------------------------------------ | ---------------------------------------- | ---: | ------------------------------------------------------------------------------------------------------------------------------ |
| `react/button-has-type`                          | React override                           |    0 | The libraries render React Native JSX.                                                                                         |
| `react/exhaustive-effect-dependencies`           | React override                           |    1 | The edge-fade demo resets its temporal scroll on state changes even when the derived boolean stays the same.                   |
| `react/jsx-no-constructed-context-values`        | React override                           |    5 | These values belong to the providers' existing identity contract. Memoizing them also changes when context subscribers render. |
| `react/no-react-children`                        | React override                           |    6 | Slot detection uses the React Children API to traverse opaque JSX children.                                                    |
| `typescript/no-unsafe-class-instance-assignment` | Specs                                    |    2 | NestJS accepts structural application context options in fixture calls. The rule still runs on library source.                 |
| `vitest/no-conditional-in-test`                  | Specs                                    |   63 | Parameterized tests branch on the supplied scenario and assert each expected outcome.                                          |
| `vitest/require-mock-type-parameters`            | Specs                                    |  101 | The mocks already infer parameter and return types from implementations or assignments and are checked by TypeScript.          |
| `vitest/require-to-throw-message`                | Specs                                    |    3 | Two fixtures check a dependency-controlled error and one checks a thrown primitive.                                            |
| `unicorn/consistent-function-scoping`            | Specs                                    |   50 | Test helpers stay next to the scenario that exercises them, even when they could be hoisted.                                   |
| `unicorn/prefer-math-trunc`                      | The font parser                          |    1 | The parser uses decimal string parsing. `Math.trunc` treats exponent notation and nonnumeric input differently.                |
| `unicorn/prefer-response-static-json`            | React Native and cross-platform packages |    0 | React Native’s `whatwg-fetch` implementation provides no static `Response.json` method.                                        |
