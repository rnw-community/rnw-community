import rxjs from '@smarttools/eslint-plugin-rxjs';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

import rnwPlugin from '@rnw-community/eslint-plugin';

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
        linterOptions: { reportUnusedDisableDirectives: 'error' },
        plugins: { '@typescript-eslint': tseslint.plugin },
        rules: {
            '@typescript-eslint/strict-boolean-expressions': 'error',
        },
    },
    {
        files: ['**/*.ts'],
        plugins: { '@smarttools/rxjs': rxjs },
        rules: Object.fromEntries(typedRxjsRules.map(rule => [`@smarttools/rxjs/${rule}`, 'error'])),
    },
    {
        files: ['**/*.{ts,tsx}'],
        ignores: ['**/*.spec.{ts,tsx}'],
        rules: { '@typescript-eslint/no-unsafe-class-instance-assignment': 'error' },
    },
    {
        files: ['packages/*/src/**/*.{ts,tsx}'],
        plugins: { '@rnw-community': rnwPlugin },
        rules: { '@rnw-community/public-api-tsdoc': 'error' },
    }
);
