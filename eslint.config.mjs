import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import rxjs from '@smarttools/eslint-plugin-rxjs';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

import rnwPlugin from '@rnw-community/eslint-plugin';

const require = createRequire(import.meta.url);
const { jsPlugins } = JSON.parse(readFileSync(new URL('.oxlintrc.json', import.meta.url), 'utf8'));
const oxlintJsPlugins = Object.fromEntries(
    await Promise.all(
        jsPlugins.map(async ({ name, specifier }) => {
            const loaded = await import(
                specifier.startsWith('.') ? new URL(specifier, import.meta.url).href : require.resolve(specifier)
            );

            return [name, loaded.default ?? loaded];
        })
    )
);

const typedRxjsRules = [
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

export default defineConfig(
    {
        ignores: ['**/node_modules/**', '**/dist/**', '**/coverage/**'],
    },
    {
        files: ['**/*.{ts,tsx}'],
        languageOptions: {
            parser: tseslint.parser,
            parserOptions: { projectService: true },
        },
        linterOptions: { reportUnusedDisableDirectives: 'off' },
        plugins: { ...oxlintJsPlugins, '@typescript-eslint': tseslint.plugin },
        rules: {
            '@typescript-eslint/naming-convention': [
                'error',
                { selector: 'enumMember', format: ['UPPER_CASE', 'PascalCase'] },
            ],
            '@typescript-eslint/strict-boolean-expressions': 'error',
        },
    },
    {
        files: ['**/*.ts'],
        plugins: { '@smarttools/rxjs': rxjs },
        rules: Object.fromEntries(typedRxjsRules.map(rule => [`@smarttools/rxjs/${rule}`, 'error'])),
    },
    {
        files: ['packages/fast-style/src/enum/*.enum.ts', 'packages/nestjs-rxjs-logger/src/enum/app-log-level.enum.ts'],
        rules: { '@typescript-eslint/naming-convention': 'off' },
    },
    {
        files: ['packages/*/src/**/*.{ts,tsx}'],
        plugins: { '@rnw-community': rnwPlugin },
        rules: { '@rnw-community/public-api-tsdoc': 'error' },
    }
);
