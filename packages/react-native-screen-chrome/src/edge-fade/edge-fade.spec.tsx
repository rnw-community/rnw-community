import { render } from '@testing-library/react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { isDefined } from '@rnw-community/shared';

import { SCREEN_CHROME_DEFAULT_CONFIG } from '../constant/screen-chrome-default-config.constant';

import { EdgeFade } from './edge-fade';

import type { ScreenChromeColorScheme } from '../type/screen-chrome-color-scheme.type';
import type { EdgeFadeBandRenderer } from './edge-fade-band-renderer.type';
import type { EdgeFadePosition } from './edge-fade-position.type';
import type { EdgeFadeScrollAnimationInterface } from './edge-fade-scroll-animation.interface';
import type { RenderResult } from '@testing-library/react-native';
import type { StyleProp, ViewStyle } from 'react-native';

const TOP_INSET = 10;
const BOTTOM_INSET = 30;
const DEFAULT_BLUR_RADIUS = 18;
const TALL_CHROME_HEIGHT = 84;
const TOP_BAND_HEIGHT = SCREEN_CHROME_DEFAULT_CONFIG.topFadeHeight + TOP_INSET;
const BOTTOM_BAND_HEIGHT = SCREEN_CHROME_DEFAULT_CONFIG.bottomFadeHeight + BOTTOM_INSET;
const MASK_STOP_COUNT = 9;
const MASK_STOP_FRACTIONS = Array.from({ length: MASK_STOP_COUNT }, (_, index) => index / (MASK_STOP_COUNT - 1));
const TOP_PLATEAU = TOP_INSET / TOP_BAND_HEIGHT;
const NATIVE_TOP_MASK_LOCATIONS = MASK_STOP_FRACTIONS.map(fraction => TOP_PLATEAU + (1 - TOP_PLATEAU) * fraction);
const TOP_MASK_COLORS = [
    '#000000',
    'rgba(0,0,0,0.984)',
    'rgba(0,0,0,0.896)',
    'rgba(0,0,0,0.727)',
    'rgba(0,0,0,0.5)',
    'rgba(0,0,0,0.273)',
    'rgba(0,0,0,0.104)',
    'rgba(0,0,0,0.016)',
    'transparent',
];
const mockScrollY = { get: vi.fn(() => 0) };
const mockConfig = SCREEN_CHROME_DEFAULT_CONFIG;
const hidden = { includeHiddenElements: true };
let mockReducedTransparency = false;
let mockColorScheme: ScreenChromeColorScheme = 'light';
let mockRenderEdgeFadeBand: EdgeFadeBandRenderer | undefined = void 0;
let mockExternalScrollY: { readonly get: () => number } | undefined = void 0;

vi.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 10, right: 20, bottom: 30, left: 40 }),
}));
vi.mock('./hooks/use-edge-fade-reduced-transparency.hook', () => ({
    useEdgeFadeReducedTransparency: () => mockReducedTransparency,
}));
vi.mock('../hooks/use-screen-chrome/use-screen-chrome.hook', () => ({
    useScreenChrome: () => ({
        colorScheme: mockColorScheme,
        config: mockConfig,
        renderEdgeFadeBand: mockRenderEdgeFadeBand,
        externalScrollY: mockExternalScrollY,
    }),
}));
vi.mock('@rnw-community/react-native-collapsible-header', () => ({
    useCollapsibleHeaderScroll: () => ({ scrollY: mockScrollY }),
}));

const INTENSITY_SCROLL_ANIMATION: EdgeFadeScrollAnimationInterface = {
    opacityInputRange: [0, 80],
    intensityInputRange: [0, 80],
    maxIntensity: 60,
};
const OPACITY_SCROLL_ANIMATION: EdgeFadeScrollAnimationInterface = { opacityInputRange: [0, 80] };
const renderWrappedBand: EdgeFadeBandRenderer = ({ defaultBand }) => <View testID="wrapper">{defaultBand}</View>;
const renderNothing: EdgeFadeBandRenderer = () => null;
const renderInstanceBand: EdgeFadeBandRenderer = () => <View testID="instance-band" />;

interface BlurProps {
    readonly position: string;
    readonly radius: number;
    readonly plateau: number;
}

