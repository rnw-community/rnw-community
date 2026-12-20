import { createVitestConfig } from '../../get-vitest.config.mts';

export default createVitestConfig({
    test: {
        coverage: {
            include: ['src/**/*.{ts,tsx}'],
            exclude: ['src/**/*.type.ts', 'src/**/*.interface.ts', 'src/index.ts'],
        },
    },
});
