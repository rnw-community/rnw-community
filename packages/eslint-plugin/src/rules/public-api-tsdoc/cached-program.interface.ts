import type ts from 'typescript';

export interface CachedProgramInterface {
    readonly program: ts.Program;
    readonly missingModules: readonly (() => boolean)[];
}