type TestInstance = ReturnType<RenderResult['getByTestId']>;

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the native blur is registered by its string name, which the typed query signature cannot express
const BLUR_TYPE = 'ScreenChromeProgressiveBlurView' as never;
const getBlur = (screen: RenderResult) => screen.UNSAFE_getByType(BLUR_TYPE);
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- ReactTestInstance props are untyped; the blur always receives BlurProps
const getBlurProps = (screen: RenderResult): BlurProps => getBlur(screen).props as BlurProps;
const getStyle = (node: TestInstance | null | undefined): ViewStyle =>
    StyleSheet.flatten((node?.props as { readonly style?: StyleProp<ViewStyle> } | undefined)?.style) ?? {};

beforeEach(() => {
    mockReducedTransparency = false;
    mockColorScheme = 'light';
    mockRenderEdgeFadeBand = void 0;
    mockExternalScrollY = void 0;
    mockScrollY.get.mockReturnValue(0);
});

describe('EdgeFade native', () => {
    it('renders an inert band anchored to the screen edge', () => {
        expect.hasAssertions();

        const screen = render(<EdgeFade testID="top-fade" position="top" />);
        const fade = screen.getByTestId('top-fade', hidden);

        expect(fade).toHaveProp('pointerEvents', 'none');
        expect(fade).toHaveProp('accessible', false);
        expect(fade).toHaveProp('accessibilityElementsHidden', true);
        expect(fade).toHaveProp('importantForAccessibility', 'no-hide-descendants');
        expect(fade).toHaveStyle({ height: TOP_BAND_HEIGHT, top: 0 });
    });

    it.each<[EdgeFadePosition, number | undefined, number]>([
        ['top', void 0, TOP_INSET / TOP_BAND_HEIGHT],
        ['bottom', void 0, BOTTOM_INSET / BOTTOM_BAND_HEIGHT],
        ['top', TALL_CHROME_HEIGHT, TOP_INSET / TOP_BAND_HEIGHT],
        ['bottom', TALL_CHROME_HEIGHT, BOTTOM_INSET / BOTTOM_BAND_HEIGHT],
    ])(
        'holds the %s native blur over the safe-area plateau whatever the chrome height (%s)',
        (position, chromeHeight, plateau) => {
            expect.hasAssertions();

            mockColorScheme = 'dark';

            expect(
                getBlurProps(render(<EdgeFade position={position} intensity={40} chromeHeight={chromeHeight} />))
            ).toStrictEqual({ style: { flex: 1 }, position, radius: 18, plateau });
        }
    );

    it('caps the plateau so the blur always keeps a ramp inside a short band', () => {
        expect.hasAssertions();

        expect(getBlurProps(render(<EdgeFade position="top" height={20} />)).plateau).toBe(0);
    });

    it.each([0, 20, 40, 80])('keeps a default band visible at scroll offset %s', scrollOffset => {
        expect.hasAssertions();

        mockScrollY.get.mockReturnValue(scrollOffset);

        const screen = render(<EdgeFade testID="persistent-fade" position="top" />);

        expect(screen.getByTestId('persistent-fade', hidden)).not.toHaveStyle({ opacity: 0 });
        expect(getBlurProps(screen).radius).toBe(DEFAULT_BLUR_RADIUS);
    });

    it('fades the band and its blur by scroll while the blur radius stays at the maximum intensity', () => {
        expect.hasAssertions();

        mockScrollY.get.mockReturnValue(40);

        const screen = render(
            <EdgeFade testID="bottom-fade" position="bottom" scrollAnimation={INTENSITY_SCROLL_ANIMATION} />
        );

        expect(screen.getByTestId('bottom-fade', hidden)).toHaveStyle({ opacity: 0.5 });
        expect(getBlurProps(screen).radius).toBe(27);
        expect(getStyle(getBlur(screen).parent).opacity).toBe(0.5);
    });

    it('reads the scroll offset from the provider external scroll value when one is set', () => {
        expect.hasAssertions();

        mockExternalScrollY = { get: () => 20 };

        const screen = render(<EdgeFade testID="top-fade" position="top" scrollAnimation={OPACITY_SCROLL_ANIMATION} />);

        expect(screen.getByTestId('top-fade', hidden)).toHaveStyle({ opacity: 0.25 });
    });

    it('paints the wash as one plateau-aligned gradient eased out by the smootherstep mask stops', () => {
        expect.hasAssertions();

        const screen = render(<EdgeFade testID="top-fade" position="top" />);
        const wash = screen
            .getByTestId('top-fade', hidden)
            .findAll(node => typeof node.type === 'string' && isDefined(getStyle(node).experimental_backgroundImage));
        const image = getStyle(wash[0]).experimental_backgroundImage;

        expect(image).toMatch(
            /^linear-gradient\(to bottom, rgba\(255,255,255,0\.522\) 0%, rgba\(255,255,255,0\.522\) 7\.2464%, /u
        );
        expect(image).toMatch(/rgba\(255,255,255,0\) 100%\)$/u);
    });
});

