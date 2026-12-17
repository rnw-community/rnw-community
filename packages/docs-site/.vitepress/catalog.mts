import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const packagesDir = fileURLToPath(new URL('../../', import.meta.url));
const rootIndex = readFileSync(join(packagesDir, '../llms.txt'), 'utf8');
const published = new Set<string>();
const excluded = ['*/!(docs)/**/*', '!(docs-site)/!(readme).md', 'docs-site/!(index).md'];
const packageBullet = /^- \[(@rnw-community\/[^\]]+)\]\(packages\/([^/]+)\/llms\.txt\): (.+?)(?: Docs:.*)?$/u;

for (const dir of readdirSync(packagesDir)) {
    const manifest = join(packagesDir, dir, 'package.json');
    if (existsSync(manifest) && !JSON.parse(readFileSync(manifest, 'utf8')).private) {
        published.add(dir);
    } else if (dir !== 'docs-site') {
        excluded.push(`${dir}/**`);
    }
}

const categories = rootIndex
    .split(/^## /mu)
    .slice(1)
    .map(section => {
        const [title, ...lines] = section.split('\n');
        const items = lines
            .join('\n')
            .split(/\n(?=- )/u)
            .map(bullet => packageBullet.exec(bullet.replace(/\s+/gu, ' ').trim()))
            .filter(match => match !== null)
            .map(([, name, dir, text]) => ({ name, dir, text: text.replaceAll('`', ''), link: `/${dir}/` }))
            .filter(item => published.has(item.dir));

        return { title, items };
    })
    .filter(category => category.items.length > 0);

const dirs = categories.flatMap(category => category.items.map(item => item.dir));
for (const dir of published) {
    if (dirs.filter(name => name === dir).length !== 1) {
        throw new Error(`Expected one entry for ${dir} in the root llms.txt`);
    }
}

const descriptions = new Map(categories.flatMap(category => category.items.map(item => [item.dir, item.text])));

export const catalog = { packagesDir, rootIndex, published, excluded, categories, dirs, descriptions };
