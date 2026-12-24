import * as parser from '@typescript-eslint/parser';

import rnwPlugin from '@rnw-community/eslint-plugin';

import rxjsTyped from './lint-rules/rxjs-typed.mjs';

// The rules that need types from a JavaScript plugin: `bun lint` only gives those to a flat config like this one.
export default [
    { ignores: ['**/node_modules/**', '**/dist/**', '**/coverage/**'] },
    {
        files: ['**/*.{ts,tsx}'],
        languageOptions: { parser, parserOptions: { projectService: true } },
        linterOptions: { reportUnusedDisableDirectives: 'error' },
        plugins: { '@typescript-eslint': {} },
        rules: { '@typescript-eslint/strict-boolean-expressions': 'error' },
    },
    {
        files: ['**/*.ts'],
        plugins: { '@smarttools/rxjs': rxjsTyped },
        rules: Object.fromEntries(Object.keys(rxjsTyped.rules).map(rule => [`@smarttools/rxjs/${rule}`, 'error'])),
    },
    {
        files: ['packages/*/src/**/*.{ts,tsx}'],
        plugins: { '@rnw-community': rnwPlugin },
        rules: { '@rnw-community/public-api-tsdoc': 'error' },
    },
];
