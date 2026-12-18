import { render, screen } from '@testing-library/react-native';
import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { getAnimatedStyle as getReanimatedAnimatedStyle, makeMutable, useSharedValue } from 'react-native-reanimated';
import { describe, expect, it } from 'vitest';

import { CollapsibleHeader } from './collapsible-header';

import type { CollapsibleHeaderMotionConfig } from '../interface/collapsible-header-motion-config.interface';
import type { CollapsibleHeaderProps } from '../interface/collapsible-header-props.interface';
import type { StyleProp, ViewProps, ViewStyle } from 'react-native';

// oxlint-disable-next-line typescript/no-unsafe-type-assertion, slop/no-chained-type-assertions -- reanimated's jest helper resolves to its web typing `() => void`, so the native signature has to be asserted
const getAnimatedStyle = getReanimatedAnimatedStyle as unknown as (component: { readonly props: object }) => ViewStyle;

const EXPANDED_HEIGHT = 156;
const COLLAPSED_HEIGHT = 40;
const COLLAPSE_DISTANCE = 100;
const DEFAULT_COLLAPSE_DISTANCE = EXPANDED_HEIGHT - COLLAPSED_HEIGHT;
const NEGATIVE_SCROLL_OFFSET = -20;
const STRETCHED_HEIGHT = EXPANDED_HEIGHT - NEGATIVE_SCROLL_OFFSET;
const OUTER_PADDING = 24;
const OUTER_STYLE: ViewStyle = { paddingTop: OUTER_PADDING };
const INVALID_EXPANDED_HEIGHT = 39;
const INVALID_LOW_PROGRESS = -0.1;
const INVALID_HIGH_PROGRESS = 1.1;

const progressFields = [
    'expandedOpacityEndProgress',
    'collapsedOpacityStartProgress',
    'backgroundOpacityStartProgress',
    'pointerEventsSwitchProgress',
] as const satisfies readonly (keyof CollapsibleHeaderMotionConfig)[];

type SubjectProps = Partial<
    Pick<
        CollapsibleHeaderProps,
        | 'collapseDistance'
        | 'collapseStart'
        | 'collapsedHeight'
        | 'expandedHeight'
        | 'mode'
        | 'motion'
        | 'snap'
        | 'stretchOnOverscroll'
    >
> & {
    readonly scrollOffset?: number;
    readonly withPersistentContent?: boolean;
};

const Subject = ({
    scrollOffset = 0,
    expandedHeight = EXPANDED_HEIGHT,
    collapsedHeight = COLLAPSED_HEIGHT,
    collapseDistance = COLLAPSE_DISTANCE,
    collapseStart,
    mode,
    motion,
    snap,
    stretchOnOverscroll,
    withPersistentContent = false,
}: SubjectProps) => {
    const scrollY = useSharedValue(scrollOffset);
    const persistentContent = withPersistentContent ? <Text testID="persistent-content">Persistent</Text> : null;

    return (
        <CollapsibleHeader
            accessibilityLabel="Account summary"
            testID="header"
            style={OUTER_STYLE}
            scrollY={scrollY}
            expandedHeight={expandedHeight}
            collapsedHeight={collapsedHeight}
            collapseDistance={collapseDistance}
            collapseStart={collapseStart}
            mode={mode}
            motion={motion}
            snap={snap}
            stretchOnOverscroll={stretchOnOverscroll}
            expandedContent={<Text testID="expanded-content">Expanded</Text>}
            collapsedContent={<Text testID="collapsed-content">Collapsed</Text>}
            persistentContent={persistentContent}
        />
    );
};

// oxlint-disable-next-line react/no-multi-comp -- spec fixture must be its own component to own hooks, props or refs under render
const ProviderlessSubject = () => (
    <CollapsibleHeader
        expandedHeight={EXPANDED_HEIGHT}
        collapsedHeight={COLLAPSED_HEIGHT}
        expandedContent={<Text>Expanded</Text>}
        collapsedContent={<Text>Collapsed</Text>}
    />
);

