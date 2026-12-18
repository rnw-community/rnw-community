import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

import { ESLint } from 'eslint';

export const lintFileKinds = ['ts', 'tsx', 'spec.ts', 'spec.tsx'];
export const inventoryPath = fileURLToPath(new URL('../lint-rules/enforced-rules.json', import.meta.url));

const jsPluginAliases = new Map([
    ['eslint-js/', ''],
    ['ts-eslint/', '@typescript-eslint/'],
    ['rxjs/', '@smarttools/rxjs/'],
    ['import-x-js/', 'import-x/'],
    ['react-js/', 'react/'],
    ['eslint-react/', '@eslint-react/'],
    ['react-effect/', 'react-you-might-not-need-an-effect/'],
]);
const severities = new Map([
    [0, 'off'],
    ['off', 'off'],
    ['allow', 'off'],
    [1, 'warn'],
    ['warn', 'warn'],
    [2, 'error'],
    ['error', 'error'],
    ['deny', 'error'],
]);

export const severityOf = entry => severities.get(Array.isArray(entry) ? entry[0] : entry);
export const isOn = entry => severityOf(entry) !== 'off';

export const toEslintName = oxlintName => {
    for (const [alias, original] of jsPluginAliases) {
        if (oxlintName.startsWith(alias)) {
            return original + oxlintName.slice(alias.length);
        }
    }

    return oxlintName.replace(/^typescript\//u, '@typescript-eslint/').replace(/^eslint\//u, '');
};

export const probePath = (root, kind) => path.join(root, 'packages/probe/src', `probe.${kind}`);

export const resolveOxlintConfig = (config, relativeFile) => {
    const plugins = new Set(config.plugins ?? []);
    const rules = { ...config.rules };
    for (const override of config.overrides ?? []) {
        if (override.files.some(glob => path.matchesGlob(relativeFile, glob))) {
            override.plugins?.forEach(plugin => plugins.add(plugin));
            Object.assign(rules, override.rules);
        }
    }
    const jsPlugins = new Set((config.jsPlugins ?? []).map(plugin => plugin.name));
    const runs = name => {
        const [prefix] = name.split('/');

        return !name.includes('/') || prefix === 'eslint' || jsPlugins.has(prefix) || plugins.has(prefix);
    };

    return Object.fromEntries(
        Object.entries(rules)
            .filter(([name, entry]) => runs(name) && isOn(entry))
            .sort(([left], [right]) => left.localeCompare(right))
    );
};

const optionsOf = entry => (Array.isArray(entry) ? entry.slice(1) : []);

const addOwnedRule = (enforced, name, rule) => {
    if (enforced.has(name)) {
        throw new Error(`${name} is enforced by both ${enforced.get(name).owner} and ${rule.owner}`);
    }
    enforced.set(name, rule);
};

const sharedOptions = (name, enforcedByKind) => {
    const [first, ...rest] = enforcedByKind.map(enforced => enforced.get(name)?.options).filter(Boolean);
    if (rest.some(options => !isDeepStrictEqual(options, first))) {
        throw new Error(`${name} has different options per file kind`);
    }

    return first;
};

export const readOxlintConfig = async root => JSON.parse(await readFile(path.join(root, '.oxlintrc.json'), 'utf8'));

export const collectEnforcedRules = async (root, oxlintConfig) => {
    const eslint = new ESLint({ cwd: root });
    const enforcedByKind = [];
    for (const kind of lintFileKinds) {
        const file = probePath(root, kind);
        const enforced = new Map();
        for (const [name, entry] of Object.entries(resolveOxlintConfig(oxlintConfig, path.relative(root, file)))) {
            addOwnedRule(enforced, toEslintName(name), {
                owner: 'oxlint',
                severity: severityOf(entry),
                options: optionsOf(entry),
            });
        }
        const { rules: eslintRules } = await eslint.calculateConfigForFile(file);
        for (const [name, entry] of Object.entries(eslintRules).filter(([, value]) => isOn(value))) {
            addOwnedRule(enforced, name, { owner: 'eslint', severity: severityOf(entry), options: optionsOf(entry) });
        }
        enforcedByKind.push(enforced);
    }
    const names = [...new Set(enforcedByKind.flatMap(enforced => [...enforced.keys()]))].sort();

    return {
        rules: Object.fromEntries(
            names.map(name => [name, enforcedByKind.map(enforced => enforced.get(name)?.severity ?? 'off')])
        ),
        options: Object.fromEntries(
            names.map(name => [name, sharedOptions(name, enforcedByKind)]).filter(([, options]) => options.length > 0)
        ),
    };
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const root = fileURLToPath(new URL('../', import.meta.url));
    const inventory = await collectEnforcedRules(root, await readOxlintConfig(root));
    if (process.argv.includes('--write')) {
        await writeFile(inventoryPath, `${JSON.stringify({ kinds: lintFileKinds, ...inventory }, null, 4)}\n`);
        execFileSync(path.join(root, 'node_modules/.bin/oxfmt'), [inventoryPath], { stdio: 'inherit' });
    } else {
        process.stdout.write(`${JSON.stringify(inventory, null, 4)}\n`);
    }
}
