import { act, renderHook } from '@testing-library/react-native';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useEdgeFadeReducedTransparency } from './use-edge-fade-reduced-transparency.hook.web';

import type { ReactElement } from 'react';
import type { Mock } from 'vitest';

type ChangeListener = () => void;

interface MockMediaQuery {
    matches: boolean;
    readonly addEventListener: Mock<(type: string, listener: ChangeListener) => void>;
    readonly removeEventListener: Mock<(type: string, listener: ChangeListener) => void>;
}

const REDUCED_TRANSPARENCY_QUERY = '(prefers-reduced-transparency: reduce)';

const createMediaQuery = (matches: boolean): MockMediaQuery => ({
    matches,
    addEventListener: vi.fn<(type: string, listener: ChangeListener) => void>(),
    removeEventListener: vi.fn<(type: string, listener: ChangeListener) => void>(),
});

const installWindow = (matchMedia: unknown): void => {
    Object.defineProperty(globalThis, 'matchMedia', { configurable: true, value: matchMedia });
};

afterEach(() => {
    Reflect.deleteProperty(globalThis, 'matchMedia');
});

describe('useEdgeFadeReducedTransparency web', () => {
    it.each([true, false])('reads the reduced transparency media query matching %s', matches => {
        expect.hasAssertions();

        const mediaQuery = createMediaQuery(matches);
        const matchMedia = vi.fn(() => mediaQuery);

        installWindow(matchMedia);

        const { result } = renderHook(() => useEdgeFadeReducedTransparency());

        expect(matchMedia).toHaveBeenCalledWith(REDUCED_TRANSPARENCY_QUERY);
        expect(result.current).toBe(matches);
    });

    it('follows media query change events', () => {
        expect.hasAssertions();

        const mediaQuery = createMediaQuery(false);

        installWindow(() => mediaQuery);

        const { result } = renderHook(() => useEdgeFadeReducedTransparency());
        const [[eventName, listener]] = mediaQuery.addEventListener.mock.calls;

        expect(eventName).toBe('change');

        mediaQuery.matches = true;

        act(() => {
            listener();
        });

        expect(result.current).toBe(true);

        mediaQuery.matches = false;

        act(() => {
            listener();
        });

        expect(result.current).toBe(false);
    });

    it('refreshes the value when the subscription is re-established after a missed change', () => {
        expect.hasAssertions();

        const mediaQuery = createMediaQuery(false);

        installWindow(() => mediaQuery);

        const { result, rerender, unmount } = renderHook(() => useEdgeFadeReducedTransparency());

        mediaQuery.matches = true;
        rerender({});

        expect(result.current).toBe(true);

        unmount();

        const remounted = renderHook(() => useEdgeFadeReducedTransparency());

        expect(remounted.result.current).toBe(true);
    });

    it('removes the change listener on unmount', () => {
        expect.hasAssertions();

        const mediaQuery = createMediaQuery(false);

        installWindow(() => mediaQuery);

        const { unmount } = renderHook(() => useEdgeFadeReducedTransparency());
        const [[, listener]] = mediaQuery.addEventListener.mock.calls;

        unmount();

        expect(mediaQuery.removeEventListener).toHaveBeenCalledWith('change', listener);
    });

    it('resolves false when matchMedia is not a function', () => {
        expect.hasAssertions();

        installWindow(void 0);

        const { result, unmount } = renderHook(() => useEdgeFadeReducedTransparency());

        unmount();

        expect(result.current).toBe(false);
    });

    it('renders false on the server regardless of the media query', async () => {
        expect.hasAssertions();

        const { renderToString } = await vi.importActual<{ renderToString: (element: ReactElement) => string }>(
            'react-dom/server'
        );
        installWindow(() => createMediaQuery(true));

        const ServerProbe = (): string => String(useEdgeFadeReducedTransparency());

        expect(renderToString(createElement(ServerProbe))).toBe('false');
    });

    it('resolves false when matchMedia is not defined', () => {
        expect.hasAssertions();

        const { result } = renderHook(() => useEdgeFadeReducedTransparency());

        expect(result.current).toBe(false);
    });
});
