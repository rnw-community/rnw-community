// oxlint-disable-next-line n/no-unsupported-features/node-builtins -- test-only resolver hook; the spec runner needs Node 22.22.3 or later, where registerHooks is available
import { registerHooks } from 'node:module';

import { afterEach, describe, expect, it } from 'vitest';

import { getTurboPaymentsModule } from './get-turbo-payments-module.util';

const codegenSpecSpecifier = '../../NativePayments';
const fakeCodegenSpecUrl = 'rnw-test:native-payments-codegen-spec';
const turboModule = { show: 'turbo-show' };

const resolvedParents: string[] = [];

const hooks = registerHooks({
    resolve: (specifier, context, nextResolve) => {
        if (specifier !== codegenSpecSpecifier) {
            return nextResolve(specifier, context);
        }

        resolvedParents.push(context.parentURL ?? '');

        return { url: fakeCodegenSpecUrl, format: 'commonjs', shortCircuit: true };
    },
    load: (url, context, nextLoad) =>
        url === fakeCodegenSpecUrl
            ? {
                  format: 'commonjs',
                  source: `module.exports = { default: ${JSON.stringify(turboModule)} };`,
                  shortCircuit: true,
              }
            : nextLoad(url, context),
});

describe('getTurboPaymentsModule', () => {
    afterEach(() => {
        hooks.deregister();
    });

    it('should require the codegen spec next to the source tree and return its default export', () => {
        expect.hasAssertions();

        expect(getTurboPaymentsModule()).toStrictEqual(turboModule);
        expect(resolvedParents).toHaveLength(1);
        expect(resolvedParents[0]).toMatch(/\/src\/util\/get-turbo-payments-module\/get-turbo-payments-module\.util\.ts$/u);
    });
});
