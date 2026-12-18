import { act, render, screen } from '@testing-library/react-native';
import React, { Activity, useEffect } from 'react';
import { Freeze } from 'react-freeze';
import { Text } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useCollapsibleHeaderScroll } from '@rnw-community/react-native-collapsible-header';

import { CollapsibleHeaderTitleSlot } from '../collapsible-header-title-slot/collapsible-header-title-slot';
import { EdgeFade } from '../edge-fade/edge-fade';
import { ScreenChromeProvider } from '../screen-chrome-provider/screen-chrome-provider';

import { CollapsibleHeader } from './collapsible-header';

import type { OnEventFn } from '@rnw-community/shared';
import type { ReactNode } from 'react';
import type { SharedValue } from 'react-native-reanimated';

interface JestAnimatedStyleProps {
    readonly jestAnimatedStyle?: { readonly value: { readonly opacity?: number } };
}

const COLLAPSED_SCROLL_OFFSET = 200;
const FRAME_DURATION = 16;
const HALF_FADE_SCROLL_OFFSET = 40;
const HALF_OPACITY = 0.5;
const SNAP_CONFIG = { snapToCollapse: true };
const FADE_SCROLL_ANIMATION = { opacityInputRange: [0, 80] as const };

vi.mock('../edge-fade/hooks/use-edge-fade-reduced-transparency.hook', () => ({
    useEdgeFadeReducedTransparency: () => false,
}));
vi.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

type LifecycleBoundary = (props: { readonly hidden: boolean; readonly children: ReactNode }) => ReactNode;

const FreezeBoundary: LifecycleBoundary = ({ hidden, children }) => <Freeze freeze={hidden}>{children}</Freeze>;
// oxlint-disable-next-line react/no-multi-comp -- spec fixture must be its own component to own hooks or props under render
const ActivityBoundary: LifecycleBoundary = ({ hidden, children }) => {
    const mode = hidden ? 'hidden' : 'visible';

    return <Activity mode={mode}>{children}</Activity>;
};

// oxlint-disable-next-line react/no-multi-comp -- spec fixture must be its own component to own hooks or props under render
const ScrollProbe = ({ onScrollY }: { readonly onScrollY: OnEventFn<SharedValue<number>> }) => {
    const { scrollY } = useCollapsibleHeaderScroll();

    useEffect(() => void onScrollY(scrollY), [onScrollY, scrollY]);

    return null;
};

const createSubject =
    (Boundary: LifecycleBoundary, onScrollY: OnEventFn<SharedValue<number>>) =>
    ({ hidden }: { readonly hidden: boolean }) => (
        <ScreenChromeProvider config={SNAP_CONFIG}>
            <Boundary hidden={hidden}>
                <ScrollProbe onScrollY={onScrollY} />
                <EdgeFade testID="fade" position="top" scrollAnimation={FADE_SCROLL_ANIMATION} />
                <CollapsibleHeader testID="header">
                    <CollapsibleHeaderTitleSlot>
                        <Text>Expanded</Text>
                        <Text>Collapsed</Text>
                    </CollapsibleHeaderTitleSlot>
                </CollapsibleHeader>
            </Boundary>
        </ScreenChromeProvider>
    );

const advanceFrame = (): void => {
    act(() => {
        vi.advanceTimersByTime(FRAME_DURATION);
    });
};

const scrollTo = (scrollY: SharedValue<number>, offset: number): void => {
    act(() => {
        scrollY.set(offset);
    });
    advanceFrame();
};

const renderSubject = (Boundary: LifecycleBoundary) => {
    const scrollValues: Array<SharedValue<number>> = [];
    const Subject = createSubject(Boundary, scrollY => void scrollValues.push(scrollY));

    render(<Subject hidden={false} />);

    const [scrollY] = scrollValues;
    const hideAndShow = (): void => {
        screen.rerender(<Subject hidden />);
        screen.rerender(<Subject hidden={false} />);
        advanceFrame();
    };

    return { scrollY, scrollValues, hideAndShow };
};

const getAnimatedOpacity = (testID: string): unknown =>
    (screen.getByTestId(testID, { includeHiddenElements: true }).props as JestAnimatedStyleProps).jestAnimatedStyle?.value
        .opacity;

describe.each([
    ['react-freeze', FreezeBoundary],
    ['React Activity', ActivityBoundary],
])('screen chrome under %s', (_name, Boundary) => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('keeps the provider scroll offset across a hide and show cycle', () => {
        expect.hasAssertions();

        const { scrollY, scrollValues, hideAndShow } = renderSubject(Boundary);

        scrollTo(scrollY, COLLAPSED_SCROLL_OFFSET);

        expect(getAnimatedOpacity('header-collapsed')).toBe(1);

        hideAndShow();

        expect(scrollValues.every(value => value === scrollY)).toBe(true);
        expect(scrollY.get()).toBe(COLLAPSED_SCROLL_OFFSET);
    });

    it('keeps both title layers driven by the provider scroll offset after a hide and show cycle', () => {
        expect.hasAssertions();

        const { scrollY, hideAndShow } = renderSubject(Boundary);

        scrollTo(scrollY, COLLAPSED_SCROLL_OFFSET);
        hideAndShow();
        scrollTo(scrollY, 0);

        expect(getAnimatedOpacity('header-expanded')).toBe(1);
        expect(getAnimatedOpacity('header-collapsed')).toBe(0);

        scrollTo(scrollY, COLLAPSED_SCROLL_OFFSET);

        expect(getAnimatedOpacity('header-expanded')).toBe(0);
        expect(getAnimatedOpacity('header-collapsed')).toBe(1);
    });

    it('keeps the edge fade subscribed to the provider scroll offset after a hide and show cycle', () => {
        expect.hasAssertions();

        const { scrollY, hideAndShow } = renderSubject(Boundary);

        hideAndShow();
        scrollTo(scrollY, HALF_FADE_SCROLL_OFFSET);

        expect(getAnimatedOpacity('fade')).toBe(HALF_OPACITY);

        scrollTo(scrollY, COLLAPSED_SCROLL_OFFSET);

        expect(getAnimatedOpacity('fade')).toBe(1);
    });

    it('re-registers snap geometry without a slot conflict after repeated hide and show cycles', () => {
        expect.hasAssertions();

        const { hideAndShow } = renderSubject(Boundary);

        expect(() => {
            hideAndShow();
            hideAndShow();
        }).not.toThrow();
        expect(screen.getByTestId('header-expanded', { includeHiddenElements: true })).toBeOnTheScreen();
    });
});
