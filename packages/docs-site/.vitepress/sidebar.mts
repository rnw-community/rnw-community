import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';

import { catalog } from './catalog.mts';

import type { DefaultTheme } from 'vitepress';

interface Group {
    item: DefaultTheme.SidebarItem;
    files: string[];
}

const sectionOrder = ['getting-started', 'guides', 'platforms', 'api'];
const rank = (name: string): number => {
    const index = sectionOrder.indexOf(name);

    return index === -1 ? sectionOrder.length : index;
};

const pageTitle = (file: string): string =>
    (/^# (.+)$/mu.exec(readFileSync(file, 'utf8'))?.[1] ?? basename(file, '.md')).replaceAll('`', '');

const page = (path: string, name: string): Group => ({
    item: {
        text: pageTitle(join(catalog.packagesDir, path, name)),
        link: `/${path}/${name === 'index.md' ? '' : basename(name, '.md')}`,
    },
    files: [`${path}/${name}`],
});

function children(path: string, skipIndex: boolean): Group[] {
    const entries = readdirSync(join(catalog.packagesDir, path), { withFileTypes: true });
    const pages = entries
        .filter(entry => entry.isFile() && entry.name.endsWith('.md') && !(skipIndex && entry.name === 'index.md'))
        .map(entry => entry.name)
        .sort((a, b) => Number(b === 'index.md') - Number(a === 'index.md') || a.localeCompare(b))
        .map(name => page(path, name));
    const sections = entries
        .filter(entry => entry.isDirectory())
        .map(entry => entry.name)
        .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
        .map(name => section(`${path}/${name}`, name[0].toUpperCase() + name.slice(1).replaceAll('-', ' ')))
        .filter(group => group !== null);

    return [...pages, ...sections];
}

function section(path: string, fallbackText: string): Group | null {
    const index = existsSync(join(catalog.packagesDir, path, 'index.md')) ? page(path, 'index.md') : null;
    const nested = children(path, index !== null);
    if (index === null && nested.length === 0) {
        return null;
    }

    return {
        item: {
            text: index?.item.text ?? fallbackText,
            ...(index ? { link: index.item.link } : {}),
            ...(nested.length ? { collapsed: true, items: nested.map(group => group.item) } : {}),
        },
        files: [...(index?.files ?? []), ...nested.flatMap(group => group.files)],
    };
}

function packageGroup(dir: string, link: string): Group {
    const docs = existsSync(join(catalog.packagesDir, dir, 'docs')) ? children(`${dir}/docs`, false) : [];
    const files = [`${dir}/readme.md`, ...docs.flatMap(group => group.files)];

    return docs.length
        ? { item: { text: dir, link, collapsed: true, items: docs.map(group => group.item) }, files }
        : { item: { text: dir, link }, files };
}

const groups = catalog.categories.map(({ title, items }) => ({
    title,
    packages: items.map(({ dir, link }) => packageGroup(dir, link)),
}));

export const navigation = {
    sidebar: groups.map(({ title, packages }): DefaultTheme.SidebarItem => ({
        text: title,
        collapsed: true,
        items: packages.map(group => group.item),
    })),
    files: groups.flatMap(({ packages }) => packages.flatMap(group => group.files)),
};
