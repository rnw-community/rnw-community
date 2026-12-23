import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { ESLint } from 'eslint';

import {
    collectEnforcedRules,
    inventoryPath,
    isOn,
    lintFileKinds,
    probePath,
    readOxlintCatalog,
    readOxlintConfig,
    resolveOxlintConfig,
    toEslintName,
} from './lint-rule-inventory.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const binaries = {
    tsc: '@typescript/native/bin/tsc',
    tsrs: 'tsrs/bin/tsrs',
    turbo: 'turbo/bin/turbo',
};
const run = (binary, args, options = {}) => {
    const result = spawnSync(process.execPath, [path.join(root, 'node_modules', binaries[binary]), ...args], {
        cwd: root,
        encoding: 'utf8',
        timeout: 120000,
        maxBuffer: 64 * 1024 * 1024,
        ...options,
    });
    assert.ifError(result.error);
    assert.equal(result.signal, null, `${binary} terminated by ${result.signal}: ${result.stderr}`);
    return result;
};
const runBun = args => {
    const result = spawnSync(process.execPath, args, {
        cwd: root,
        encoding: 'utf8',
        timeout: 120000,
        maxBuffer: 64 * 1024 * 1024,
    });
    assert.ifError(result.error);
    assert.equal(result.signal, null, `bun ${args[0]} terminated by ${result.signal}: ${result.stderr}`);
    return result;
};
const { default: getTsrsBinary } = await import(pathToFileURL(path.join(root, 'node_modules/tsrs/lib/getExePath.js')));
let tsrsUnavailable;
try {
    getTsrsBinary();
} catch (error) {
    tsrsUnavailable = error.message;
}

const oxlintConfig = await readOxlintConfig(root);
const oxlintCatalog = readOxlintCatalog(root);
const inventory = JSON.parse(await readFile(inventoryPath, 'utf8'));
const rxjsRules = [
    'no-async-subscribe',
    'no-create',
    'no-ignored-notifier',
    'no-implicit-any-catch',
    'no-nested-subscribe',
    'no-redundant-notify',
    'no-subject-unsubscribe',
    'no-unbound-methods',
    'no-unsafe-subject-next',
    'no-unsafe-takeuntil',
];
const eslintOwnedRules = [
    '@rnw-community/public-api-tsdoc',
    '@typescript-eslint/no-unsafe-class-instance-assignment',
    '@typescript-eslint/strict-boolean-expressions',
    ...rxjsRules.map(rule => `@smarttools/rxjs/${rule}`),
].sort();

