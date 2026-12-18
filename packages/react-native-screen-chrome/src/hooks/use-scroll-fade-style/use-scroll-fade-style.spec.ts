import { renderHook } from '@testing-library/react-native';
import { describe, expect, it, vi } from 'vitest';

import { useScrollFadeStyle } from './use-scroll-fade-style.hook';

const mockScrollY = { get: vi.fn(() => 0) };

const { invokeUpdater, toDerivedValue } = vi.hoisted(() => ({
    invokeUpdater: <Result>(updater: () => Result): Result => updater(),
    toDerivedValue: <Result>(updater: () => Result): { get: () => Result } => ({ get: updater }),
}));

vi.mock('react-native-reanimated', () =>
    vi.importActual<typeof import('react-native-reanimated')>('react-native-reanimated').then(actual => ({
        ...actual,
        useAnimatedStyle: vi.fn(invokeUpdater),
        useDerivedValue: vi.fn(toDerivedValue),
    }))
);
vi.mock('../use-screen-chrome-scroll-y/use-screen-chrome-scroll-y.hook', () => ({
    useScreenChromeScrollY: () => mockScrollY,
}));

describe('useScrollFadeStyle', () => {
    it.each([
        [-10, 1],
        [15, 0.5],
        [40, 0],
    ])('clamps scroll offset %s to opacity %s', (scrollOffset, expectedOpacity) => {
        expect.hasAssertions();

        mockScrollY.get.mockReturnValue(scrollOffset);

        const { result } = renderHook(() => useScrollFadeStyle([10, 20], [1, 0]));

        expect(result.current).toEqual({ opacity: expectedOpacity });
    });
});
