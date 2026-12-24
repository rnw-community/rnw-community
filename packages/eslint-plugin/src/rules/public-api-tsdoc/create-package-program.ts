import { statSync } from 'node:fs';
import { dirname, sep } from 'node:path';

import ts from 'typescript';

import { isDefined } from '@rnw-community/shared';

import { requireCompilerApi } from './require-compiler-api';

import type { CachedProgramInterface } from './cached-program.interface';
import type { FileTextInterface } from './file-text.interface';
import type { PackageProjectInterface } from './package-project.interface';

const programCache = new Map<string, CachedProgramInterface>();
const projectCache = new Map<string, PackageProjectInterface>();
const sourceFileCache = new Map<string, ts.SourceFile>();
const fileTexts = new Map<string, FileTextInterface>();

const getFileVersion = (fileName: string): string => {
    const stats = statSync(fileName, { throwIfNoEntry: false });

    return `${stats?.mtimeMs}:${stats?.size}`;
};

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

const createHost = (options: ts.CompilerOptions, missingModules: (() => boolean)[]): ts.CompilerHost => {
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
                const resolve = (): ts.ResolvedModuleFull | undefined =>
                    ts.resolveModuleName(literal.text, containingFile, resolutionOptions, host, void 0, redirect, mode)
                        .resolvedModule;
                const resolvedModule = resolve();

                if (!isDefined(resolvedModule)) {
                    missingModules.push(() => !isDefined(resolve()));
                }

                return { resolvedModule: resolvedModule?.isExternalLibraryImport === true ? void 0 : resolvedModule };
            }),
    };
};

const buildProgram = (packageDir: string, entryFiles: readonly string[]): CachedProgramInterface => {
    const { declarationFiles, options } = getProject(packageDir, entryFiles);

    const missingModules: (() => boolean)[] = [];
    const host = createHost(options, missingModules);

    return { program: ts.createProgram({ rootNames: [...entryFiles, ...declarationFiles], options, host }), missingModules };
};

const isCurrent = ({ program, missingModules }: CachedProgramInterface, entryFiles: readonly string[]): boolean =>
    entryFiles.every(entryFile => isDefined(program.getSourceFile(entryFile))) &&
    program.getSourceFiles().every(({ fileName, text }) => readText(fileName) === text) &&
    missingModules.every(isMissing => isMissing());

export const createPackageProgram = (
    packageDir: string,
    entryFiles: readonly string[],
    lintedFile: { readonly name: string; readonly text: string }
): ts.Program => {
    requireCompilerApi(ts);
    fileTexts.set(lintedFile.name, { version: getFileVersion(lintedFile.name), text: lintedFile.text });
    const cached = programCache.get(packageDir);

    if (isDefined(cached) && isCurrent(cached, entryFiles)) {
        return cached.program;
    }
    const built = buildProgram(packageDir, entryFiles);
    programCache.set(packageDir, built);

    return built.program;
};
