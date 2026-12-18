import { render } from '@testing-library/react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { makeMutable } from 'react-native-reanimated';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { isDefined } from '@rnw-community/shared';

import { SCREEN_CHROME_DEFAULT_CONFIG } from '../constant/screen-chrome-default-config.constant.web';

import { EdgeFade } from './edge-fade.web';
import { getWebEdgeFadeBlurLayers } from './util/get-web-edge-fade-blur-layers/get-web-edge-fade-blur-layers.util';

import type { EdgeFadeBandRenderer } from './edge-fade-band-renderer.type';
import type { EdgeFadeScrollAnimationInterface } from './edge-fade-scroll-animation.interface';
import type { WebEdgeFadeStyleInterface } from './web-edge-fade-style.interface';
import type { StyleProp } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';

type HostInstance = ReturnType<ReturnType<typeof render>['getByTestId']>;

const stringContaining = (value: string): unknown => expect.stringContaining(value);
const stringMatching = (pattern: RegExp): unknown => expect.stringMatching(pattern);
const TOP_SCROLL_ANIMATION: EdgeFadeScrollAnimationInterface = { opacityInputRange: [0, 20] };
const renderInstanceBand = () => <View testID="instance-band" />;

const findAncestorOfType = (node: HostInstance | null, type: unknown): HostInstance | null =>
    node === null || node.type === type ? node : findAncestorOfType(node.parent, type);

let mockReducedTransparency = false;
const mockScrollY = { get: vi.fn(() => 0) };
const mockContext: {
    colorScheme: 'light';
    config: typeof SCREEN_CHROME_DEFAULT_CONFIG;
    renderEdgeFadeBand?: EdgeFadeBandRenderer;
    externalScrollY?: SharedValue<number>;
} = {
    colorScheme: 'light',
    config: SCREEN_CHROME_DEFAULT_CONFIG,
};

vi.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 10, right: 20, bottom: 30, left: 40 }),
}));
vi.mock('./hooks/use-edge-fade-reduced-transparency.hook', () => ({
    useEdgeFadeReducedTransparency: () => mockReducedTransparency,
}));
vi.mock('../hooks/use-screen-chrome/use-screen-chrome.hook', () => ({ useScreenChrome: () => mockContext }));
vi.mock('@rnw-community/react-native-collapsible-header', () => ({
    useCollapsibleHeaderScroll: () => ({ scrollY: mockScrollY }),
}));

const ORIGINAL_NAVIGATOR_DESCRIPTOR = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
const setNavigator = (value: unknown): void => {
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value });
};

beforeEach(() => {
    mockReducedTransparency = false;
    mockContext.renderEdgeFadeBand = void 0;
    mockScrollY.get.mockReturnValue(0);
});

afterEach(() => {
    Object.defineProperty(globalThis, 'navigator', ORIGINAL_NAVIGATOR_DESCRIPTOR ?? { configurable: true, value: void 0 });
});

const WEB_TOP_BAND = 86;
const WEB_TOP_RADIUS = 18;
const WEB_TOP_PLATEAU = 10 / WEB_TOP_BAND;
const TALL_CHROME = 60;
const MASK_STOP_COUNT = 9;
const MASK_STOP_FRACTIONS = Array.from({ length: MASK_STOP_COUNT }, (_, index) => index / (MASK_STOP_COUNT - 1));
const TOP_MASK_COLORS =
    '#000000|rgba(0,0,0,0.984)|rgba(0,0,0,0.896)|rgba(0,0,0,0.727)|rgba(0,0,0,0.5)|rgba(0,0,0,0.273)|rgba(0,0,0,0.104)|rgba(0,0,0,0.016)|transparent'.split(
        '|'
    );
const WEB_TOP_BLUR_LAYERS = getWebEdgeFadeBlurLayers('top', WEB_TOP_RADIUS, WEB_TOP_BAND, WEB_TOP_PLATEAU);
const SAFARI_IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1';
const CHROMIUM_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36';

const renderFade = (props: React.ComponentProps<typeof EdgeFade>): HostInstance =>
    render(<EdgeFade testID="fade" {...props} />).getByTestId(props.testID ?? 'fade', { includeHiddenElements: true });

const flattenStyle = ({ props: { style } }: HostInstance): WebEdgeFadeStyleInterface =>
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- ReactTestInstance props are untyped; only the style prop is read
    StyleSheet.flatten(style as StyleProp<WebEdgeFadeStyleInterface>) ?? {};

const getLayerNodes = (root: HostInstance): HostInstance[] =>
    root.findAll(node => typeof node.type === 'string' && node !== root);

const getLayerStyles = (root: HostInstance): WebEdgeFadeStyleInterface[] => getLayerNodes(root).map(flattenStyle);

const renderChildLayers = (child: React.ReactNode): WebEdgeFadeStyleInterface[] =>
    getLayerStyles(render(<View testID="child">{child}</View>).getByTestId('child'));

