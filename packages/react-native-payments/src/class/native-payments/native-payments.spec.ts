import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { mockGetTurboPaymentsModule, mockNativeModules, mockTurboModule, mockTurboModuleRegistryGet } = vi.hoisted(() => {
    const nativeModulesFake: { Payments?: unknown } = {};
    const turboModuleFake: { current: unknown } = { current: null };

    return {
        mockGetTurboPaymentsModule: vi.fn(() => turboModuleFake.current),
        mockNativeModules: nativeModulesFake,
        mockTurboModule: turboModuleFake,
        mockTurboModuleRegistryGet: vi.fn(() => turboModuleFake.current),
    };
});

vi.mock('react-native', () => ({
    NativeModules: mockNativeModules,
    Platform: { select: (specifics: { default: string }) => specifics.default },
    TurboModuleRegistry: { get: mockTurboModuleRegistryGet },
}));

vi.mock('../../util/get-turbo-payments-module/get-turbo-payments-module.util', () => ({
    getTurboPaymentsModule: mockGetTurboPaymentsModule,
}));

interface LoadedNativePaymentsInterface {
    addListener?: unknown;
    removeListeners?: unknown;
    retry?: unknown;
    setActiveEvents?: unknown;
    show: unknown;
    updatePaymentDetails?: unknown;
}

const nativeModules = mockNativeModules;
const turboModuleProxyKey = '__turboModuleProxy';

const loadNativePayments = async (): Promise<{ nativePayments: LoadedNativePaymentsInterface }> => {
    vi.resetModules();

    const { NativePayments } = await vi.importActual<typeof import('./native-payments')>('./native-payments');

    const nativePayments: LoadedNativePaymentsInterface = NativePayments;

    return { nativePayments };
};

describe('NativePayments', () => {
    const showMock = vi.fn();

    beforeEach(() => {
        mockGetTurboPaymentsModule.mockClear();
        mockTurboModuleRegistryGet.mockClear();
        mockTurboModule.current = null;
        delete nativeModules.Payments;
        Reflect.deleteProperty(globalThis, turboModuleProxyKey);
    });

    afterEach(() => {
        Reflect.deleteProperty(globalThis, turboModuleProxyKey);
    });

    it('should expose the TurboModule when the turbo module proxy is installed', async () => {
        expect.hasAssertions();

        Reflect.set(globalThis, turboModuleProxyKey, () => null);
        mockTurboModule.current = { show: showMock };

        const { nativePayments } = await loadNativePayments();

        expect(nativePayments.show).toBe(showMock);
        expect(mockGetTurboPaymentsModule).toHaveBeenCalledTimes(1);
    });

    it('should expose the legacy native module when the turbo module proxy is not installed', async () => {
        expect.hasAssertions();

        nativeModules.Payments = { show: showMock };

        const { nativePayments } = await loadNativePayments();

        expect(nativePayments.show).toBe(showMock);
    });

    it('should never load the codegen spec or consult the TurboModule registry on the legacy architecture', async () => {
        expect.hasAssertions();

        mockTurboModule.current = { show: vi.fn() };
        nativeModules.Payments = { show: showMock };

        await loadNativePayments();

        expect(mockGetTurboPaymentsModule).not.toHaveBeenCalled();
        expect(mockTurboModuleRegistryGet).not.toHaveBeenCalled();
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
