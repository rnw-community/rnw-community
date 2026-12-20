import { createVitestConfig } from '../../get-vitest.config.mts';

export default createVitestConfig({
    test: {
        coverage: {
            include: ['src/**/*.{ts,tsx}'],
        },
    },
});
