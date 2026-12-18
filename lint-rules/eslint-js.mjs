import { builtinRules } from 'eslint/use-at-your-own-risk';

const ruleNames = [
    'camelcase',
    'consistent-return',
    'consistent-this',
    'dot-notation',
    'max-statements',
    'newline-before-return',
    'no-invalid-this',
    'no-octal',
    'no-octal-escape',
    'no-restricted-syntax',
    'no-undef-init',
    'require-atomic-updates',
];

export default {
    meta: { name: 'eslint-js' },
    rules: Object.fromEntries(ruleNames.map(ruleName => [ruleName, builtinRules.get(ruleName)])),
};
