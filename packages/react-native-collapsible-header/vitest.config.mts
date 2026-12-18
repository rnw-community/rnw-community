import { reactNative } from 'vitest-native';

import { createVitestConfig } from '../../get-vitest.config.mts';

export default createVitestConfig({
    plugins: [reactNative({ presets: [], projectBabel: 'always' })],
    test: {
        setupFiles: ['vitest-native/jest-compat/setup', './vitest-setup.ts'],
        coverage: {
            include: ['src/**/*.{ts,tsx}'],
        },
    },
});
