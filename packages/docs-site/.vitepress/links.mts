import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

import { EXTERNAL_LINK, collectAnchors } from '../../../scripts/markdown-links.mjs';
import { catalog } from './catalog.mts';

export const repoUrl = 'https://github.com/rnw-community/rnw-community';
export const repoPath = (file: string): string => toPosix(relative(join(catalog.packagesDir, '..'), file));

const githubPackage =
    /^https:\/\/github\.com\/rnw-community\/rnw-community\/(?:blob|tree)\/master\/packages\/([^/#]+)(?:\/readme\.md)?\/?(#.*)?$/u;
const packageReadme = /^([^/]+)\/readme\.md$/u;
const anchorCache = new Map<string, Set<string>>();

function toPosix(path: string): string {
    return path.split(sep).join('/');
}

function anchorsOf(file: string): Set<string> {
    const cached = anchorCache.get(file) ?? collectAnchors(readFileSync(file, 'utf8'));
    anchorCache.set(file, cached);

    return cached;
}

export function resolveSiteHref(href: string, sourceFile: string): string {
    const pkg = githubPackage.exec(href);
    if (pkg && catalog.published.has(pkg[1])) {
        return `/${pkg[1]}/${pkg[2] ?? ''}`;
    }
    if (EXTERNAL_LINK.test(href) || href.startsWith('/')) {
        return href;
    }
    const hashAt = href.indexOf('#');
    const target = hashAt === -1 ? href : href.slice(0, hashAt);
    const hash = hashAt === -1 ? '' : href.slice(hashAt);
    const targetFile = target === '' ? sourceFile : resolve(dirname(sourceFile), decodeURI(target));
    const source = toPosix(relative(catalog.packagesDir, sourceFile));
    if (!existsSync(targetFile)) {
        throw new Error(`Dead link "${href}" in ${source}`);
    }
    if (hash.length > 1 && targetFile.endsWith('.md') && !anchorsOf(targetFile).has(decodeURIComponent(hash.slice(1)))) {
        throw new Error(`Missing heading for "${href}" in ${source}`);
    }
    if (target === '') {
        return href;
    }
    const path = toPosix(relative(catalog.packagesDir, targetFile));
    if (catalog.published.has(path.split('/')[0]) && (packageReadme.test(path) || /^[^/]+\/docs\/.+\.md$/u.test(path))) {
        return `/${path.replace(packageReadme, '$1/')}${hash}`;
    }

    return `${repoUrl}/blob/master/${repoPath(targetFile)}${hash}`;
}
