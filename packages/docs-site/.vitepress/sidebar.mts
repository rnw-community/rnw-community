import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';

import { catalog } from './catalog.mts';

import type { DefaultTheme } from 'vitepress';

const files: string[] = [];
const sectionOrder = ['getting-started', 'guides', 'platforms', 'api'];
const rank = (name: string): number => {
    const index = sectionOrder.indexOf(name);

    return index === -1 ? sectionOrder.length : index;
};

const pageTitle = (file: string): string =>
    (/^# (.+)$/mu.exec(readFileSync(file, 'utf8'))?.[1] ?? basename(file, '.md')).replaceAll('`', '');

function docsSidebar(path: string): DefaultTheme.SidebarItem[] {
    const dir = join(catalog.packagesDir, path);
    if (!existsSync(dir)) {
        return [];
    }

    const entries = readdirSync(dir, { withFileTypes: true });
    const sections = entries
        .filter(entry => entry.isDirectory())
        .map(entry => entry.name)
        .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
        .map(name => {
            const index = join(dir, name, 'index.md');
            const text = existsSync(index) ? pageTitle(index) : name[0].toUpperCase() + name.slice(1).replaceAll('-', ' ');

            return { text, collapsed: true, items: docsSidebar(`${path}/${name}`) };
        })
        .filter(section => section.items.length > 0);
    const pages = entries
        .map(entry => entry.name)
        .filter(name => name.endsWith('.md'))
        .sort((a, b) => Number(b === 'index.md') - Number(a === 'index.md') || a.localeCompare(b))
        .map(name => {
            files.push(`${path}/${name}`);

            return {
                text: pageTitle(join(dir, name)),
                link: `/${path}/${name === 'index.md' ? '' : basename(name, '.md')}`,
            };
        });

    return [...sections, ...pages];
}

const sidebar: DefaultTheme.SidebarItem[] = catalog.categories.map(({ title, items }) => ({
    text: title,
    collapsed: true,
    items: items.map(({ dir, link }) => {
        files.push(`${dir}/readme.md`);
        const docs = docsSidebar(`${dir}/docs`);

        return docs.length ? { text: dir, link, collapsed: true, items: docs } : { text: dir, link };
    }),
}));

export const navigation = { sidebar, files };
