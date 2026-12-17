import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

import { catalog } from './catalog.mts';
import { links } from './links.mts';
import { navigation } from './sidebar.mts';

function rawSources(): string[] {
    const sources = navigation.files.map(file => join(catalog.packagesDir, file));
    for (const dir of catalog.dirs) {
        for (const name of ['llms.txt', 'llms-full.txt']) {
            if (existsSync(join(catalog.packagesDir, dir, name))) {
                sources.push(join(catalog.packagesDir, dir, name));
            }
        }
    }

    return sources;
}

function rewriteRawLinks(content: string, sourceFile: string, mode: 'relative' | URL, copied: Set<string>): string {
    return links.mapLinks(content, target => {
        if (!links.isRelative(target) || (target.startsWith('#') && mode === 'relative')) {
            return target;
        }
        const located = links.locate(target, sourceFile);
        if (!copied.has(located.doc)) {
            return links.githubUrl(located);
        }

        return mode === 'relative'
            ? `${relative(dirname(sourceFile), located.doc).split(sep).join('/')}${located.hash}`
            : `${new URL(links.packagesPath(located.doc), mode).href}${located.hash}`;
    });
}

function assertEmittedLinks(outDir: string): void {
    for (const name of readdirSync(outDir, { recursive: true, encoding: 'utf8' })) {
        if (/\.(md|txt)$/u.test(name)) {
            const file = join(outDir, name);
            links.mapLinks(readFileSync(file, 'utf8'), target => {
                if (links.isRelative(target) && !existsSync(resolve(dirname(file), decodeURI(links.splitHash(target)[0])))) {
                    throw new Error(`Emitted ${name} links to missing ${target}`);
                }

                return target;
            });
        }
    }
}

export function writeArtifacts(outDir: string, site: URL): void {
    const sources = rawSources();
    const copied = new Set(sources);

    for (const source of sources) {
        const target = join(outDir, relative(catalog.packagesDir, source));
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, rewriteRawLinks(readFileSync(source, 'utf8'), source, 'relative', copied));
    }

    const rootIndex = join(catalog.packagesDir, '../llms.txt');
    const fullText = navigation.files
        .map(file => {
            const source = join(catalog.packagesDir, file);

            return `# FILE: packages/${file}\n\n${rewriteRawLinks(readFileSync(source, 'utf8'), source, site, copied)}`;
        })
        .join('\n\n');
    writeFileSync(join(outDir, 'llms.txt'), rewriteRawLinks(catalog.rootIndex, rootIndex, site, copied));
    writeFileSync(join(outDir, 'llms-full.txt'), fullText);
    writeFileSync(join(outDir, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${site}sitemap.xml\n`);
    copyFileSync(join(catalog.packagesDir, '../.github/icon.png'), join(outDir, 'icon.png'));
    assertEmittedLinks(outDir);
}
