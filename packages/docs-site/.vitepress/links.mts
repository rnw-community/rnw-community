import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

import { EXTERNAL_LINK, collectAnchors } from '../../../scripts/markdown-links.mjs';

import { catalog } from './catalog.mts';

interface Located {
    file: string;
    doc: string;
    isDirectory: boolean;
    hash: string;
}

const repoUrl = 'https://github.com/rnw-community/rnw-community';
const repoRoot = join(catalog.packagesDir, '..');
const githubPackage =
    /^https:\/\/github\.com\/rnw-community\/rnw-community\/(?:blob|tree)\/master\/packages\/([^/#]+)(?:\/readme\.md)?\/?(#.*)?$/u;
const packageReadme = /^([^/]+)\/readme\.md$/u;
const linkOrCode =
    /^[ \t]*(```|~~~)[\s\S]*?^[ \t]*\1[^\n]*$|(`+)(?!`)(?:(?!\n[ \t]*\n)[\s\S])*?(?<!`)\2(?!`)|\]\([ \t]*(<[^>\n]*>|[^)\s]+)|^ {0,3}\[[^\]\n]+\]:[ \t]*(<[^>\n]*>|\S+)/gmu;
const anchorCache = new Map<string, Set<string>>();

const toPosix = (path: string): string => path.split(sep).join('/');
const packagesPath = (file: string): string => toPosix(relative(catalog.packagesDir, file));
const isRelative = (target: string): boolean => !EXTERNAL_LINK.test(target) && !target.startsWith('/');
const splitHash = (target: string): [string, string] => {
    const hashAt = target.indexOf('#');

    return hashAt === -1 ? [target, ''] : [target.slice(0, hashAt), target.slice(hashAt)];
};

const pagePath = (path: string): string => path.replace(packageReadme, '$1/').replace(/(^|\/)index\.md$|\.md$/u, '$1');

function mapLinks(text: string, replace: (target: string) => string): string {
    return text.replace(linkOrCode, (match, _fence?: string, _ticks?: string, inline?: string, definition?: string) => {
        const destination = inline ?? definition;
        if (destination === undefined) {
            return match;
        }
        const wrapped = destination.startsWith('<');
        const mapped = replace(wrapped ? destination.slice(1, -1) : destination);

        return `${match.slice(0, -destination.length)}${wrapped ? `<${mapped}>` : mapped}`;
    });
}

function anchorsOf(file: string): Set<string> {
    const cached = anchorCache.get(file) ?? collectAnchors(readFileSync(file, 'utf8'));
    anchorCache.set(file, cached);

    return cached;
}

function assertFragment(doc: string, hash: string, href: string, sourceFile: string): void {
    if (hash.length > 1 && doc.endsWith('.md') && !anchorsOf(doc).has(decodeURIComponent(hash.slice(1)))) {
        throw new Error(`Missing heading for "${href}" in ${packagesPath(sourceFile)}`);
    }
}

function locate(href: string, sourceFile: string): Located {
    const [path, hash] = splitHash(href);
    const file = path === '' ? sourceFile : resolve(dirname(sourceFile), decodeURI(path));
    const fromRoot = relative(repoRoot, file);
    if (fromRoot.startsWith('..') || isAbsolute(fromRoot)) {
        throw new Error(`Link "${href}" in ${packagesPath(sourceFile)} leaves the repository`);
    }
    if (!existsSync(file)) {
        throw new Error(`Dead link "${href}" in ${packagesPath(sourceFile)}`);
    }
    const isDirectory = statSync(file).isDirectory();
    const doc = isDirectory ? (['readme.md', 'index.md'].map(name => join(file, name)).find(existsSync) ?? file) : file;
    assertFragment(doc, hash, href, sourceFile);

    return { file, doc, isDirectory, hash };
}

function isPage(doc: string): boolean {
    const path = packagesPath(doc);

    return catalog.published.has(path.split('/')[0]) && (packageReadme.test(path) || /^[^/]+\/docs\/.+\.md$/u.test(path));
}

function githubUrl({ file, isDirectory, hash }: Located): string {
    return `${repoUrl}/${isDirectory ? 'tree' : 'blob'}/master/${toPosix(relative(repoRoot, file))}${hash}`;
}

function resolveSiteHref(href: string, sourceFile: string): string {
    const pkg = githubPackage.exec(href);
    if (pkg && catalog.published.has(pkg[1])) {
        const hash = pkg[2] ?? '';
        assertFragment(join(catalog.packagesDir, pkg[1], 'readme.md'), hash, href, sourceFile);

        return `/${pkg[1]}/${hash}`;
    }
    if (!isRelative(href)) {
        return href;
    }
    const located = locate(href, sourceFile);
    if (href === '' || href.startsWith('#')) {
        return href;
    }

    return isPage(located.doc) ? `/${pagePath(packagesPath(located.doc))}${located.hash}` : githubUrl(located);
}

export const links = {
    repoUrl,
    isRelative,
    splitHash,
    toPosix,
    pagePath,
    packagesPath,
    mapLinks,
    locate,
    githubUrl,
    resolveSiteHref,
};
