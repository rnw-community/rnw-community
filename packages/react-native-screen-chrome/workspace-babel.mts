import { createRequire } from 'node:module';

import { transformAsync } from '@babel/core';

import type { Plugin } from 'vite';

const { plugins } = createRequire(import.meta.url)('./babel.config.js') as { plugins: unknown[] };

export const workspaceBabel = (include: RegExp): Plugin => ({
    name: 'workspace-babel',
    enforce: 'pre',
    async transform(code, id) {
        const [file] = id.split('?');

        if (file === undefined || !include.test(file)) {
            return null;
        }

        const result = await transformAsync(code, {
            filename: file,
            babelrc: false,
            configFile: false,
            sourceMaps: true,
            presets: [['module:@react-native/babel-preset', { disableImportExportTransform: true }]],
            plugins,
        });

        return result?.code === undefined || result.code === null ? null : { code: result.code, map: result.map };
    },
});
