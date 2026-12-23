import { describe, expect, it, vi } from 'bun:test';

import { handleNestJSWebpackHmr } from './handle-nestjs-webpack-hmr';

import type { HmrModuleInterface } from '../hmr-module.interface';
import type { INestApplication } from '@nestjs/common';

// oxlint-disable-next-line slop/no-chained-type-assertions, typescript/no-unsafe-type-assertion -- partial Nest application double exposing only close
const createApp = (close: () => Promise<void>): INestApplication => ({ close }) as unknown as INestApplication;

describe('handleNestJSWebpackHmr', () => {
    it('accepts hot updates and closes the app on dispose when webpack HMR is available', () => {
        expect.assertions(3);

        const close = vi.fn<() => Promise<void>>().mockResolvedValue();
        const app = createApp(close);
        const accept = vi.fn<() => void>();
        const captured: { disposeCallback?: () => Promise<void> } = {};
        const dispose = vi.fn((callback: () => Promise<void>) => {
            captured.disposeCallback = callback;
        });
        const webpackModule: HmrModuleInterface = { hot: { accept, dispose } };

        handleNestJSWebpackHmr(app, webpackModule);

        expect(accept).toHaveBeenCalledTimes(1);
        expect(captured.disposeCallback).toBeDefined();

        void captured.disposeCallback?.();

        expect(close).toHaveBeenCalledTimes(1);
    });

    it('registers nothing when the module carries no hot-reloading handle', () => {
        expect.assertions(1);

        const close = vi.fn<() => Promise<void>>().mockResolvedValue();
        const app = createApp(close);

        handleNestJSWebpackHmr(app, {});

        expect(close).not.toHaveBeenCalled();
    });
});
