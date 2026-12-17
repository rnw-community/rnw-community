import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitepress';

import { githubSlug } from '../../../scripts/markdown-links.mjs';
import { writeArtifacts } from './artifacts.mts';
import { catalog } from './catalog.mts';
import { repoUrl, resolveSiteHref } from './links.mts';
import { navigation } from './sidebar.mts';

const siteUrl = process.env['DOCS_SITE_URL'] || 'https://rnw-community.github.io/rnw-community/';
const site = new URL(siteUrl.endsWith('/') ? siteUrl : `${siteUrl}/`);
const vitepressEntry = fileURLToPath(import.meta.resolve('vitepress'));
const packageReadme = /^([^/]+)\/readme\.md$/u;
const pagePath = (path: string): string => path.replace(/(^|\/)index\.md$|\.md$/u, '$1');

export default defineConfig({
    title: 'rnw-community',
    description: 'TypeScript libraries for NestJS, React, React Native and React Native Web.',
    base: site.pathname,
    srcDir: '..',
    srcExclude: catalog.excluded,
    rewrites: path => (path === 'docs-site/index.md' ? 'index.md' : path.replace(packageReadme, '$1/index.md')),
    cleanUrls: true,
    lastUpdated: true,
    sitemap: { hostname: site.href },
    head: [['link', { rel: 'icon', href: `${site.pathname}icon.png` }]],
    transformPageData(page) {
        if (packageReadme.test(page.filePath)) {
            page.description = catalog.descriptions.get(dirname(page.filePath)) ?? page.description;
        }
    },
    transformHead({ pageData, siteData }) {
        if (pageData.isNotFound) {
            return [];
        }
        const url = new URL(pagePath(pageData.relativePath), site).href;

        return [
            ['link', { rel: 'canonical', href: url }],
            ['meta', { property: 'og:title', content: pageData.title || siteData.title }],
            ['meta', { property: 'og:description', content: pageData.description || siteData.description }],
            ['meta', { property: 'og:url', content: url }],
            ['meta', { property: 'og:type', content: 'website' }],
            ['meta', { property: 'og:site_name', content: siteData.title }],
            ['meta', { property: 'og:image', content: `${site}icon.png` }],
            ['meta', { name: 'twitter:card', content: 'summary' }],
        ];
    },
    buildEnd({ outDir }) {
        writeArtifacts(outDir, site);
    },
    vite: {
        plugins: [
            {
                name: 'resolve-vue-from-vitepress',
                enforce: 'pre',
                resolveId(id, _importer, options) {
                    return /^vue(\/|$)/u.test(id) ? this.resolve(id, vitepressEntry, { ...options, skipSelf: true }) : null;
                },
            },
        ],
    },
    markdown: {
        anchor: { slugify: githubSlug },
        config: md => {
            md.core.ruler.push('github-markdown-compat', state => {
                const sourceFile: string = state.env.realPath ?? state.env.path;
                for (const token of state.tokens.flatMap(blockToken => blockToken.children ?? [])) {
                    const href = token.type === 'link_open' ? token.attrGet('href') : null;
                    if (href !== null) {
                        token.attrSet('href', resolveSiteHref(href, sourceFile));
                    }
                    if (token.type === 'code_inline') {
                        token.attrSet('v-pre', '');
                    }
                }
            });
        },
    },
    themeConfig: {
        sidebar: navigation.sidebar,
        nav: [
            { text: 'Packages', link: '/' },
            { text: 'llms.txt', link: `${site.pathname}llms.txt` },
        ],
        search: {
            provider: 'local',
            options: {
                _render(source, env, md) {
                    const html = md.render(source, env);
                    return env.frontmatter?.['search'] === false
                        ? ''
                        : html.replace(/<a (?!class="header-anchor")[^>]*>(.*?)<\/a>/gu, '$1');
                },
            },
        },
        outline: 'deep',
        socialLinks: [{ icon: 'github', link: repoUrl }],
        editLink: {
            pattern: `${repoUrl}/edit/master/packages/:path`,
            text: 'Edit this page on GitHub',
        },
        notFound: {
            title: 'Page not found',
            quote: 'Search for a package or return to the catalog to find its documentation.',
            linkText: 'Browse packages',
        },
    },
});
