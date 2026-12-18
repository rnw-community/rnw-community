// oxlint-disable-next-line n/no-unsupported-features/node-builtins -- test-only resolver hook; registerHooks exists from Node 22.15.0 and 23.5.0, above the >=22.0.0 engines floor the rule checks, and specs never ship
import { createRequire, registerHooks } from 'node:module';
import { join, sep } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { mockNativeModules } = vi.hoisted(() => {
    const nativeModulesFake: { Payments?: unknown } = {};

    return { mockNativeModules: nativeModulesFake };
});

vi.mock('react-native', () => ({
    NativeModules: mockNativeModules,
    Platform: { select: (specifics: { default: string }) => specifics.default },
}));

const codegenSpecSpecifier = '../../NativePayments';
const codegenSpecPath = '/src/NativePayments.ts';
const nativePaymentsPath = '/src/class/native-payments/native-payments.ts';
const reactNativeStubUrl = 'rnw-test:react-native-turbo-module-registry';
const turboModuleRegistryGetKey = Symbol.for('rnw-test:turbo-module-registry-get');
const turboModuleProxyKey = '__turboModuleProxy';
const reactNativeStubSource = `export const TurboModuleRegistry = { get: name => globalThis[Symbol.for('rnw-test:turbo-module-registry-get')](name) };`;

const showMock = vi.fn();
const registeredTurboModule = { show: showMock };
const registryLookups: string[] = [];
const codegenSpecResolutions: string[] = [];

const turboModuleRegistryGet = (name: string): unknown => {
    registryLookups.push(name);

    return registeredTurboModule;
};

const codegenSpecFileSuffix = join(sep, 'src', 'NativePayments.ts');
const nodeRequireCache = createRequire(`${process.cwd()}/`).cache;

const evictCodegenSpecFromRequireCache = (): void => {
    for (const cachedFilename of Object.keys(nodeRequireCache)) {
        if (cachedFilename.endsWith(codegenSpecFileSuffix)) {
            Reflect.deleteProperty(nodeRequireCache, cachedFilename);
        }
    }
};

const hasPath = (url: string | undefined, path: string): boolean =>
    url !== undefined && URL.canParse(url) && new URL(url).pathname.endsWith(path);

const registerCodegenSpecHooks = (): ReturnType<typeof registerHooks> =>
    registerHooks({
        resolve: (specifier, context, nextResolve) => {
            if (specifier === 'react-native' && hasPath(context.parentURL, codegenSpecPath)) {
                return { url: reactNativeStubUrl, shortCircuit: true };
            }

            if (specifier !== codegenSpecSpecifier || !hasPath(context.parentURL, nativePaymentsPath)) {
                return nextResolve(specifier, context);
            }

            const resolved = nextResolve(`${codegenSpecSpecifier}.ts`, context);

            codegenSpecResolutions.push(resolved.url);

            return resolved;
        },
        load: (url, context, nextLoad) =>
            url === reactNativeStubUrl
                ? { format: 'module', source: reactNativeStubSource, shortCircuit: true }
                : nextLoad(url, context),
    });

interface LoadedNativePaymentsInterface {
    addListener?: unknown;
    removeListeners?: unknown;
    retry?: unknown;
    setActiveEvents?: unknown;
    show: unknown;
    updatePaymentDetails?: unknown;
}

const nativeModules = mockNativeModules;

const loadNativePayments = async (): Promise<{ nativePayments: LoadedNativePaymentsInterface }> => {
    vi.resetModules();

    const { NativePayments } = await vi.importActual<typeof import('./native-payments')>('./native-payments');

    const nativePayments: LoadedNativePaymentsInterface = NativePayments;

    return { nativePayments };
};

describe('NativePayments', () => {
    let codegenSpecHooks: ReturnType<typeof registerHooks> | undefined;

    beforeEach(() => {
        evictCodegenSpecFromRequireCache();
        codegenSpecHooks = registerCodegenSpecHooks();
        Reflect.set(globalThis, turboModuleRegistryGetKey, turboModuleRegistryGet);
        codegenSpecResolutions.length = 0;
        registryLookups.length = 0;
        delete nativeModules.Payments;
        Reflect.deleteProperty(globalThis, turboModuleProxyKey);
    });

    afterEach(() => {
        codegenSpecHooks?.deregister();
        Reflect.deleteProperty(globalThis, turboModuleProxyKey);
        Reflect.deleteProperty(globalThis, turboModuleRegistryGetKey);
    });

    it('should expose the default export of the codegen spec, looked up once by name in the TurboModule registry, when the turbo module proxy is installed', async () => {
        expect.hasAssertions();

        Reflect.set(globalThis, turboModuleProxyKey, () => null);

        const { nativePayments } = await loadNativePayments();

        expect(nativePayments).toBe(registeredTurboModule);
        expect(registryLookups).toStrictEqual(['Payments']);
        expect(codegenSpecResolutions).toHaveLength(1);
    });

    it('should expose the legacy native module when the turbo module proxy is not installed', async () => {
        expect.hasAssertions();

        nativeModules.Payments = { show: showMock };

        const { nativePayments } = await loadNativePayments();

        expect(nativePayments.show).toBe(showMock);
    });

    it('should never load the codegen spec or consult the TurboModule registry on the legacy architecture', async () => {
        expect.hasAssertions();

        nativeModules.Payments = { show: showMock };

        await loadNativePayments();

        expect(codegenSpecResolutions).toHaveLength(0);
        expect(registryLookups).toHaveLength(0);
    });

    it('should leave the change event methods undefined when the native module is not linked', async () => {
        expect.hasAssertions();

        const { nativePayments } = await loadNativePayments();

        expect(nativePayments.addListener).toBeUndefined();
        expect(nativePayments.removeListeners).toBeUndefined();
        expect(nativePayments.setActiveEvents).toBeUndefined();
        expect(nativePayments.updatePaymentDetails).toBeUndefined();
    });

    it('should leave retry undefined when the native module is not linked', async () => {
        expect.hasAssertions();

        const { nativePayments } = await loadNativePayments();

        expect(nativePayments.retry).toBeUndefined();
    });

    it('should throw a linking error for the other methods when the native module is not linked', async () => {
        expect.hasAssertions();

        const { nativePayments } = await loadNativePayments();

        expect(() => nativePayments.show).toThrow(`The package 'react-native-payments' doesn't seem to be linked.`);
    });
});
