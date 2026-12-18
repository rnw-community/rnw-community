import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { ESLint } from 'eslint';

const root = fileURLToPath(new URL('../', import.meta.url));
const binaries = {
    tsc: '@typescript/native/bin/tsc',
    tsrs: 'tsrs/bin/tsrs',
    oxlint: 'oxlint/bin/oxlint',
    eslint: 'eslint/bin/eslint.js',
    turbo: 'turbo/bin/turbo',
};
const run = (binary, args, options = {}) => {
    const result = spawnSync(process.execPath, [path.join(root, 'node_modules', binaries[binary]), ...args], {
        cwd: root,
        encoding: 'utf8',
        timeout: 120000,
        ...options,
    });
    assert.ifError(result.error);
    assert.equal(result.signal, null, `${binary} terminated by ${result.signal}: ${result.stderr}`);
    return result;
};
const { default: getTsrsBinary } = await import(pathToFileURL(path.join(root, 'node_modules/tsrs/lib/getExePath.js')));
let tsrsUnavailable;
try {
    getTsrsBinary();
} catch (error) {
    tsrsUnavailable = error.message;
}

const oxlintConfig = JSON.parse(await readFile(path.join(root, '.oxlintrc.json'), 'utf8'));
const jsPluginAliases = new Map([
    ['eslint-js/', ''],
    ['ts-eslint/', '@typescript-eslint/'],
    ['rxjs/', '@smarttools/rxjs/'],
    ['import-x-js/', 'import-x/'],
    ['react-js/', 'react/'],
]);
const eslintOwnedRules = [
    '@rnw-community/public-api-tsdoc',
    '@typescript-eslint/naming-convention',
    '@typescript-eslint/strict-boolean-expressions',
    ...[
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
    ].map(rule => `@smarttools/rxjs/${rule}`),
].sort();
const isOn = entry => ![0, 'off'].includes(Array.isArray(entry) ? entry[0] : entry);
const toEslintName = oxlintName => {
    for (const [alias, original] of jsPluginAliases) {
        if (oxlintName.startsWith(alias)) {
            return original + oxlintName.slice(alias.length);
        }
    }
    return oxlintName.replace(/^typescript\//u, '@typescript-eslint/');
};

const withProject = async (files, check, base = '.') => {
    const directory = await mkdtemp(path.join(root, base, '.native-tooling-'));
    try {
        const relativeRoot = path.relative(directory, root);
        await writeFile(
            path.join(directory, 'tsconfig.json'),
            JSON.stringify({
                extends: path.join(relativeRoot, 'tsconfig.json'),
                compilerOptions: { incremental: false, jsx: 'react-jsx', noEmit: true },
                include: ['*.ts', '*.tsx'],
            })
        );
        const paths = {};
        for (const [name, source] of Object.entries(typeof files === 'string' ? { 'probe.ts': files } : files)) {
            paths[name] = path.join(directory, name);
            await writeFile(paths[name], source);
        }
        await check(directory, typeof files === 'string' ? paths['probe.ts'] : paths);
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
};
const oxlint = (...files) => {
    const result = run('oxlint', ['--type-aware', '--no-ignore', '--format', 'json', ...files]);
    return JSON.parse(result.stdout).diagnostics;
};
const oxlintCodes = file => oxlint(file).map(item => item.code ?? item.message);
const eslintRules = async file =>
    (await new ESLint({ cwd: root }).lintFiles([file])).flatMap(result => result.messages).map(message => message.ruleId);

test('type-aware oxlint on tsrs catches floating promises', async () => {
    await withProject('Promise.resolve(1);\n', async (_directory, file) => {
        assert.ok(oxlintCodes(file).includes('typescript(no-floating-promises)'));
    });
});

test('every enabled rule has exactly one owner and ESLint keeps only the typed rules oxlint cannot run', async () => {
    const oxlintRules = new Set(
        oxlintConfig.overrides.flatMap(override =>
            Object.entries(override.rules)
                .filter(([, entry]) => isOn(entry))
                .map(([name]) => toEslintName(name))
        )
    );
    const eslint = new ESLint({ cwd: root });
    for (const probe of ['probe.ts', 'probe.tsx', 'probe.spec.ts', 'probe.spec.tsx']) {
        const { rules } = await eslint.calculateConfigForFile(path.join(root, 'packages/probe/src', probe));
        const active = Object.keys(rules).filter(name => isOn(rules[name]));
        assert.deepEqual(
            active.filter(name => oxlintRules.has(name)),
            [],
            probe
        );
        assert.ok(
            active.every(name => eslintOwnedRules.includes(name)),
            `${probe}: ${active.join(', ')}`
        );
    }
    const { rules } = await eslint.calculateConfigForFile(path.join(root, 'packages/probe/src/probe.ts'));
    assert.deepEqual(
        Object.keys(rules)
            .filter(name => isOn(rules[name]))
            .sort(),
        eslintOwnedRules
    );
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
                oxlintCodes(paths['eslint-owned.ts']).filter(code => !code.startsWith('typescript(no-mixed-enums)')),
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
            const [result] = await new ESLint({ cwd: root }).lintFiles([file]);
            const unusedEslint = result.messages.filter(message =>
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
        ['no-misused-promises', 'const schedule = (callback: () => void) => callback; schedule(async () => {});\n'],
        ['only-throw-error', "throw 'error';\n"],
        ['restrict-template-expressions', 'const value: object = {}; export const output = `${value}`;\n'],
        ['no-unnecessary-condition', "export const fallback = (value: string): string => value ?? 'fallback';\n"],
        [
            'prefer-nullish-coalescing',
            "export const fallback = (value: string | undefined): string => value || 'fallback';\n",
        ],
        ['require-array-sort-compare', 'export const values = [3, 1, 2].sort();\n'],
        [
            'switch-exhaustiveness-check',
            "export const result = (value: 'a' | 'b'): number => { switch (value) { case 'a': return 1; default: return 0; } };\n",
        ],
    ];
    await withProject(
        Object.fromEntries(cases.map(([rule, source]) => [`${rule}.ts`, source])),
        async (_directory, paths) => {
            const diagnostics = oxlint(...Object.values(paths));
            for (const [rule] of cases) {
                assert.ok(
                    diagnostics.some(item => item.code === `typescript(${rule})` && item.filename.endsWith(`/${rule}.ts`)),
                    rule
                );
            }
        }
    );
});

test('JS plugin rules run under oxlint with the original ESLint implementations', async () => {
    const cases = [
        [
            'eslint-js(consistent-return)',
            {
                'probe.ts':
                    'export async function probe(flag: boolean) { if (flag) { return await Promise.resolve(1); } }\n',
            },
        ],
        ['eslint-js(dot-notation)', { 'probe.ts': "const object = { value: 1 }; export const value = object['value'];\n" }],
        [
            'eslint(max-params)',
            {
                'probe.ts':
                    'export const sum = (a1: number, a2: number, a3: number, a4: number, a5: number): number => a1 + a2 + a3 + a4 + a5;\n',
            },
        ],
        ['typescript(no-explicit-any)', { 'probe.ts': 'export const value: any = 1;\n' }],
        [
            'import-x-js(no-duplicates)',
            {
                'probe.ts':
                    "import { first } from './values';\nimport { second } from './values';\n\nexport const value = first + second;\n",
                'values.ts': 'export const first = 1;\nexport const second = 2;\n',
            },
        ],
        ['n(no-missing-require)', { 'probe.ts': "export const missing = require('./missing') as unknown;\n" }],
        [
            'promise(always-return)',
            { 'probe.ts': 'export const done = Promise.resolve(1).then(value => { void value; });\n' },
        ],
        [
            'jest(no-identical-title)',
            {
                'probe.spec.ts':
                    "import { describe, expect, it } from '@jest/globals';\n\ndescribe('probe', () => {\n    it('works', () => {\n        expect.hasAssertions();\n        expect(1).toBe(1);\n    });\n    it('works', () => {\n        expect.hasAssertions();\n        expect(1).toBe(1);\n    });\n});\n",
            },
        ],
        [
            'react-hooks(rules-of-hooks)',
            {
                'probe.tsx':
                    "import { useState } from 'react';\n\nexport const Probe = ({ flag }: { flag: boolean }) => {\n    if (flag) {\n        useState(0);\n    }\n\n    return null;\n};\n",
            },
        ],
        [
            'react-js(jsx-max-depth)',
            {
                'probe.tsx':
                    'export const Probe = () => (\n    <div>\n        <div>\n            <div>\n                <div>\n                    <div>\n                        <div />\n                    </div>\n                </div>\n            </div>\n        </div>\n    </div>\n);\n',
            },
        ],
    ];
    const files = Object.fromEntries(
        cases.flatMap(([code, caseFiles]) =>
            Object.entries(caseFiles).map(([name, source]) => [name.replace('probe', code.replace(/\W+/gu, '-')), source])
        )
    );
    await withProject(files, async (_directory, paths) => {
        const diagnostics = oxlint(...Object.values(paths));
        for (const [code, caseFiles] of cases) {
            const [probe] = Object.keys(caseFiles);
            const name = probe.replace('probe', code.replace(/\W+/gu, '-'));
            assert.ok(
                diagnostics.some(item => item.code === code && item.filename.endsWith(`/${name}`)),
                `${code}: ${diagnostics.map(item => item.code).join(', ')}`
            );
        }
    });
});

test('typed rules oxlint cannot run as JS plugins stay enforced by ESLint', async () => {
    const cases = [
        [
            '@typescript-eslint/strict-boolean-expressions',
            "enum Mixed { ZERO = 0, YES = 'yes' }\nexport const active = (value: Mixed): number => (value ? 1 : 0);\n",
            '.',
        ],
        ['@typescript-eslint/naming-convention', "export enum Mode { lowercase = 'lowercase' }\n", '.'],
        [
            '@smarttools/rxjs/no-nested-subscribe',
            "import { of } from 'rxjs';\n\nof(1).subscribe(() => {\n    of(2).subscribe();\n});\n",
            'packages/rxjs-errors',
        ],
    ];
    for (const [rule, source, base] of cases) {
        await withProject(
            source,
            async (_directory, file) => {
                assert.ok((await eslintRules(file)).includes(rule), rule);
            },
            base
        );
    }
    const config = await new ESLint({ cwd: root }).calculateConfigForFile(path.join(root, 'packages/shared/src/index.ts'));
    assert.equal(config.rules['@rnw-community/public-api-tsdoc'][0], 2);
    assert.equal(config.languageOptions.parserOptions.projectService, true);
});

test('both compilers reject invalid assignments', { skip: tsrsUnavailable }, async () => {
    await withProject('export const value: string = 123;\n', async directory => {
        for (const compiler of ['tsc', 'tsrs']) {
            const result = run(compiler, ['-p', directory, '--noEmit', '--pretty', 'false']);
            assert.ok(result.status > 0, result.stdout + result.stderr);
            assert.match(result.stdout, /TS2322/u);
        }
    });
});
test('native emit preserves legacy decorator metadata and declarations', { skip: tsrsUnavailable }, async () => {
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
    const hash = binary => {
        const env = { ...process.env, TSRS_BINARY: binary };
        const result = run('turbo', ['run', 'ts', '--filter=@rnw-community/shared', '--dry=json'], { env });
        assert.equal(result.status, 0, result.stdout + result.stderr);
        return JSON.parse(result.stdout).tasks[0].hash;
    };
    assert.notEqual(hash('/first/tsrs'), hash('/second/tsrs'));
});
