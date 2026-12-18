import { render, screen } from '@testing-library/react-native';
import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { getAnimatedStyle as getReanimatedAnimatedStyle } from 'react-native-reanimated';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CollapsibleHeaderProvider } from '@rnw-community/react-native-collapsible-header';

import { CollapsibleHeaderSlot } from '../collapsible-header-slot/collapsible-header-slot';
import { CollapsibleHeaderTitleSlot } from '../collapsible-header-title-slot/collapsible-header-title-slot';
import { SCREEN_CHROME_DEFAULT_CONFIG } from '../constant/screen-chrome-default-config.constant';

import { CollapsibleHeader } from './collapsible-header';

import type { ScreenChromeConfigInterface } from '../interface/screen-chrome-config.interface';
import type { StyleProp, ViewStyle } from 'react-native';

// oxlint-disable-next-line typescript/no-unsafe-type-assertion, slop/no-chained-type-assertions -- reanimated's jest helper resolves to its web typing `() => void`, so the native signature has to be asserted
const getAnimatedStyle = getReanimatedAnimatedStyle as unknown as (component: { readonly props: object }) => ViewStyle;

const DEFAULT_MOCK_CONFIG: ScreenChromeConfigInterface = { ...SCREEN_CHROME_DEFAULT_CONFIG, snapToCollapse: true };
const COLLAPSED_HEADER_HEIGHT = 44;
let mockConfig = DEFAULT_MOCK_CONFIG;
const mockTopInset = 12;

vi.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: mockTopInset, right: 0, bottom: 0, left: 0 }),
}));
vi.mock('../hooks/use-screen-chrome/use-screen-chrome.hook', () => ({
    useScreenChrome: () => ({ config: mockConfig }),
}));

describe('CollapsibleHeader integration', () => {
    it('mounts title and control slots once through the provider-driven generic header', () => {
        expect.hasAssertions();

        render(
            <CollapsibleHeaderProvider>
                <CollapsibleHeader testID="chrome-header">
                    <CollapsibleHeaderSlot>
                        <Text>Back</Text>
                    </CollapsibleHeaderSlot>
                    <CollapsibleHeaderTitleSlot>
                        <Text>Expanded</Text>
                        <Text>Collapsed</Text>
                    </CollapsibleHeaderTitleSlot>
                    <CollapsibleHeaderSlot>
                        <Text>Menu</Text>
                    </CollapsibleHeaderSlot>
                </CollapsibleHeader>
            </CollapsibleHeaderProvider>
        );

        expect(screen.getAllByText('Back')).toHaveLength(1);
        expect(screen.getAllByText('Menu')).toHaveLength(1);
        expect(screen.getAllByText('Expanded')).toHaveLength(1);
        expect(screen.getAllByText('Collapsed', { includeHiddenElements: true })).toHaveLength(1);
    });

    it('lays every rendered content layer out in the header band below the top inset', () => {
        expect.hasAssertions();

        render(
            <CollapsibleHeaderProvider>
                <CollapsibleHeader testID="chrome-header">
                    <CollapsibleHeaderSlot>
                        <Text>Back</Text>
                    </CollapsibleHeaderSlot>
                    <CollapsibleHeaderTitleSlot>
                        <Text>Expanded</Text>
                        <Text>Collapsed</Text>
                    </CollapsibleHeaderTitleSlot>
                    <CollapsibleHeaderSlot>
                        <Text>Menu</Text>
                    </CollapsibleHeaderSlot>
                </CollapsibleHeader>
            </CollapsibleHeaderProvider>
        );
        const getLayerStyle = (layer: string): ViewStyle => {
            const node = screen.getByTestId(`chrome-header-${layer}`, { includeHiddenElements: true });
            // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- ReactTestInstance props are untyped; only the style prop is read
            const { style } = node.props as { style: StyleProp<ViewStyle> };

            return StyleSheet.flatten(style) ?? {};
        };

        expect(getAnimatedStyle(screen.getByTestId('chrome-header-header')).height).toBe(
            mockTopInset + mockConfig.headerHeight
        );
        expect(getLayerStyle('expanded').top).toBe(mockTopInset);
        expect(getLayerStyle('collapsed').top).toBe(mockTopInset);
        expect(getLayerStyle('persistent').top).toBe(mockTopInset);
        expect(getLayerStyle('header').paddingTop).toBeUndefined();
    });

    describe('with a collapsed header height', () => {
        afterEach(() => {
            mockConfig = DEFAULT_MOCK_CONFIG;
        });

        it('mounts an overlay header that rests at the expanded height and keeps a lone title slot', () => {
            expect.hasAssertions();

            mockConfig = { ...DEFAULT_MOCK_CONFIG, collapsedHeaderHeight: COLLAPSED_HEADER_HEIGHT };

            render(
                <CollapsibleHeaderProvider>
                    <CollapsibleHeader testID="chrome-header">
                        <CollapsibleHeaderTitleSlot>
                            <Text>Expanded</Text>
                            <Text>Collapsed</Text>
                        </CollapsibleHeaderTitleSlot>
                    </CollapsibleHeader>
                </CollapsibleHeaderProvider>
            );

            expect(getAnimatedStyle(screen.getByTestId('chrome-header-header')).height).toBe(
                mockTopInset + mockConfig.headerHeight
            );
            expect(screen.getAllByText('Expanded')).toHaveLength(1);
        });
    });
});
