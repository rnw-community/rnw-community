import { dirname, sep } from 'node:path';

import ts from 'typescript';

import { isDefined } from '@rnw-community/shared';

import { requireCompilerApi } from './require-compiler-api';

const programCache = new Map<string, ts.Program>();
const optionsCache = new Map<string, ts.CompilerOptions>();
const sourceFileCache = new Map<string, ts.SourceFile>();
const lintedTexts = new Map<string, string>();

const parseConfig = (configFile: string): ts.ParsedCommandLine =>
    ts.parseJsonSourceFileConfigFileContent(
        ts.readJsonConfigFile(configFile, fileName => ts.sys.readFile(fileName)),
        ts.sys,
        dirname(configFile)
    );

// A tsconfig that only lists `references` leaves the options to the project that includes the entry files
const readCompilerOptions = (packageDir: string, entryFiles: readonly string[]): ts.CompilerOptions => {
    const configFile = ts.findConfigFile(packageDir, fileName => ts.sys.fileExists(fileName));

    if (!isDefined(configFile)) {
        return {};
    }
    const entryPaths = new Set(entryFiles.map(entryFile => entryFile.split(sep).join('/')));
    const includesEntry = ({ fileNames }: ts.ParsedCommandLine): boolean =>
        fileNames.some(fileName => entryPaths.has(fileName));
    const config = parseConfig(configFile);
    const project = includesEntry(config)
        ? config
        : config.projectReferences
              ?.map(reference => ts.resolveProjectReferencePath(reference))
              .filter(fileName => ts.sys.fileExists(fileName))
              .map(parseConfig)
              .find(includesEntry);

    return (project ?? config).options;
};

// TypeScript loads `.tsx` files only when `jsx` has a value
const getCompilerOptions = (packageDir: string, entryFiles: readonly string[]): ts.CompilerOptions => {
    const options = optionsCache.get(packageDir) ?? {
        ...readCompilerOptions(packageDir, entryFiles),
        composite: false,
        incremental: false,
        jsx: ts.JsxEmit.Preserve,
        noLib: true,
        types: [],
    };
    optionsCache.set(packageDir, options);

    return options;
};

const getSourceFile = (
    fileName: string,
    text: string,
    languageVersion: ts.CreateSourceFileOptions | ts.ScriptTarget
): ts.SourceFile => {
    const cached = sourceFileCache.get(fileName);
    const sourceFile = cached?.text === text ? cached : ts.createSourceFile(fileName, text, languageVersion, true);
    sourceFileCache.set(fileName, sourceFile);

    return sourceFile;
};

const createHost = (options: ts.CompilerOptions): ts.CompilerHost => {
    const host = ts.createCompilerHost(options, true);

    return {
        ...host,
        getSourceFile: (fileName, languageVersion) => {
            const text = lintedTexts.get(fileName) ?? host.readFile(fileName);

            return isDefined(text) ? getSourceFile(fileName, text, languageVersion) : void 0;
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
    const options = getCompilerOptions(packageDir, entryFiles);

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
    requireCompilerApi(ts);
    // `--fix` and editors lint text that is not on disk yet
    lintedTexts.set(lintedFile.name, lintedFile.text);
    const program = buildProgram(packageDir, entryFiles);
    programCache.set(packageDir, program);

    return program;
};
