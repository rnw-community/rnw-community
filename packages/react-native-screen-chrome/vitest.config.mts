import { reactNative } from 'vitest-native';

import { createVitestConfig } from '../../get-vitest.config.mts';

import { workspaceBabel } from './workspace-babel.mts';

export default createVitestConfig({
    plugins: [
        workspaceBabel(/\/packages\/react-native-collapsible-header\/dist\//u),
        reactNative({ presets: [], projectBabel: 'always' }),
    ],
    test: {
        setupFiles: ['vitest-native/jest-compat/setup', './vitest-setup.ts'],
        coverage: {
            include: ['src/**/*.{ts,tsx}'],
        },
    },
});
