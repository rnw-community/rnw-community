# `public-api-tsdoc` Rule Documentation

## Overview

`public-api-tsdoc` enforces the scoped TSDoc policy: every declaration reachable from a package entry point carries a
one-sentence TSDoc block with `@see` links, and TSDoc appears nowhere else. Consumers' IDEs and AI agents read the
published `.d.ts`, so the summary plus a link to the canonical docs is the one documentation surface that reaches them.

The rule needs no type information. It reads the TypeScript program of the linter when there is one
(`parserOptions.projectService` or `parserOptions.project`) and otherwise parses the package's own source files, so it also
runs under `bun lint` and Oxlint. That mode needs the compiler API, so install `typescript` 5 or 6: version 7 no longer has
one. It reads the compiler options from the package's `tsconfig.json`, or from the referenced project that includes the
entry files.

Without a program from the linter, the rule builds its own from the entry files and the project's `.d.ts` files, which
are roots because no import leads to an ambient declaration. It leaves out the standard library and installed packages,
and rebuilds as soon as the text of any file in it changes or a missing module or a new entry file appears. Restart the
editor's linter after a change to `tsconfig.json` or to the entry points in `package.json`, and after adding a `.d.ts`
file. Declare global types in `.d.ts` files: the rule does not load a global script such as `src/globals.ts`. Text that
an editor or `--fix` lints before saving counts until the file on disk changes.

## What counts as public

The rule resolves the nearest `package.json` of the linted file. Its entry points are `src/index.ts(x)` plus every
`dist/**/*.d.ts` target in `types` / `exports`, mapped back to the matching `src` file. A package with `"private": true`
has no public API.

| Declaration                                                                          | TSDoc                                                       |
| ------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| Exported from an entry point (incl. each overload signature)                         | Required: one sentence + at least one `@see`, no other tags |
| Public method or accessor of an exported class                                       | Required, same shape                                        |
| Platform variant (`x.web.ts`, `x.native.ts`, …) of an exported declaration in `x.ts` | Required, same shape                                        |
| Member of an exported interface, type, enum, or class field                          | Optional; `@defaultValue` and `@see` allowed                |
| Declaration only referenced by the public API's types                                | Optional; `@defaultValue` and `@see` allowed                |
| Overload implementation, setter paired with a getter                                 | Not required                                                |
| Everything else                                                                      | Forbidden                                                   |

## Examples

### Valid

```ts
/**
 * Type guard narrowing a value to non-nullable by excluding both `undefined` and `null`.
 *
 * @see https://github.com/rnw-community/rnw-community/blob/master/packages/shared/src/type-guard/generic/is-defined/is-defined.md
 */
export const isDefined = <T>(value: T | null | undefined): value is T => value !== undefined && value !== null;
```

### Invalid

```ts
export const isDefined = <T>(value: T | null | undefined): value is T => value !== undefined && value !== null;

/** Builds the lookup key. */
const buildKey = (id: string): string => `key:${id}`;
```

The first declaration is public but undocumented (`missingTsDoc`); the second is internal but documented
(`tsDocOutsidePublicApi`).