const getLayer = (layer: string) => screen.getByTestId(`header-${layer}`, { includeHiddenElements: true });
const getLayerA11y = (layer: string): Pick<ViewProps, 'accessibilityElementsHidden' | 'importantForAccessibility'> =>
    getLayer(layer).props;

describe('CollapsibleHeader rendering', () => {
    it('renders caller-owned persistent content once above transition layers', () => {
        expect.hasAssertions();
        render(<Subject withPersistentContent />);

        expect(screen.getByTestId('expanded-content')).toBeOnTheScreen();
        expect(screen.getByTestId('collapsed-content', { includeHiddenElements: true })).toBeOnTheScreen();
        expect(screen.getAllByTestId('persistent-content')).toHaveLength(1);
        expect(getLayer('persistent')).toHaveProp('pointerEvents', 'box-none');
        expect(screen.getByTestId('header')).toHaveProp('accessibilityLabel', 'Account summary');
        expect(screen.getByTestId('header')).toHaveStyle({ paddingTop: OUTER_PADDING });
    });

    it('skips the persistent layer and layer test identifiers when not configured', () => {
        expect.hasAssertions();
        render(
            <CollapsibleHeader
                scrollY={makeMutable(0)}
                expandedHeight={EXPANDED_HEIGHT}
                collapsedHeight={COLLAPSED_HEIGHT}
                expandedContent={<Text>Expanded</Text>}
                collapsedContent={<Text testID="collapsed-content">Collapsed</Text>}
            />
        );

        expect(screen.queryByTestId('header-persistent', { includeHiddenElements: true })).toBeNull();
        expect(screen.queryByTestId('header-expanded', { includeHiddenElements: true })).toBeNull();
        expect(screen.getByTestId('collapsed-content', { includeHiddenElements: true })).toBeOnTheScreen();
    });

    it('hides the invisible layer from the accessibility tree at each endpoint', () => {
        expect.hasAssertions();
        render(<Subject />);

        expect(getLayerA11y('expanded').accessibilityElementsHidden).toBe(false);
        expect(getLayerA11y('expanded').importantForAccessibility).toBe('auto');
        expect(getLayerA11y('collapsed').accessibilityElementsHidden).toBe(true);
        expect(getLayerA11y('collapsed').importantForAccessibility).toBe('no-hide-descendants');

        render(<Subject scrollOffset={COLLAPSE_DISTANCE} />);

        expect(getLayerA11y('expanded').accessibilityElementsHidden).toBe(true);
        expect(getLayerA11y('collapsed').accessibilityElementsHidden).toBe(false);
    });

    it('keeps the header in layout flow by default and pins it in overlay mode', () => {
        expect.hasAssertions();
        render(<Subject />);
        const getContainerStyle = (): ViewStyle =>
            // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- ReactTestInstance props are untyped; only the style prop is read
            StyleSheet.flatten((screen.getByTestId('header').props as { style: StyleProp<ViewStyle> }).style) ?? {};

        expect(getContainerStyle().position).toBeUndefined();

        render(<Subject mode="overlay" />);

        expect(getContainerStyle()).toMatchObject({
            position: 'absolute',
            top: 0,
            right: 0,
            left: 0,
            paddingTop: OUTER_PADDING,
        });
    });

    it('defaults the collapse distance to the height delta', () => {
        expect.hasAssertions();
        render(<Subject collapseDistance={DEFAULT_COLLAPSE_DISTANCE} scrollOffset={DEFAULT_COLLAPSE_DISTANCE} />);

        expect(getAnimatedStyle(getLayer('header'))).toMatchObject({ height: COLLAPSED_HEIGHT });
    });

    it.each([
        { name: 'stretches the header on overscroll when enabled', stretchOnOverscroll: true, height: STRETCHED_HEIGHT },
        { name: 'clamps the header on overscroll by default', stretchOnOverscroll: false, height: EXPANDED_HEIGHT },
    ])('$name', ({ stretchOnOverscroll, height }) => {
        expect.hasAssertions();
        render(<Subject scrollOffset={NEGATIVE_SCROLL_OFFSET} stretchOnOverscroll={stretchOnOverscroll} />);

        expect(getAnimatedStyle(getLayer('header'))).toMatchObject({ height });
    });
});

