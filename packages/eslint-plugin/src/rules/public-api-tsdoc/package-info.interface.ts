import type { PackageManifestInterface } from './package-manifest.interface';

export interface PackageInfoInterface {
    readonly dir: string;
    readonly manifest: PackageManifestInterface;
}
