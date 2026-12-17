import { copyFileSync, cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { EXTERNAL_LINK, MARKDOWN_LINK } from '../../../scripts/markdown-links.mjs';
import { catalog } from './catalog.mts';
import { navigation } from './sidebar.mts';

export function writeArtifacts(outDir: string, site: URL, repoUrl: string) {
    const index = catalog.rootIndex.replace(MARKDOWN_LINK, (link, target) => {
        if (EXTERNAL_LINK.test(target)) {
            return link;
        }
        const match = /^packages\/([^/]+)\/(readme\.md|llms(?:-full)?\.txt)(#.*)?$/u.exec(target);
        const url =
            match && catalog.published.has(match[1])
                ? new URL(target.slice('packages/'.length), site).href
                : `${repoUrl}/blob/master/${target}`;

        return link.replace(`(${target})`, `(${url})`);
    });

    for (const dir of catalog.dirs) {
        for (const name of ['readme.md', 'llms.txt', 'llms-full.txt', 'docs']) {
            const source = join(catalog.packagesDir, dir, name);
            if (existsSync(source)) {
                cpSync(source, join(outDir, dir, name), { recursive: true });
            }
        }
    }

    const fullText = navigation.files
        .map(file => `# FILE: packages/${file}\n\n${readFileSync(join(catalog.packagesDir, file), 'utf8')}`)
        .join('\n\n');
    writeFileSync(join(outDir, 'llms.txt'), index);
    writeFileSync(join(outDir, 'llms-full.txt'), fullText);
    writeFileSync(join(outDir, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${site}sitemap.xml\n`);
    copyFileSync(join(catalog.packagesDir, '../.github/icon.png'), join(outDir, 'icon.png'));
}
