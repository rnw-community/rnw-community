import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

import { createMarkdownRenderer } from 'vitepress';

import { catalog } from './catalog.mts';
import { links } from './links.mts';
import { navigation } from './sidebar.mts';

import type { MarkdownRenderer } from 'vitepress';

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
            ? `${links.toPosix(relative(dirname(sourceFile), located.doc))}${located.hash}`
            : `${new URL(links.packagesPath(located.doc), mode).href}${located.hash}`;
    });
}

function destinationsOf(md: MarkdownRenderer, markdown: string): string[] {
    const env: { references?: Record<string, { href: string }> } = {};
    const destinations = md
        .parse(markdown, env)
        .flatMap(token => token.children ?? [])
        .flatMap(token => [
            token.type === 'link_open' ? token.attrGet('href') : null,
            token.type === 'image' ? token.attrGet('src') : null,
        ])
        .filter(destination => destination !== null);

    return [...destinations, ...Object.values(env.references ?? {}).map(reference => reference.href)];
}

function assertResolves(outDir: string, name: string, destination: string): void {
    const target = resolve(dirname(join(outDir, name)), decodeURI(links.splitHash(destination)[0]));
    const fromOut = relative(outDir, target);
    const isInside = fromOut !== '..' && !fromOut.startsWith(`..${sep}`) && !isAbsolute(fromOut);
    const stats = isInside && existsSync(target) ? statSync(target) : null;
    if (!stats || !(stats.isFile() || (stats.isDirectory() && existsSync(join(target, 'index.html'))))) {
        throw new Error(`Emitted ${name} links to missing ${destination}`);
    }
}

async function assertEmittedLinks(outDir: string): Promise<void> {
    const md = await createMarkdownRenderer(outDir);
    md.core.ruler.disable(['github-markdown-compat', 'anchor'], true);
    for (const name of readdirSync(outDir, { recursive: true, encoding: 'utf8' })) {
        if (/\.(md|txt)$/u.test(name)) {
            const isRootIndex = name === 'llms.txt' || name === 'llms-full.txt';
            for (const destination of destinationsOf(md, readFileSync(join(outDir, name), 'utf8')).filter(
                links.isRelative
            )) {
                if (isRootIndex) {
                    throw new Error(`Emitted ${name} keeps the relative link ${destination}`);
                }
                if (!destination.startsWith('#')) {
                    assertResolves(outDir, name, destination);
                }
            }
        }
    }
}

export async function writeArtifacts(outDir: string, site: URL): Promise<void> {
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
    await assertEmittedLinks(outDir);
}
