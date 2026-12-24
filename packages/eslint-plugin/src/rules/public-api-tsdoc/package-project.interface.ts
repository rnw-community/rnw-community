import type ts from 'typescript';

export interface PackageProjectInterface {
    readonly options: ts.CompilerOptions;
    readonly declarationFiles: readonly string[];
}