describe('EdgeFade native reduced transparency', () => {
    it('drops the live blur and paints the fallback scrim instead', () => {
        expect.hasAssertions();

        mockReducedTransparency = true;

        const screen = render(<EdgeFade testID="top-fade" position="top" />);
        const wash = screen
            .getByTestId('top-fade', hidden)
            .findAll(node => typeof node.type === 'string' && isDefined(getStyle(node).experimental_backgroundImage));

        expect(screen.UNSAFE_queryByType(BLUR_TYPE)).toBeNull();
        expect(getStyle(wash[0]).experimental_backgroundImage).toMatch(
            /^linear-gradient\(to bottom, rgba\(255,255,255,0\.922\) 0%, rgba\(255,255,255,0\.922\) 7\.2464%, /u
        );
    });

    it('hands a null blur and the fallback colors to the band renderer', () => {
        expect.hasAssertions();

        mockReducedTransparency = true;
        mockColorScheme = 'dark';

        const renderBand = vi.fn<EdgeFadeBandRenderer>(() => null);

        render(<EdgeFade position="bottom" renderBand={renderBand} />);

        expect(renderBand).toHaveBeenCalledWith(
            expect.objectContaining({
                blur: null,
                washColors: [mockConfig.fallbackColors?.dark.wash, mockConfig.fallbackColors?.dark.solid],
            })
        );
    });
});

describe('EdgeFade native band renderer', () => {
    it('hands the resolved band visuals to a per-instance renderer inside the inert animated container', () => {
        expect.hasAssertions();

        const renderBand = vi.fn<EdgeFadeBandRenderer>(({ blur }) => <View testID="custom-band">{blur}</View>);
        const screen = render(<EdgeFade position="top" renderBand={renderBand} />);

        expect(renderBand).toHaveBeenCalledWith(
            expect.objectContaining({
                position: 'top',
                colorScheme: 'light',
                height: TOP_BAND_HEIGHT,
                washColors: [mockConfig.colors.light.solid, mockConfig.colors.light.wash],
                maskColors: TOP_MASK_COLORS,
                maskLocations: NATIVE_TOP_MASK_LOCATIONS,
            })
        );
        expect(screen.getByTestId('custom-band', hidden)).toBeTruthy();
        expect(getBlur(screen)).toBeTruthy();
    });

    it('lets a renderer wrap the default band and renders nothing when it returns null', () => {
        expect.hasAssertions();

        const wrapped = render(<EdgeFade position="bottom" renderBand={renderWrappedBand} />);

        expect(wrapped.getByTestId('wrapper', hidden)).toBeTruthy();
        expect(getBlur(wrapped)).toBeTruthy();
        expect(
            render(<EdgeFade testID="empty" position="top" renderBand={renderNothing} />).getByTestId('empty', hidden)
                .children
        ).toHaveLength(0);
    });

    it('inherits the provider renderer and prefers the per-instance renderer over it', () => {
        expect.hasAssertions();

        mockRenderEdgeFadeBand = () => <View testID="provider-band" />;

        expect(render(<EdgeFade position="top" />).getByTestId('provider-band', hidden)).toBeTruthy();

        const overridden = render(<EdgeFade position="top" renderBand={renderInstanceBand} />);

        expect(overridden.getByTestId('instance-band', hidden)).toBeTruthy();
        expect(overridden.queryByTestId('provider-band', hidden)).toBeNull();
    });
});
