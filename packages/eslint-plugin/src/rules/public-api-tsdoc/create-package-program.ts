import { statSync } from 'node:fs';
import { dirname, sep } from 'node:path';

import ts from 'typescript';

import { isDefined } from '@rnw-community/shared';

import { requireCompilerApi } from './require-compiler-api';

interface PackageProjectInterface {
    readonly options: ts.CompilerOptions;
    readonly declarationFiles: readonly string[];
}

interface FileTextInterface {
    readonly version: string;
    readonly text: string | undefined;
}

const programCache = new Map<string, ts.Program>();
const projectCache = new Map<string, PackageProjectInterface>();
const sourceFileCache = new Map<string, ts.SourceFile>();
const fileTexts = new Map<string, FileTextInterface>();

const getFileVersion = (fileName: string): string => {
    const stats = statSync(fileName, { throwIfNoEntry: false });

    return `${stats?.mtimeMs}:${stats?.size}`;
};

// Text that a linter passed in counts until the file on disk changes
const readText = (fileName: string): string | undefined => {
    const version = getFileVersion(fileName);
    const cached = fileTexts.get(fileName);

    if (cached?.version === version) {
        return cached.text;
    }
    const text = ts.sys.readFile(fileName);
    fileTexts.set(fileName, { version, text });

    return text;
};

const parseConfig = (configFile: string): ts.ParsedCommandLine =>
    ts.parseJsonSourceFileConfigFileContent(
        ts.readJsonConfigFile(configFile, fileName => ts.sys.readFile(fileName)),
        ts.sys,
        dirname(configFile)
    );

// A tsconfig that only lists `references` leaves the options to the project that includes the entry files
const readProject = (packageDir: string, entryFiles: readonly string[]): PackageProjectInterface => {
    const configFile = ts.findConfigFile(packageDir, fileName => ts.sys.fileExists(fileName));

    if (!isDefined(configFile)) {
        return { options: {}, declarationFiles: [] };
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

    const { fileNames, options } = project ?? config;

    return { options, declarationFiles: fileNames.filter(fileName => fileName.endsWith('.d.ts')) };
};

// TypeScript loads `.tsx` files only when `jsx` has a value
const getProject = (packageDir: string, entryFiles: readonly string[]): PackageProjectInterface => {
    const cached = projectCache.get(packageDir);

    if (isDefined(cached)) {
        return cached;
    }
    const { options, declarationFiles } = readProject(packageDir, entryFiles);
    const project = {
        options: {
            ...options,
            composite: false,
            incremental: false,
            jsx: ts.JsxEmit.Preserve,
            noLib: true,
            types: [],
        },
        declarationFiles,
    };
    projectCache.set(packageDir, project);

    return project;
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
            const text = readText(fileName);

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
 * the package's own files, so this program leaves out the standard library and every installed package. The project's
 * `.d.ts` files are roots, because no import leads to an ambient declaration.
 */
const buildProgram = (packageDir: string, entryFiles: readonly string[]): ts.Program => {
    const { declarationFiles, options } = getProject(packageDir, entryFiles);

    return ts.createProgram({ rootNames: [...entryFiles, ...declarationFiles], options, host: createHost(options) });
};

export const createPackageProgram = (
    packageDir: string,
    entryFiles: readonly string[],
    lintedFile: { readonly name: string; readonly text: string }
): ts.Program => {
    requireCompilerApi(ts);
    // `--fix` and editors lint text that is not on disk yet
    fileTexts.set(lintedFile.name, { version: getFileVersion(lintedFile.name), text: lintedFile.text });
    const cached = programCache.get(packageDir);

    if (cached?.getSourceFiles().every(({ fileName, text }) => readText(fileName) === text) === true) {
        return cached;
    }
    const program = buildProgram(packageDir, entryFiles);
    programCache.set(packageDir, program);

    return program;
};
