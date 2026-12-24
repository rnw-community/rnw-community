import type ts from 'typescript';

export const requireCompilerApi = (compiler: Partial<Pick<typeof ts, 'createProgram' | 'version'>>): void => {
    if (typeof compiler.createProgram !== 'function') {
        throw new TypeError(
            `public-api-tsdoc needs the compiler API of TypeScript 5 or 6, which typescript@${compiler.version ?? 'unknown'} does not have. Install typescript@6 next to the linter.`
        );
    }
};