const withProject = async (files, check, base = '.') => {
    const directory = await mkdtemp(path.join(root, base, '.native-tooling-'));
    try {
        await writeFile(
            path.join(directory, 'tsconfig.json'),
            JSON.stringify({
                extends: path.join(path.relative(directory, root), 'tsconfig.json'),
                compilerOptions: { incremental: false, jsx: 'react-jsx', noEmit: true },
                include: ['**/*.ts', '**/*.tsx'],
            })
        );
        const paths = {};
        for (const [name, source] of Object.entries(typeof files === 'string' ? { 'probe.ts': files } : files)) {
            paths[name] = path.join(directory, name);
            await mkdir(path.dirname(paths[name]), { recursive: true });
            await writeFile(paths[name], source);
        }
        await check(directory, typeof files === 'string' ? paths['probe.ts'] : paths);
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
};
const oxlint = (...files) => {
    const result = runBun(['lint', '--no-script', '--type-aware', '--no-ignore', '--format', 'json', ...files]);
    return JSON.parse(result.stdout).diagnostics;
};
const oxlintCodes = file => oxlint(file).map(item => item.code ?? item.message);
const eslintMessages = async (...files) =>
    (await new ESLint({ cwd: root }).lintFiles(files)).flatMap(result =>
        result.messages.map(message => ({ ...message, filePath: result.filePath }))
    );
const eslintRules = async file => (await eslintMessages(file)).map(message => message.ruleId);
const reportsPerFile = (diagnostics, cases, codeOf, fileOf) => {
    for (const [code, name] of cases) {
        assert.ok(
            diagnostics.some(item => codeOf(item) === code && path.basename(fileOf(item)) === name),
            `${code} in ${name}: ${diagnostics.map(codeOf).join(', ')}`
        );
    }
};

test('type-aware bun lint catches floating promises', async () => {
    await withProject('Promise.resolve(1);\n', async (_directory, file) => {
        assert.ok(oxlintCodes(file).includes('typescript(no-floating-promises)'));
    });
});

test('the enforced rules, severities and options of every file kind match lint-rules/enforced-rules.json', async () => {
    assert.deepEqual(inventory.kinds, lintFileKinds);
    assert.deepEqual(
        await collectEnforcedRules(root, oxlintConfig, oxlintCatalog),
        { rules: inventory.rules, options: inventory.options },
        'regenerate with bun scripts/lint-rule-inventory.mjs --write and justify every changed rule'
    );
});

test('the inventory check fails when an enforced rule disappears from the configuration', async () => {
    const removed = ['import-x-js/export', 'typescript/consistent-type-exports', 'typescript/prefer-find'];
    const stripped = structuredClone(oxlintConfig);
    removed.forEach(name => delete stripped.rules[name]);
    for (const override of stripped.overrides) {
        removed.forEach(name => delete override.rules[name]);
    }
    const { rules } = await collectEnforcedRules(root, stripped, oxlintCatalog);
    for (const name of removed.map(toEslintName)) {
        assert.ok(inventory.rules[name].includes('error'), name);
        assert.equal(rules[name], undefined, name);
    }
});

test('the inventory check fails when a rule option drifts', async () => {
    const drifted = structuredClone(oxlintConfig);
    const [base] = drifted.overrides;
    delete base.rules['no-unused-vars'][1].reportVarsOnlyUsedAsTypes;
    base.rules['max-params'] = ['error', { max: 5 }];
    const { options } = await collectEnforcedRules(root, drifted, oxlintCatalog);
    for (const name of ['no-unused-vars', 'max-params']) {
        assert.notDeepEqual(options[name], inventory.options[name], name);
    }
});

test('every enabled rule has exactly one owner and ESLint keeps only the typed rules oxlint cannot run', async () => {
    const eslint = new ESLint({ cwd: root });
    for (const kind of lintFileKinds) {
        const oxlintRules = new Set(
            Object.keys(resolveOxlintConfig(oxlintConfig, path.relative(root, probePath(root, kind)), oxlintCatalog)).map(
                toEslintName
            )
        );
        const { rules } = await eslint.calculateConfigForFile(probePath(root, kind));
        const active = Object.keys(rules).filter(name => isOn(rules[name]));
        assert.deepEqual(
            active.filter(name => oxlintRules.has(name)),
            [],
            kind
        );
        assert.ok(
            active.every(name => eslintOwnedRules.includes(name)),
            `${kind}: ${active.join(', ')}`
        );
    }
    const { rules } = await eslint.calculateConfigForFile(probePath(root, 'ts'));
    assert.deepEqual(
        Object.keys(rules)
            .filter(name => isOn(rules[name]))
            .sort(),
        eslintOwnedRules
    );
});

test('every type-aware rule oxlint supports has an explicit policy', () => {
    const configured = new Set(Object.keys({ ...oxlintConfig.rules, ...oxlintConfig.overrides[0].rules }));
    const missing = oxlintCatalog
        .filter(rule => rule.type_aware)
        .map(rule => `${rule.scope}/${rule.value}`)
        .filter(name => !configured.has(name));
    assert.deepEqual(missing, []);
});

test('the root and overrides list the native plugin of each rule they configure', () => {
    const jsPluginNames = new Set(oxlintConfig.jsPlugins.map(plugin => (typeof plugin === 'string' ? plugin : plugin.name)));
    const scopes = [{ ...oxlintConfig, files: ['root'] }, ...oxlintConfig.overrides];
    const unlisted = scopes.flatMap(override =>
        Object.keys(override.rules)
            .filter(name => name.includes('/'))
            .map(name => name.split('/')[0])
            .filter(
                plugin => plugin !== 'bun:test' && !jsPluginNames.has(plugin) && !(override.plugins ?? []).includes(plugin)
            )
            .map(plugin => `${override.files.join(',')}: ${plugin}`)
    );
    assert.deepEqual([...new Set(unlisted)], []);
});

test('the Response.json preference is scoped away from React Native', () => {
    const rule = 'unicorn/prefer-response-static-json';
    for (const name of ['react-native-payments', 'shared']) {
        const nativeRules = resolveOxlintConfig(oxlintConfig, `packages/${name}/src/index.ts`, oxlintCatalog);
        assert.equal(nativeRules[rule], undefined);
    }
    const nodeRules = resolveOxlintConfig(oxlintConfig, 'packages/nestjs-enterprise/src/index.ts', oxlintCatalog);
    assert.equal(nodeRules[rule], 'error');
});

test('each linter honours only its own disable directives, so suppressing either side passes both', async () => {
    await withProject(
        {
            'oxlint-owned.ts':
                '// oxlint-disable-next-line ts-eslint/member-ordering\nexport class Probe { read(): number { return 1; } value = 1; }\n',
            'eslint-owned.ts':
                "enum Mixed { ZERO = 0, YES = 'yes' }\n// eslint-disable-next-line @typescript-eslint/strict-boolean-expressions\nexport const active = (value: Mixed): number => (value ? 1 : 0);\n",
        },
        async (_directory, paths) => {
            assert.deepEqual(oxlintCodes(paths['oxlint-owned.ts']), []);
            assert.deepEqual(await eslintRules(paths['oxlint-owned.ts']), []);
            assert.deepEqual(
                oxlintCodes(paths['eslint-owned.ts']).filter(code => code !== 'typescript(no-mixed-enums)'),
                []
            );
            assert.deepEqual(await eslintRules(paths['eslint-owned.ts']), []);
        }
    );
});

test('unused disable directives fail the linter that owns them', async () => {
    await withProject(
        '// oxlint-disable-next-line eslint-js/no-restricted-syntax\n// eslint-disable-next-line @typescript-eslint/strict-boolean-expressions\nexport const value = 1;\n',
        async (_directory, file) => {
            const unusedOxlint = oxlint(file).filter(item => item.message.startsWith('Unused oxlint-disable directive'));
            assert.equal(unusedOxlint.length, 1);
            assert.equal(unusedOxlint[0].severity, 'error');
            const unusedEslint = (await eslintMessages(file)).filter(message =>
                message.message.startsWith('Unused eslint-disable directive')
            );
            assert.equal(unusedEslint.length, 1);
            assert.equal(unusedEslint[0].severity, 2);
        }
    );
});

test('native type-aware rules reject invalid typed code', async () => {
    const cases = [
        ['no-floating-promises', 'Promise.resolve(1);\n'],
        ['await-thenable', 'async function probe() { await 1; } void probe();\n'],
        ['no-unsafe-call', "const value: any = JSON.parse('{}'); value.missing();\n"],
        ['no-unsafe-member-access', "const value: any = JSON.parse('{}'); value.missing();\n"],
        ['no-misused-promises', 'const schedule = (callback: () => void) => callback; schedule(async () => {});\n'],
        ['only-throw-error', "throw 'error';\n"],
        ['restrict-template-expressions', 'const value: object = {}; export const output = `${value}`;\n'],
        ['no-unnecessary-condition', "export const fallback = (value: string): string => value ?? 'fallback';\n"],
        ['consistent-type-exports', 'type Value = string; export { Value };\n'],
        [
            'no-unnecessary-qualifier',
            "namespace Example { export type Value = string; export const value: Example.Value = 'ok'; }\n",
        ],
        ['prefer-find', 'export const value = [1, 2].filter(item => item === 1)[0];\n'],
        ['prefer-includes', 'export const present = [1, 2].indexOf(1) !== -1;\n'],
        [
            'prefer-nullish-coalescing',
            "export const fallback = (value: string | undefined): string => value || 'fallback';\n",
        ],
        ['prefer-readonly', 'export class Example { private value = 1; read(): number { return this.value; } }\n'],
        ['prefer-regexp-exec', "export const result = 'value'.match(/value/);\n"],
        [
            'prefer-string-starts-ends-with',
            "export const matched = (value: string): boolean => value.indexOf('prefix') === 0;\n",
        ],
        ['require-array-sort-compare', 'export const values = [3, 1, 2].sort();\n'],
        [
            'no-unsafe-enum-assignment',
            'enum Status { ACTIVE = 1 } export const toStatus = (value: number): Status => value;\n',
        ],
        [
            'switch-exhaustiveness-check',
            "export const result = (value: 'a' | 'b'): number => { switch (value) { case 'a': return 1; default: return 0; } };\n",
        ],
    ];
    await withProject(
        {
            ...Object.fromEntries(cases.map(([rule, source]) => [`${rule}.ts`, source])),
            'mixed-aggregator.ts': "export const result = async () => await Promise.all([Promise.resolve(1), 'value']);\n",
        },
        async (_directory, paths) => {
            const diagnostics = oxlint(...Object.values(paths));
            reportsPerFile(
                diagnostics,
                [
                    ...cases.map(([rule]) => [`typescript(${rule})`, `${rule}.ts`]),
                    ['typescript(await-thenable)', 'mixed-aggregator.ts'],
                ],
                item => item.code,
                item => item.filename
            );
        }
    );
});

test('exhaustive switches and intentional string sorting remain valid', async () => {
    await withProject(
        "export const values = ['b', 'a'].sort();\nexport const result = (value: 'a' | 'b'): number => { switch (value) { case 'a': return 1; case 'b': return 2; default: throw new Error('unknown'); } };\n",
        async (_directory, file) => {
            const codes = oxlintCodes(file);
            assert.ok(!codes.includes('typescript(require-array-sort-compare)'), codes.join(', '));
            assert.ok(!codes.includes('typescript(switch-exhaustiveness-check)'), codes.join(', '));
        }
    );
});

test('native rules that replaced ESLint plugin rules keep reporting', async () => {
    const cases = [
        [
            'eslint(no-lonely-if)',
            'no-lonely-if.ts',
            'declare const first: () => boolean, second: () => boolean;\nif (first()) { first(); } else { if (second()) { second(); } }\n',
        ],
        ['eslint(no-div-regex)', 'no-div-regex.ts', 'export const pattern = /=foo/u;\n'],
        [
            'eslint(max-params)',
            'max-params.ts',
            'export const sum = (a1: number, a2: number, a3: number, a4: number, a5: number): number => a1 + a2 + a3 + a4 + a5;\n',
        ],
        ['typescript(no-explicit-any)', 'no-explicit-any.ts', 'export const value: any = 1;\n'],
        [
            'eslint(no-unused-vars)',
            'no-unused-vars.ts',
            'const define = (name: string) => ({ name });\nexport type Result = ReturnType<typeof define>;\n',
        ],
        [
            'eslint(prefer-destructuring)',
            'prefer-destructuring.ts',
            'declare const values: number[];\nexport const first: number | undefined = values[0];\n',
        ],
        [
            'promise(always-return)',
            'always-return.ts',
            'export const done = Promise.resolve(1).then(value => { void value; });\n',
        ],
        [
            'vitest(no-identical-title)',
            'no-identical-title.spec.ts',
            "import { describe, expect, it } from 'vitest';\n\ndescribe('probe', () => {\n    it('works', () => {\n        expect.hasAssertions();\n        expect(1).toBe(1);\n    });\n    it('works', () => {\n        expect.hasAssertions();\n        expect(1).toBe(1);\n    });\n});\n",
        ],
        [
            'bun:test(no-identical-title)',
            'bun-no-identical-title.spec.ts',
            "import { describe, expect, it } from 'bun:test';\n\ndescribe('probe', () => {\n    it('works', () => {\n        expect.hasAssertions();\n        expect(1).toBe(1);\n    });\n    it('works', () => {\n        expect.hasAssertions();\n        expect(1).toBe(1);\n    });\n});\n",
        ],
        ['typescript(naming-convention)', 'naming-convention.ts', "export enum Mode { lowercase = 'lowercase' }\n"],
        [
            'unicorn(no-useless-error-capture-stack-trace)',
            'capture-stack-trace.ts',
            'export class Failure extends Error {\n    constructor() {\n        super();\n        Error.captureStackTrace(this, Failure);\n    }\n}\n',
        ],
        ['eslint(no-restricted-globals)', 'bun-global.ts', 'export const version = (): unknown => Bun.version;\n'],
        [
            'react-hooks(rules-of-hooks)',
            'rules-of-hooks.tsx',
            "import { useState } from 'react';\n\nexport const Probe = ({ flag }: { flag: boolean }) => {\n    if (flag) {\n        useState(0);\n    }\n\n    return null;\n};\n",
        ],
    ];
    await withProject(Object.fromEntries(cases.map(([, name, source]) => [name, source])), async (_directory, paths) => {
        reportsPerFile(
            oxlint(...Object.values(paths)),
            cases.map(([code, name]) => [code, name]),
            item => item.code,
            item => item.filename
        );
    });
});

test('every oxlint JS plugin runs with its original ESLint implementation', async () => {
    const cases = [
        [
            'eslint-js(consistent-return)',
            'consistent-return.ts',
            'export async function probe(flag: boolean) { if (flag) { return await Promise.resolve(1); } }\n',
        ],
        [
            'eslint-js(dot-notation)',
            'dot-notation.ts',
            "const object = { value: 1 }; export const value = object['value'];\n",
        ],
        [
            'ts-eslint(member-ordering)',
            'member-ordering.ts',
            'export class Probe { read(): number { return this.value; } value = 1; }\n',
        ],
        ['n(no-missing-require)', 'no-missing-require.ts', "export const missing = require('./missing') as unknown;\n"],
        ['rxjs(no-index)', 'no-index.ts', "import { of } from 'rxjs/index';\n\nexport const value = of(1);\n"],
        ['regexp(prefer-d)', 'regexp.ts', 'export const pattern = /[0-9]/u;\n'],
        [
            'eslint-react(use-state)',
            'use-state.tsx',
            "import { useState } from 'react';\n\nexport const Probe = () => {\n    const [count, update] = useState(0);\n    update(count);\n\n    return null;\n};\n",
        ],
        [
            'react-effect(no-pass-live-state-to-parent)',
            'no-pass-live-state-to-parent.tsx',
            "import { useEffect, useState } from 'react';\n\nexport const Probe = ({ onChange }: { onChange: (value: number) => void }) => {\n    const [value] = useState(0);\n    useEffect(() => {\n        onChange(value);\n    }, [onChange, value]);\n\n    return null;\n};\n",
        ],
        [
            'react-native(no-inline-styles)',
            'no-inline-styles.tsx',
            "import { View } from 'react-native';\n\nexport const Probe = () => <View style={{ flex: 1 }} />;\n",
        ],
        [
            '@react-native(no-deep-imports)',
            'no-deep-imports.ts',
            "import Platform from 'react-native/Libraries/Utilities/Platform';\n\nexport const os = Platform;\n",
        ],
        [
            'slop(no-chained-type-assertions)',
            'no-chained-type-assertions.ts',
            'export const value = 1 as unknown as string;\n',
        ],
        ['no-comment-slop(no-em-dash)', 'no-em-dash.ts', '// first \u2014 second\nexport const value = 1;\n'],
        [
            '@stylistic(lines-between-class-members)',
            'lines-between-class-members.ts',
            'export class Probe {\n    first(): number {\n        return 1;\n    }\n    second(): number {\n        return 2;\n    }\n}\n',
        ],
        [
            '@rnw-community(no-complex-jsx-logic)',
            'no-complex-jsx-logic.tsx',
            "import { View } from 'react-native';\n\nexport const Probe = ({ flag }: { flag: boolean }) => <View pointerEvents={flag ? 'auto' : 'none'} />;\n",
        ],
        [
            'react-js(jsx-max-depth)',
            'jsx-max-depth.tsx',
            'export const Probe = () => (\n    <div>\n        <div>\n            <div>\n                <div>\n                    <div>\n                        <div />\n                    </div>\n                </div>\n            </div>\n        </div>\n    </div>\n);\n',
        ],
    ];
    await withProject(Object.fromEntries(cases.map(([, name, source]) => [name, source])), async (_directory, paths) => {
        reportsPerFile(
            oxlint(...Object.values(paths)),
            cases.map(([code, name]) => [code, name]),
            item => item.code,
            item => item.filename
        );
    });
});

test('import-x resolves TypeScript modules for its cross-file checks', async () => {
    await withProject(
        {
            'nested/index.ts': 'export const first = 1;\nexport const second = 2;\n',
            'duplicates.ts':
                "import { first } from './nested';\nimport { second } from './nested/index';\n\nexport const value = first + second;\n",
            'a.ts': 'export const shared = 1;\n',
            'b.ts': 'export const shared = 2;\n',
            'barrel.ts': "export * from './a';\nexport * from './b';\n",
            'empty.ts': 'export {};\n',
            'empty-barrel.ts': "export * from './empty';\n",
        },
        async (_directory, paths) => {
            const diagnostics = oxlint(...Object.values(paths)).filter(item => item.code?.startsWith('import-x-js('));
            const reports = diagnostics.map(item => [path.basename(item.filename), item.code, item.severity]).sort();
            assert.deepEqual(reports, [
                ['barrel.ts', 'import-x-js(export)', 'error'],
                ['barrel.ts', 'import-x-js(export)', 'error'],
                ['duplicates.ts', 'import-x-js(no-duplicates)', 'error'],
                ['duplicates.ts', 'import-x-js(no-duplicates)', 'error'],
                ['empty-barrel.ts', 'import-x-js(export)', 'error'],
            ]);
        }
    );
});

test('every typed rule ESLint keeps reports on its fixture', async () => {
    const rxjsCases = {
        'no-async-subscribe': 'of(1).subscribe(async () => {\n    await Promise.resolve();\n});\n',
        'no-create': 'export const created = Observable.create(() => undefined) as unknown;\n',
        'no-ignored-notifier': 'export const retried = of(1).pipe(retryWhen(() => timer(1)));\n',
        'no-implicit-any-catch': 'export const caught = of(1).pipe(catchError(error => of(error)));\n',
        'no-nested-subscribe': 'of(1).subscribe(() => {\n    of(2).subscribe();\n});\n',
        'no-redundant-notify':
            'export const redundant = new Observable<number>(subscriber => {\n    subscriber.complete();\n    subscriber.complete();\n});\n',
        'no-subject-unsubscribe': 'const subject = new Subject<number>();\nsubject.unsubscribe();\n',
        'no-unbound-methods':
            'export class Probe {\n    readonly value$ = of(1).pipe(map(this.project));\n\n    project(value: number): number {\n        return value;\n    }\n}\n',
        'no-unsafe-subject-next': 'const subject = new Subject<number>();\nsubject.next();\n',
        'no-unsafe-takeuntil':
            'const notifier = new Subject<void>();\nexport const unsafe = of(1).pipe(takeUntil(notifier), map(value => value));\n',
    };
    const rxjsImports = "import { Observable, Subject, catchError, map, of, retryWhen, takeUntil, timer } from 'rxjs';\n\n";
    await withProject(
        Object.fromEntries(Object.entries(rxjsCases).map(([rule, source]) => [`${rule}.ts`, rxjsImports + source])),
        async (_directory, paths) => {
            reportsPerFile(
                await eslintMessages(...Object.values(paths)),
                rxjsRules.map(rule => [`@smarttools/rxjs/${rule}`, `${rule}.ts`]),
                message => message.ruleId,
                message => message.filePath
            );
        },
        'packages/rxjs-errors'
    );
    await withProject(
        {
            'strict-boolean-expressions.ts':
                "enum Mixed { ZERO = 0, YES = 'yes' }\nexport const active = (value: Mixed): number => (value ? 1 : 0);\n",
            'unsafe-class-instance.ts': 'export class Probe { value = 1; }\nexport const probe: Probe = { value: 1 };\n',
        },
        async (_directory, paths) => {
            reportsPerFile(
                await eslintMessages(...Object.values(paths)),
                [
                    ['@typescript-eslint/strict-boolean-expressions', 'strict-boolean-expressions.ts'],
                    ['@typescript-eslint/no-unsafe-class-instance-assignment', 'unsafe-class-instance.ts'],
                ],
                message => message.ruleId,
                message => message.filePath
            );
        }
    );
    await withProject(
        '/** An internal constant. */\nconst internal = 1;\n\nexport const exposed = internal;\n',
        async (_directory, file) => {
            assert.ok((await eslintRules(file)).includes('@rnw-community/public-api-tsdoc'));
        },
        'packages/rxjs-errors/src'
    );
    const config = await new ESLint({ cwd: root }).calculateConfigForFile(path.join(root, 'packages/shared/src/index.ts'));
    assert.equal(config.languageOptions.parserOptions.projectService, true);
});

test.skipIf(Boolean(tsrsUnavailable))('the check and emit compilers reject invalid assignments', async () => {
    await withProject('export const value: string = 123;\n', async directory => {
        const args = ['-p', directory, '--noEmit', '--pretty', 'false'];
        const checks = [run('tsc', args), run('tsrs', args), runBun(['check', '--no-script', ...args])];
        for (const result of checks) {
            assert.ok(result.status > 0, result.stdout + result.stderr);
            assert.match(result.stdout, /TS2322/u);
        }
    });
});
test.skipIf(Boolean(tsrsUnavailable))('native emit preserves legacy decorator metadata and declarations', async () => {
    await withProject(
        'function marker(_target: object, _name: string, _descriptor: PropertyDescriptor): void {}\nexport class Item { @marker read(value: string): string { return value; } }\n',
        async directory => {
            const outputs = [];
            for (const compiler of ['tsc', 'tsrs']) {
                const outDir = path.join(directory, compiler);
                const result = run(compiler, [
                    '-p',
                    directory,
                    '--noEmit',
                    'false',
                    '--outDir',
                    outDir,
                    '--pretty',
                    'false',
                ]);
                assert.equal(result.status, 0, result.stdout + result.stderr);
                const javascript = await readFile(path.join(outDir, 'probe.js'), 'utf8');
                const declarations = await readFile(path.join(outDir, 'probe.d.ts'), 'utf8');
                assert.match(javascript, /__metadata\("design:paramtypes", \[String\]\)/u);
                assert.match(declarations, /read\(value: string\): string/u);
                assert.ok(await readFile(path.join(outDir, 'probe.js.map'), 'utf8'));
                assert.ok(await readFile(path.join(outDir, 'probe.d.ts.map'), 'utf8'));
                outputs.push({ javascript, declarations });
            }
            assert.deepEqual(outputs[1], outputs[0]);
        }
    );
});
test('Turbo includes explicit compiler overrides in task hashes', () => {
    const hash = (variable, binary) => {
        const env = { ...process.env, [variable]: binary };
        const result = run('turbo', ['run', 'ts', '--filter=@rnw-community/shared', '--dry=json'], { env });
        assert.equal(result.status, 0, result.stdout + result.stderr);
        return JSON.parse(result.stdout).tasks[0].hash;
    };
    assert.notEqual(hash('TSRS_BINARY', '/first/tsrs'), hash('TSRS_BINARY', '/second/tsrs'));
});

// npm reads the root manifest under `npx`, and rejects pnpm's `parent>child` override keys.
test('no override key uses the pnpm parent>child form', async () => {
    const { overrides } = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
    assert.deepEqual(
        Object.keys(overrides).filter(key => /[\w.-]>[@a-z]/iu.test(key)),
        []
    );
});
