import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { PackageInfoInterface } from './package-info.interface';
import type { PackageManifestInterface } from './package-manifest.interface';

const packageCache = new Map<string, PackageInfoInterface | undefined>();

const readManifest = (dir: string): PackageManifestInterface =>
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- JSON.parse returns any; package.json is trusted to match the manifest shape
    JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as PackageManifestInterface;

export const findPackage = (fileName: string): PackageInfoInterface | undefined => {
    const dir = dirname(fileName);

    if (!packageCache.has(dir)) {
        const parentDir = dirname(dir);

        if (existsSync(join(dir, 'package.json'))) {
            packageCache.set(dir, { dir, manifest: readManifest(dir) });
        } else {
            packageCache.set(dir, parentDir === dir ? void 0 : findPackage(dir));
        }
    }

    return packageCache.get(dir);
};
