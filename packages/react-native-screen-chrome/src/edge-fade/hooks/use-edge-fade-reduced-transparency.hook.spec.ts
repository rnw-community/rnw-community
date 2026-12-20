import { act, renderHook } from '@testing-library/react-native';
import { AccessibilityInfo, Platform } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useEdgeFadeReducedTransparency } from './use-edge-fade-reduced-transparency.hook';

import type { MockInstance } from 'vitest';

type ChangeListener = (enabled: boolean) => void;

const ANDROID_RENDER_EFFECT_API = 31;
const LEGACY_ANDROID_API = 30;
const mockRemove = vi.fn<() => void>();

let addEventListenerSpy: MockInstance<typeof AccessibilityInfo.addEventListener>;
let changeListener: ChangeListener | undefined = void 0;

const mockReduceTransparency = (result: Promise<boolean>): void => {
    vi.spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled').mockReturnValue(result);
};

const mockVersion = (version: number | string): void => {
    vi.spyOn(Platform, 'Version', 'get').mockReturnValue(version);
};

const flushPromises = async (): Promise<void> => {
    await act(async () => {
        await Promise.resolve();
    });
};

beforeEach(() => {
    changeListener = void 0;
    mockRemove.mockClear();
    mockReduceTransparency(Promise.resolve(false));
    addEventListenerSpy = vi.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation((_event, listener) => {
        changeListener = listener;

        return { remove: mockRemove };
    });
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('useEdgeFadeReducedTransparency', () => {
    it.each(['ios', 'android'] as const)('resolves false when Reduce Transparency is off on %s', async platform => {
        expect.hasAssertions();

        vi.spyOn(Platform, 'OS', 'get').mockReturnValue(platform);
        mockVersion(ANDROID_RENDER_EFFECT_API);

        const { result } = renderHook(() => useEdgeFadeReducedTransparency());

        await flushPromises();

        expect(result.current).toBe(false);
    });

    it.each(['ios', 'android'] as const)('resolves true when Reduce Transparency is on on %s', async platform => {
        expect.hasAssertions();

        vi.spyOn(Platform, 'OS', 'get').mockReturnValue(platform);
        mockVersion(ANDROID_RENDER_EFFECT_API);
        mockReduceTransparency(Promise.resolve(true));

        const { result } = renderHook(() => useEdgeFadeReducedTransparency());

        await flushPromises();

        expect(result.current).toBe(true);
    });

    it('falls back to opaque transparency when the preference query rejects', async () => {
        expect.hasAssertions();

        vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
        mockReduceTransparency(Promise.reject(new Error('unavailable')));

        const { result } = renderHook(() => useEdgeFadeReducedTransparency());

        await flushPromises();

        expect(result.current).toBe(false);
    });

    it('follows reduceTransparencyChanged events', async () => {
        expect.hasAssertions();

        vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');

        const { result } = renderHook(() => useEdgeFadeReducedTransparency());

        await flushPromises();

        expect(addEventListenerSpy).toHaveBeenCalledWith('reduceTransparencyChanged', expect.any(Function));

        act(() => {
            changeListener?.(true);
        });

        expect(result.current).toBe(true);

        act(() => {
            changeListener?.(false);
        });

        expect(result.current).toBe(false);
    });

    it('removes the subscription on unmount', () => {
        expect.hasAssertions();

        vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');

        const { unmount } = renderHook(() => useEdgeFadeReducedTransparency());

        unmount();

        expect(mockRemove).toHaveBeenCalledTimes(1);
    });

    it('ignores a resolved preference after unmount', async () => {
        expect.hasAssertions();

        vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');

        let resolvePreference: (enabled: boolean) => void = () => void 0;

        mockReduceTransparency(
            new Promise<boolean>(resolve => {
                resolvePreference = resolve;
            })
        );

        const { result, unmount } = renderHook(() => useEdgeFadeReducedTransparency());

        unmount();
        resolvePreference(true);
        await flushPromises();

        expect(result.current).toBe(false);
    });

    it('ignores a rejected preference after unmount', async () => {
        expect.hasAssertions();

        vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');

        let rejectPreference: (reason: Error) => void = () => void 0;

        mockReduceTransparency(
            new Promise<boolean>((_resolve, reject) => {
                rejectPreference = reject;
            })
        );

        const { result, unmount } = renderHook(() => useEdgeFadeReducedTransparency());

        unmount();
        rejectPreference(new Error('late'));
        await flushPromises();

        expect(result.current).toBe(false);
    });

    it('reports reduced transparency on Android below API 31 even when the preference is off', async () => {
        expect.hasAssertions();

        vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
        mockVersion(LEGACY_ANDROID_API);

        const { result } = renderHook(() => useEdgeFadeReducedTransparency());

        await flushPromises();

        expect(result.current).toBe(true);
    });

    it('keeps live blur on Android API 31 and above', async () => {
        expect.hasAssertions();

        vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
        mockVersion(ANDROID_RENDER_EFFECT_API);

        const { result } = renderHook(() => useEdgeFadeReducedTransparency());

        await flushPromises();

        expect(result.current).toBe(false);
    });

    it('does not apply the Android API gate on iOS', async () => {
        expect.hasAssertions();

        vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
        mockVersion('17.0');

        const { result } = renderHook(() => useEdgeFadeReducedTransparency());

        await flushPromises();

        expect(result.current).toBe(false);
    });

    it('does not apply the Android API gate to a non-numeric Android version', async () => {
        expect.hasAssertions();

        vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
        mockVersion('unknown');

        const { result } = renderHook(() => useEdgeFadeReducedTransparency());

        await flushPromises();

        expect(result.current).toBe(false);
    });
});