describe('CollapsibleHeader scroll wiring', () => {
    it('requires a scrollY prop or provider ancestor', () => {
        expect.hasAssertions();

        expect(() => render(<ProviderlessSubject />)).toThrow(
            'CollapsibleHeader requires a scrollY prop or a CollapsibleHeaderProvider ancestor'
        );
    });

    it('rejects snapping combined with a caller-owned scrollY prop', () => {
        expect.hasAssertions();

        expect(() => render(<Subject snap />)).toThrow(
            'CollapsibleHeader snap scrolls the CollapsibleHeaderProvider scrollable, so it cannot combine with a scrollY prop'
        );
    });
});

describe('CollapsibleHeader geometry', () => {
    it.each([
        ['expandedHeight', { expandedHeight: 0 }, 'expandedHeight must be a finite number greater than zero'],
        ['expandedHeight', { expandedHeight: Infinity }, 'expandedHeight must be a finite number greater than zero'],
        ['collapsedHeight', { collapsedHeight: 0 }, 'collapsedHeight must be a finite number greater than zero'],
        ['collapsedHeight', { collapsedHeight: Infinity }, 'collapsedHeight must be a finite number greater than zero'],
        ['collapseDistance', { collapseDistance: 0 }, 'collapseDistance must be a finite number greater than zero'],
        ['collapseDistance', { collapseDistance: Infinity }, 'collapseDistance must be a finite number greater than zero'],
        ['collapseStart', { collapseStart: -1 }, 'collapseStart must be a finite number greater than or equal to zero'],
        [
            'collapseStart',
            { collapseStart: Infinity },
            'collapseStart must be a finite number greater than or equal to zero',
        ],
        [
            'height order',
            { expandedHeight: INVALID_EXPANDED_HEIGHT, collapsedHeight: COLLAPSED_HEIGHT },
            'expandedHeight must be greater than or equal to collapsedHeight',
        ],
    ])('rejects invalid %s geometry', (_name, overrides, message) => {
        expect.hasAssertions();

        expect(() => render(<Subject {...overrides} />)).toThrow(message);
    });
});

describe('CollapsibleHeader motion config', () => {
    it.each(
        progressFields.flatMap(field => [
            { field, value: INVALID_LOW_PROGRESS },
            { field, value: INVALID_HIGH_PROGRESS },
            { field, value: Infinity },
        ])
    )('rejects invalid $field progress $value', ({ field, value }) => {
        expect.hasAssertions();

        const motion = { [field]: value };

        expect(() => render(<Subject motion={motion} />)).toThrow(`${field} must be between zero and one`);
    });

    it.each(['expandedTranslateY', 'collapsedTranslateY'] as const)('rejects non-finite %s motion', field => {
        expect.hasAssertions();

        const motion = { [field]: Infinity };

        expect(() => render(<Subject motion={motion} />)).toThrow(`${field} must be a finite number`);
    });

    it.each([0, Infinity])('rejects invalid expandedScale motion %s', expandedScale => {
        expect.hasAssertions();

        const motion = { expandedScale };

        expect(() => render(<Subject motion={motion} />)).toThrow('expandedScale must be a finite number greater than zero');
    });

    it('rejects collapsed opacity starting after expanded opacity ends', () => {
        expect.hasAssertions();

        const motion = { collapsedOpacityStartProgress: 0.7, expandedOpacityEndProgress: 0.6 };

        expect(() => render(<Subject motion={motion} />)).toThrow(
            'collapsedOpacityStartProgress must be less than or equal to expandedOpacityEndProgress'
        );
    });
});
