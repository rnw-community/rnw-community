import { describe, expect, it } from 'bun:test';

import { importTypeormWebpackMigrations } from './import-typeorm-webpack-migrations.util';

const migrationA = (): string => 'MigrationA';
const migrationB = (): string => 'MigrationB';

const modules: Record<string, Record<string, unknown>> = {
    './2000000000000-second.ts': { MigrationB: migrationB, notAMigration: 'metadata' },
    './1000000000000-first.ts': { MigrationA: migrationA },
};

// oxlint-disable-next-line slop/no-chained-type-assertions -- minimal webpack require.context double
const requireContext = Object.assign((filename: string) => modules[filename], {
    keys: () => Object.keys(modules),
    resolve: (filename: string) => filename,
    id: 'migrations',
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- minimal webpack require.context double
}) as unknown as __WebpackModuleApi.RequireContext;

describe('importTypeormWebpackMigrations', () => {
    it('returns migration classes sorted by filename with non-function exports filtered out', () => {
        expect.assertions(1);

        expect(importTypeormWebpackMigrations(requireContext)).toStrictEqual([migrationA, migrationB]);
    });
});
