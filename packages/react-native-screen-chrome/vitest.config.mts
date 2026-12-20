import { transformAsync } from '@babel/core';
import { reactNative } from 'vitest-native';

import { createVitestConfig } from '../../get-vitest.config.mts';
import { ignoreReactCompilerCoverageNode } from '../../vitest-ignore-react-compiler-coverage-node.mts';

import type { Plugin } from 'vite';

const collapsibleHeaderDist = /\/packages\/react-native-collapsible-header\/dist\//u;

const collapsibleHeaderWorklets: Plugin = {
    name: 'collapsible-header-dist-worklets',
    enforce: 'pre',
    async transform(code, id) {
        const [file] = id.split('?');

        if (file === undefined || !collapsibleHeaderDist.test(file)) {
            return null;
        }

        const result = await transformAsync(code, {
            filename: file,
            babelrc: false,
            configFile: false,
            sourceMaps: true,
            plugins: ['react-native-worklets/plugin'],
        });

        return result?.code === undefined || result.code === null ? null : { code: result.code, map: result.map };
    },
};

export default createVitestConfig({
    plugins: [collapsibleHeaderWorklets, reactNative({ presets: [], projectBabel: 'always' })],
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
