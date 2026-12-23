import { defineConfig, mergeConfig } from 'vitest/config';

import { ignoreGeneratedCoverageNode } from './vitest-ignore-generated-coverage-node.mts';

import type { ViteUserConfig } from 'vitest/config';

const coverageThreshold = 99.9;

const baseConfig = defineConfig({
    oxc: {
        assumptions: { setPublicClassFields: true },
        decorator: { emitDecoratorMetadata: true, legacy: true },
        typescript: { removeClassFieldsWithoutInitializer: true },
    },
    test: {
        include: ['src/**/*.spec.{ts,tsx}'],
        environment: 'node',
        maxWorkers: process.env.CI ? 2 : 4,
        clearMocks: false,
        expect: { requireAssertions: true },
        coverage: {
            provider: 'v8',
            reporter: ['text-summary', 'lcov'],
            exclude: ['src/**/*.spec.{ts,tsx}', 'src/**/*.mock.ts', 'src/**/*.d.ts'],
            ignoreNode: ignoreGeneratedCoverageNode,
            thresholds: {
                statements: coverageThreshold,
                branches: coverageThreshold,
                functions: coverageThreshold,
                lines: coverageThreshold,
            },
        },
    },
});

export const createVitestConfig = (overrides: ViteUserConfig = {}): ViteUserConfig => mergeConfig(baseConfig, overrides);
