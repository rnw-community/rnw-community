import { existsSync, readFileSync } from 'node:fs';

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { isNotEmptyString } from '@rnw-community/shared';

import type { EnvType } from './env.type';

/**
 * The NestJS service reading validated environment variables with per-key value types, obtained from `NestJSTypedConfigModule.create`.
 *
 * @see https://github.com/rnw-community/rnw-community/blob/master/packages/nestjs-typed-config/readme.md#nestjstypedconfigservice
 */
@Injectable()
export class NestJSTypedConfigService<
    EnvEnum extends string,
    EnvTypes extends Record<EnvEnum, boolean | number | string>,
    EnvKeys extends Extract<keyof EnvTypes, string> = Extract<keyof EnvTypes, string>,
> {
    private readonly envCache = new Map<string, unknown>();

    constructor(private readonly config: ConfigService<EnvTypes>) {}

    /**
     * Returns the typed, cached value of an environment variable, reading a `*_FILE` variable from the file path it holds or, when that is empty, from the variable without the suffix.
     *
     * @see https://github.com/rnw-community/rnw-community/blob/master/packages/nestjs-typed-config/readme.md#reading-values-from-files
     */
    get<T extends EnvKeys>(envVariable: T): EnvType<EnvTypes, T> {
        if (this.envCache.has(envVariable)) {
            // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the cache only stores values previously returned for this key
            const value = this.envCache.get(envVariable) as EnvType<EnvTypes, T>;
            Logger.debug(`Using env variable "${envVariable}" from cache`, NestJSTypedConfigService.name);

            return value;
        }

        const variableValue = this.config.get<EnvType<EnvTypes, T>>(envVariable);

        if (envVariable.endsWith('_FILE')) {
            const fileEnvValue = this.handleFileEnvVariable(envVariable, variableValue);
            this.envCache.set(envVariable, fileEnvValue);

            return fileEnvValue;
        }

        this.envCache.set(envVariable, variableValue);
        Logger.debug(`Using env variable "${envVariable}"`, NestJSTypedConfigService.name);

        // oxlint-disable-next-line typescript/no-unsafe-type-assertion, slop/no-chained-type-assertions -- config.get is typed from the module's env schema, which validated the value
        return variableValue as unknown as EnvType<EnvTypes, T>;
    }

    private handleFileEnvVariable<T extends EnvKeys>(envVariable: T, filePath?: EnvType<EnvTypes, T>): EnvType<EnvTypes, T> {
        if (isNotEmptyString(filePath)) {
            Logger.debug(`Using env variable "${envVariable}" from file "${filePath}"`, NestJSTypedConfigService.name);

            return this.readFileEnvFromFS<T>(envVariable, filePath);
        }

        return this.readFileEnvFromEnvironment<T>(envVariable);
    }

    private readFileEnvFromEnvironment<T extends EnvKeys>(envVariable: T): EnvType<EnvTypes, T> {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the key without the _FILE suffix is a declared env key whose validated type is EnvType
        const value = this.config.get(envVariable.replace('_FILE', '') as T) as EnvType<EnvTypes, T>;

        Logger.debug(
            `Using env variable "${envVariable}" from environment "${String(value)}"`,
            NestJSTypedConfigService.name
        );

        return value;
    }

    private readFileEnvFromFS<T extends EnvKeys>(envVariable: T, variableValue: EnvType<EnvTypes, T>): EnvType<EnvTypes, T> {
        if (!existsSync(String(variableValue))) {
            throw new Error(`Could not read file "${envVariable}"`);
        }

        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- file contents are the string form of the validated env value type
        return readFileSync(String(variableValue)).toString().trim() as EnvType<EnvTypes, T>;
    }
}
