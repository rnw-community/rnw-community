import { createVitestConfig } from '../../get-vitest.config.mts';

export default createVitestConfig({
    test: {
        coverage: {
            include: ['src/**/*.ts'],
            exclude: ['src/**/*.web.ts'],
            thresholds: { statements: 100, branches: 100, functions: 100, lines: 100 },
        },
    },
});
