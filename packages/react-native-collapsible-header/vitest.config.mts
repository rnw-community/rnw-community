import { reactNative } from 'vitest-native';

import { createVitestConfig } from '../../get-vitest.config.mts';
import { ignoreReactCompilerCoverageNode } from '../../vitest-ignore-react-compiler-coverage-node.mts';

export default createVitestConfig({
    plugins: [reactNative({ presets: [], projectBabel: 'always' })],
    test: {
        setupFiles: [
            'vitest-native/jest-compat/setup',
            '../../vitest-react-native-find-node-handle.mts',
            './vitest-setup.ts',
        ],
        coverage: {
            include: ['src/**/*.{ts,tsx}'],
            ignoreNode: ignoreReactCompilerCoverageNode,
        },
    },
});
