import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

import typedLintConfig from '../typed-lint.config.mjs';

export const lintFileKinds = ['ts', 'tsx', 'spec.ts', 'spec.tsx'];
export const inventoryPath = fileURLToPath(new URL('../lint-rules/enforced-rules.json', import.meta.url));

const jsPluginAliases = new Map([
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

export const readOxlintCatalog = root => {
    const output = execFileSync(process.execPath, ['lint', '--no-script', '--rules', '--format', 'json'], {
        cwd: root,
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
    });

    // the rules an .oxlintrc.json configuration can reach
    return JSON.parse(output).filter(rule => rule.modes.includes('oxlint'));
};

export const resolveOxlintConfig = (config, relativeFile, catalog) => {
    const plugins = new Set(config.plugins ?? []);
    const overrides = [];
    for (const override of config.overrides ?? []) {
        const matches = glob => path.matchesGlob(relativeFile, glob);
        if (override.files.some(matches) && !override.excludeFiles?.some(matches)) {
            override.plugins?.forEach(plugin => plugins.add(plugin));
            overrides.push(override.rules);
        }
    }
    const rules = Object.fromEntries(
        catalog
            .filter(rule => rule.scope === 'eslint' || plugins.has(rule.scope))
            .filter(rule => config.categories?.[rule.category])
            .map(rule => [
                rule.scope === 'eslint' ? rule.value : `${rule.scope}/${rule.value}`,
                config.categories[rule.category],
            ])
    );
    const explicit = Object.assign({}, config.rules, ...overrides);
    for (const [name, entry] of Object.entries(explicit)) {
        rules[name.replace(/^eslint\//u, '')] = entry;
    }
    const jsPlugins = new Set((config.jsPlugins ?? []).map(plugin => plugin.name));
    const runs = name => {
        const [prefix] = name.split('/');

        // the bun:test rules run without being listed under "plugins"
        return (
            !name.includes('/') || ['eslint', 'bun:test'].includes(prefix) || jsPlugins.has(prefix) || plugins.has(prefix)
        );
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

export const resolveTypedRules = relativeFile =>
    Object.assign(
        {},
        ...typedLintConfig
            .filter(({ files, rules }) => rules && files.some(glob => path.matchesGlob(relativeFile, glob)))
            .map(({ rules }) => rules)
    );

export const readOxlintConfig = async root => JSON.parse(await readFile(path.join(root, '.oxlintrc.json'), 'utf8'));

export const collectEnforcedRules = (root, oxlintConfig, catalog) => {
    const enforcedByKind = [];
    for (const kind of lintFileKinds) {
        const file = probePath(root, kind);
        const enforced = new Map();
        for (const [name, entry] of Object.entries(resolveOxlintConfig(oxlintConfig, path.relative(root, file), catalog))) {
            addOwnedRule(enforced, toEslintName(name), {
                owner: '.oxlintrc.json',
                severity: severityOf(entry),
                options: optionsOf(entry),
            });
        }
        for (const [name, entry] of Object.entries(resolveTypedRules(path.relative(root, file)))) {
            addOwnedRule(enforced, name, {
                owner: 'typed-lint.config.mjs',
                severity: severityOf(entry),
                options: optionsOf(entry),
            });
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
    const inventory = collectEnforcedRules(root, await readOxlintConfig(root), readOxlintCatalog(root));
    if (process.argv.includes('--write')) {
        await writeFile(inventoryPath, `${JSON.stringify({ kinds: lintFileKinds, ...inventory }, null, 4)}\n`);
        execFileSync(process.execPath, ['fmt', '--no-script', inventoryPath], { cwd: root, stdio: 'inherit' });
    } else {
        process.stdout.write(`${JSON.stringify(inventory, null, 4)}\n`);
    }
}
