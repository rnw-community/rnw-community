import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ESLint } from 'eslint';

export const lintFileKinds = ['ts', 'tsx', 'spec.ts', 'spec.tsx'];
export const inventoryPath = fileURLToPath(new URL('../lint-rules/enforced-rules.json', import.meta.url));

const jsPluginAliases = new Map([
    ['eslint-js/', ''],
    ['ts-eslint/', '@typescript-eslint/'],
    ['rxjs/', '@smarttools/rxjs/'],
    ['import-x-js/', 'import-x/'],
    ['react-js/', 'react/'],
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
    const env = { ...config.env };
    const rules = { ...config.rules };
    for (const override of config.overrides ?? []) {
        if (override.files.some(glob => path.matchesGlob(relativeFile, glob))) {
            override.plugins?.forEach(plugin => plugins.add(plugin));
            Object.assign(env, override.env);
            Object.assign(rules, override.rules);
        }
    }
    const jsPlugins = new Set((config.jsPlugins ?? []).map(plugin => plugin.name));
    const runs = name => {
        const [prefix] = name.split('/');

        return !name.includes('/') || prefix === 'eslint' || jsPlugins.has(prefix) || plugins.has(prefix);
    };

    return {
        plugins: [...plugins].sort(),
        env,
        rules: Object.fromEntries(
            Object.entries(rules)
                .filter(([name, entry]) => runs(name) && isOn(entry))
                .sort(([left], [right]) => left.localeCompare(right))
        ),
    };
};

const addOwnedRule = (enforced, name, severity, owner) => {
    if (enforced.has(name)) {
        throw new Error(`${name} is enforced by both ${enforced.get(name).owner} and ${owner}`);
    }
    enforced.set(name, { severity, owner });
};

export const readOxlintConfig = async root => JSON.parse(await readFile(path.join(root, '.oxlintrc.json'), 'utf8'));

export const collectEnforcedRules = async (root, oxlintConfig) => {
    const eslint = new ESLint({ cwd: root });
    const inventory = {};
    for (const kind of lintFileKinds) {
        const file = probePath(root, kind);
        const enforced = new Map();
        const { rules: oxlintRules } = resolveOxlintConfig(oxlintConfig, path.relative(root, file));
        for (const [name, entry] of Object.entries(oxlintRules)) {
            addOwnedRule(enforced, toEslintName(name), severityOf(entry), 'oxlint');
        }
        const { rules: eslintRules } = await eslint.calculateConfigForFile(file);
        for (const [name, entry] of Object.entries(eslintRules).filter(([, value]) => isOn(value))) {
            addOwnedRule(enforced, name, severityOf(entry), 'eslint');
        }
        inventory[kind] = enforced;
    }
    const names = [...new Set(Object.values(inventory).flatMap(enforced => [...enforced.keys()]))].sort();

    return Object.fromEntries(
        names.map(name => [name, lintFileKinds.map(kind => inventory[kind].get(name)?.severity ?? 'off')])
    );
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const root = fileURLToPath(new URL('../', import.meta.url));
    const inventory = await collectEnforcedRules(root, await readOxlintConfig(root));
    if (process.argv.includes('--write')) {
        await writeFile(inventoryPath, `${JSON.stringify({ kinds: lintFileKinds, rules: inventory }, null, 4)}\n`);
    } else {
        process.stdout.write(`${JSON.stringify(inventory, null, 4)}\n`);
    }
}