const getBlurLayerStyles = (root: HostInstance): WebEdgeFadeStyleInterface[] =>
    getLayerStyles(root).filter(({ backdropFilter }) => isDefined(backdropFilter));

const getWashStyle = (root: HostInstance): WebEdgeFadeStyleInterface | undefined =>
    getLayerStyles(root).find(({ backgroundImage }) => isDefined(backgroundImage));

describe('EdgeFade web', () => {
    it('renders the web defaults as an edge-anchored blur cascade under a plateau-aligned masked wash', () => {
        expect.hasAssertions();

        const fade = renderFade({ testID: 'top-fade', position: 'top' });
        const wash = getWashStyle(fade);

        expect(fade).toHaveProp('pointerEvents', 'none');
        expect(findAncestorOfType(fade, View)?.props).toHaveProperty('aria-hidden', true);
        expect(flattenStyle(fade)).toEqual({
            position: 'absolute',
            left: 0,
            right: 0,
            zIndex: 2,
            height: WEB_TOP_BAND,
            top: 0,
        });
        expect(getLayerNodes(fade).every(({ props: { jestAnimatedStyle } }) => !isDefined(jestAnimatedStyle))).toBe(true);
        expect(getBlurLayerStyles(fade).map(({ backdropFilter }) => backdropFilter)).toEqual(
            WEB_TOP_BLUR_LAYERS.map(({ backdropFilter }) => backdropFilter)
        );
        expect(getBlurLayerStyles(fade)[0].backdropFilter).toContain('saturate(1.08)');
        expect(wash).toMatchObject({
            position: 'absolute',
            top: 0,
            bottom: 0,
            backgroundImage: stringMatching(
                /^linear-gradient\(to bottom, rgba\(255,255,255,0\.52\) 0%, rgba\(255,255,255,0\.52\) 11\.6279%, rgba\(255,255,255,0\.08\) 100%\)$/u
            ),
        });
        expect(wash?.maskImage).toMatch(/^linear-gradient\(to bottom, #000000 11\.6279%, /u);
    });

    it('keeps the safe-area plateau whatever chrome height it is given', () => {
        expect.hasAssertions();

        expect(
            getBlurLayerStyles(renderFade({ position: 'top', chromeHeight: TALL_CHROME })).map(({ maskImage }) => maskImage)
        ).toEqual(WEB_TOP_BLUR_LAYERS.map(({ maskImage }) => maskImage));
    });

    it('fades every band layer by scroll instead of the container, keeping explicit zero blur and consumer styles', () => {
        expect.hasAssertions();

        mockScrollY.get.mockReturnValue(10);

        const fade = renderFade({
            testID: 'bottom-fade',
            position: 'bottom',
            height: 50,
            intensity: 0,
            scrollAnimation: { opacityInputRange: [0, 20] },
            style: { zIndex: 9 },
        });
        const layers = getLayerStyles(fade);

        expect(fade).toHaveStyle({ height: 80, bottom: 0, zIndex: 9 });
        expect(flattenStyle(fade)).not.toHaveProperty('opacity');
        expect(getLayerNodes(fade).every(({ props: { jestAnimatedStyle } }) => isDefined(jestAnimatedStyle))).toBe(true);
        expect(layers.length).toBeGreaterThan(1);
        expect(layers.map(({ opacity }) => opacity)).toEqual(layers.map(() => 0.5));
        expect(getBlurLayerStyles(fade)[0].backdropFilter).toMatch(/^blur\(/u);
        expect(getWashStyle(fade)).toMatchObject({
            backgroundImage: stringContaining('rgba(255,255,255,0.08) 0%'),
        });
    });

    it('renders no blur layers and paints the fallback scrim under reduced transparency', () => {
        expect.hasAssertions();

        mockReducedTransparency = true;

        const fade = renderFade({ testID: 'top-fade', position: 'top' });

        expect(getBlurLayerStyles(fade)).toEqual([]);
        expect(getWashStyle(fade)?.backgroundImage).toBe(
            'linear-gradient(to bottom, rgba(255,255,255,0.92) 0%, rgba(255,255,255,0.92) 11.6279%, rgba(255,255,255,0.18) 100%)'
        );
    });
});

describe('EdgeFade web engine layer cap', () => {
    it.each([
        ['Safari iPhone', { userAgent: SAFARI_IPHONE_UA }, 1],
        ['Chromium', { userAgent: CHROMIUM_UA }, WEB_TOP_BLUR_LAYERS.length],
        ['missing navigator', void 0, WEB_TOP_BLUR_LAYERS.length],
    ])('uses %d blur layer(s) for %s', (_label, navigatorValue, expectedCount) => {
        expect.hasAssertions();

        setNavigator(navigatorValue);

        expect(getBlurLayerStyles(renderFade({ position: 'top' }))).toHaveLength(expectedCount);
    });
});

describe('EdgeFade web band renderer', () => {
    const { colors, fallbackColors } = SCREEN_CHROME_DEFAULT_CONFIG;

    it('keeps positioning, opacity and inertness on the container while handing the visuals to the renderer', () => {
        expect.hasAssertions();

        mockScrollY.get.mockReturnValue(10);

        const renderBand = vi.fn<EdgeFadeBandRenderer>(({ blur, defaultBand }) => (
            <View testID="custom-band">
                {blur}
                {defaultBand}
            </View>
        ));
        const screen = render(
            <EdgeFade testID="top-fade" position="top" renderBand={renderBand} scrollAnimation={TOP_SCROLL_ANIMATION} />
        );
        const fade = screen.getByTestId('top-fade', { includeHiddenElements: true });

        expect(renderBand).toHaveBeenCalledWith(
            expect.objectContaining({
                position: 'top',
                colorScheme: 'light',
                height: 86,
                washColors: [colors.light.solid, colors.light.wash],
                maskColors: TOP_MASK_COLORS,
                maskLocations: MASK_STOP_FRACTIONS.map(fraction => WEB_TOP_PLATEAU + (1 - WEB_TOP_PLATEAU) * fraction),
            })
        );
        expect(findAncestorOfType(fade, View)?.props).toHaveProperty('aria-hidden', true);
        expect(fade).toHaveStyle({ height: 86, top: 0, opacity: 0.5 });
        const anyString: unknown = expect.any(String);
        const blurLayerStyleMatcher: unknown = expect.objectContaining({ backdropFilter: anyString });

        expect(fade).not.toHaveProp('style', expect.arrayContaining([blurLayerStyleMatcher]));
        expect(screen.getByTestId('custom-band', { includeHiddenElements: true }).children).toHaveLength(2);
    });

    it('builds a blur-layers-only element and a complete default band for the renderer', () => {
        expect.hasAssertions();

        const renderBand = vi.fn<EdgeFadeBandRenderer>(() => null);

        render(<EdgeFade position="top" renderBand={renderBand} />);

        const [[{ blur, defaultBand }]] = renderBand.mock.calls;
        const blurLayers = renderChildLayers(blur);
        const defaultBandLayers = renderChildLayers(defaultBand);

        expect(blurLayers).toHaveLength(WEB_TOP_BLUR_LAYERS.length + 1);
        expect(blurLayers[0]).toEqual({ flex: 1 });
        expect(blurLayers[1]).toHaveProperty('backdropFilter', WEB_TOP_BLUR_LAYERS[0].backdropFilter);
        expect(defaultBandLayers).toHaveLength(WEB_TOP_BLUR_LAYERS.length + 2);
        expect(defaultBandLayers[1]).toHaveProperty('backdropFilter', WEB_TOP_BLUR_LAYERS[0].backdropFilter);
        expect(defaultBandLayers[defaultBandLayers.length - 1]).toMatchObject({
            maskImage: stringMatching(/^linear-gradient\(to bottom, #000000 11\.6279%, /u),
            backgroundImage: stringContaining('rgba(255,255,255,0.52) 11.6279%'),
        });
    });

    it('hands an empty blur and the fallback colors to the renderer under reduced transparency', () => {
        expect.hasAssertions();

        mockReducedTransparency = true;

        const renderBand = vi.fn<EdgeFadeBandRenderer>(() => null);

        render(<EdgeFade position="top" renderBand={renderBand} />);

        const [[{ blur, washColors }]] = renderBand.mock.calls;

        expect(washColors).toEqual([fallbackColors?.light.solid, fallbackColors?.light.wash]);
        expect(renderChildLayers(blur)).toEqual([{ flex: 1 }]);
    });
});

describe('EdgeFade web band renderer provider integration', () => {
    it('inherits the provider renderer and prefers the per-instance renderer over it', () => {
        expect.hasAssertions();

        mockContext.renderEdgeFadeBand = () => <View testID="provider-band" />;

        expect(
            render(<EdgeFade position="bottom" />).getByTestId('provider-band', { includeHiddenElements: true })
        ).toBeTruthy();

        const overridden = render(<EdgeFade position="bottom" renderBand={renderInstanceBand} />);

        expect(overridden.getByTestId('instance-band', { includeHiddenElements: true })).toBeTruthy();
        expect(overridden.queryByTestId('provider-band', { includeHiddenElements: true })).toBeNull();
    });

    it('fades from the provider external scroll offset instead of the provider-owned one', () => {
        expect.hasAssertions();

        mockScrollY.get.mockReturnValue(0);
        mockContext.externalScrollY = makeMutable(10);

        const fade = renderFade({ position: 'top', scrollAnimation: { opacityInputRange: [0, 20] } });

        mockContext.externalScrollY = void 0;

        expect(getLayerStyles(fade).map(({ opacity }) => opacity)).toEqual(getLayerStyles(fade).map(() => 0.5));
    });
});
