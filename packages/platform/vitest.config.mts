import { reactNative } from 'vitest-native';

import { createVitestConfig } from '../../get-vitest.config.mts';

export default createVitestConfig({
    plugins: [reactNative({ presets: [] })],
    test: {
        coverage: {
            include: ['src/**/*.{ts,tsx}'],
        },
    },
});
