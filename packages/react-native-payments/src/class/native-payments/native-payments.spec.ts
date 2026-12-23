import { afterEach, beforeEach, describe, expect, it, vi } from 'bun:test';
import { join, sep } from 'node:path';

const { mockNativeModules, showMock, registryLookups, registeredTurboModule, turboModuleRegistryGet } = vi.hoisted(() => {
    const nativeModulesFake: { Payments?: unknown } = {};
    const show = vi.fn();
    const turboModule = { show };
    const lookups: string[] = [];

    return {
        mockNativeModules: nativeModulesFake,
        showMock: show,
        registryLookups: lookups,
        registeredTurboModule: turboModule,
        turboModuleRegistryGet: (name: string): unknown => {
            lookups.push(name);

            return turboModule;
        },
    };
});

vi.mock('react-native', () => ({
    NativeModules: mockNativeModules,
    Platform: { select: (specifics: { default: string }) => specifics.default },
    TurboModuleRegistry: { get: turboModuleRegistryGet },
}));

const turboModuleProxyKey = '__turboModuleProxy';
const codegenSpecFileSuffix = join(sep, 'src', 'NativePayments.ts');

const loadedCodegenSpecs = (): string[] => Object.keys(require.cache).filter(path => path.endsWith(codegenSpecFileSuffix));

const evictCodegenSpecFromRequireCache = (): void => {
    for (const cachedFilename of loadedCodegenSpecs()) {
        Reflect.deleteProperty(require.cache, cachedFilename);
    }
};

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
    beforeEach(() => {
        evictCodegenSpecFromRequireCache();
        registryLookups.length = 0;
        delete nativeModules.Payments;
        Reflect.deleteProperty(globalThis, turboModuleProxyKey);
    });

    afterEach(() => {
        Reflect.deleteProperty(globalThis, turboModuleProxyKey);
    });

    it('should expose the default export of the codegen spec, looked up once by name in the TurboModule registry, when the turbo module proxy is installed', async () => {
        expect.hasAssertions();

        Reflect.set(globalThis, turboModuleProxyKey, () => null);

        const { nativePayments } = await loadNativePayments();

        expect(nativePayments).toBe(registeredTurboModule);
        expect(registryLookups).toStrictEqual(['Payments']);
        expect(loadedCodegenSpecs()).toHaveLength(1);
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

        expect(loadedCodegenSpecs()).toHaveLength(0);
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
