import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

import { EXTERNAL_LINK, MARKDOWN_LINK } from '../../../scripts/markdown-links.mjs';
import { catalog } from './catalog.mts';
import { repoPath, repoUrl } from './links.mts';
import { navigation } from './sidebar.mts';

const mapLinks = (text: string, replace: (target: string) => string): string => {
    let inFence = false;

    return text
        .split('\n')
        .map(line => {
            if (/^\s*(```|~~~)/u.test(line)) {
                inFence = !inFence;

                return line;
            }

            return inFence
                ? line
                : line.replace(MARKDOWN_LINK, (link, target: string) => link.replace(`(${target})`, `(${replace(target)})`));
        })
        .join('\n');
};

const splitTarget = (target: string): [string, string] => {
    const hashAt = target.indexOf('#');

    return hashAt === -1 ? [target, ''] : [target.slice(0, hashAt), target.slice(hashAt)];
};

const isRelative = (target: string): boolean =>
    !EXTERNAL_LINK.test(target) && !target.startsWith('#') && !target.startsWith('/');

function rawFiles(): string[] {
    const files = navigation.files.map(file => join(catalog.packagesDir, file));
    for (const dir of catalog.dirs) {
        for (const name of ['llms.txt', 'llms-full.txt']) {
            if (existsSync(join(catalog.packagesDir, dir, name))) {
                files.push(join(catalog.packagesDir, dir, name));
            }
        }
    }

    return files;
}

function assertRawLinks(files: string[]): void {
    for (const file of files) {
        mapLinks(readFileSync(file, 'utf8'), target => {
            if (isRelative(target) && !existsSync(resolve(dirname(file), decodeURI(splitTarget(target)[0])))) {
                throw new Error(`Raw file ${file} links to missing ${target}`);
            }

            return target;
        });
    }
}

export function writeArtifacts(outDir: string, site: URL): void {
    const sources = rawFiles();
    const copied = new Set(sources);
    const emitted = sources.map(source => join(outDir, relative(catalog.packagesDir, source)));

    sources.forEach((source, index) => {
        const raw = mapLinks(readFileSync(source, 'utf8'), target => {
            if (!isRelative(target)) {
                return target;
            }
            const [path, hash] = splitTarget(target);
            const targetFile = resolve(dirname(source), decodeURI(path));
            if (!existsSync(targetFile)) {
                throw new Error(`Dead link "${target}" in ${relative(catalog.packagesDir, source)}`);
            }

            return copied.has(targetFile) ? target : `${repoUrl}/blob/master/${repoPath(targetFile)}${hash}`;
        });
        mkdirSync(dirname(emitted[index]), { recursive: true });
        writeFileSync(emitted[index], raw);
    });

    const rootLlms = mapLinks(catalog.rootIndex, target => {
        if (!isRelative(target)) {
            return target;
        }
        const match = /^packages\/([^/]+)\/(readme\.md|llms(?:-full)?\.txt)(#.*)?$/u.exec(target);

        return match && catalog.published.has(match[1])
            ? new URL(target.slice('packages/'.length), site).href
            : `${repoUrl}/blob/master/${target}`;
    });
    const fullText = navigation.files
        .map(file => `# FILE: packages/${file}\n\n${readFileSync(join(catalog.packagesDir, file), 'utf8')}`)
        .join('\n\n');
    writeFileSync(join(outDir, 'llms.txt'), rootLlms);
    writeFileSync(join(outDir, 'llms-full.txt'), fullText);
    writeFileSync(join(outDir, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${site}sitemap.xml\n`);
    copyFileSync(join(catalog.packagesDir, '../.github/icon.png'), join(outDir, 'icon.png'));
    assertRawLinks(emitted);
}
