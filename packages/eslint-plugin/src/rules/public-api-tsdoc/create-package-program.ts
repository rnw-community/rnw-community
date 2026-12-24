import { dirname } from 'node:path';

import ts from 'typescript';

import { isDefined } from '@rnw-community/shared';

const programCache = new Map<string, ts.Program>();
const lintedTexts = new Map<string, string>();

const readCompilerOptions = (packageDir: string): ts.CompilerOptions => {
    const configFile = ts.findConfigFile(packageDir, fileName => ts.sys.fileExists(fileName));

    if (!isDefined(configFile)) {
        return {};
    }
    const sourceFile = ts.readJsonConfigFile(configFile, fileName => ts.sys.readFile(fileName));

    return ts.parseJsonSourceFileConfigFileContent(sourceFile, ts.sys, dirname(configFile)).options;
};

const createHost = (options: ts.CompilerOptions): ts.CompilerHost => {
    const host = ts.createCompilerHost(options, true);

    return {
        ...host,
        getSourceFile: (fileName, languageVersion) => {
            const text = lintedTexts.get(fileName) ?? host.readFile(fileName);

            return isDefined(text) ? ts.createSourceFile(fileName, text, languageVersion, true) : void 0;
        },
        resolveModuleNameLiterals: (literals, containingFile, ...[redirect, resolutionOptions, sourceFile]) =>
            literals.map(literal => {
                const mode = ts.getModeForUsageLocation(sourceFile, literal, resolutionOptions);
                const { resolvedModule } = ts.resolveModuleName(
                    literal.text,
                    containingFile,
                    resolutionOptions,
                    host,
                    void 0,
                    redirect,
                    mode
                );

                return { resolvedModule: resolvedModule?.isExternalLibraryImport === true ? void 0 : resolvedModule };
            }),
    };
};

/*
 * Only ESLint with typed linting passes a TypeScript program to a plugin. Exports and type references resolve through
 * the package's own files, so this program leaves out the standard library and every installed package.
 */
const buildProgram = (packageDir: string, entryFiles: readonly string[]): ts.Program => {
    const options = { ...readCompilerOptions(packageDir), composite: false, incremental: false, noLib: true, types: [] };

    return ts.createProgram({ rootNames: entryFiles, options, host: createHost(options) });
};

export const createPackageProgram = (
    packageDir: string,
    entryFiles: readonly string[],
    lintedFile: { readonly name: string; readonly text: string }
): ts.Program => {
    const cached = programCache.get(packageDir);
    const cachedText = cached?.getSourceFile(lintedFile.name)?.text;

    if (isDefined(cached) && (cachedText ?? lintedFile.text) === lintedFile.text) {
        return cached;
    }
    // `--fix` and editors lint text that is not on disk yet
    lintedTexts.set(lintedFile.name, lintedFile.text);
    const program = buildProgram(packageDir, entryFiles);
    programCache.set(packageDir, program);

    return program;
};
