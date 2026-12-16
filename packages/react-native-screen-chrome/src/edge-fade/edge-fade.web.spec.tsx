import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { isDefined } from '@rnw-community/shared';

import { SCREEN_CHROME_DEFAULT_CONFIG } from '../constant/screen-chrome-default-config.constant.web';

import { EdgeFade } from './edge-fade.web';
import { getWebEdgeFadeBlurLayers } from './util/get-web-edge-fade-blur-layers/get-web-edge-fade-blur-layers.util';

import type { EdgeFadeBandRenderer } from './edge-fade-band-renderer.type';
import type { WebEdgeFadeStyleInterface } from './web-edge-fade-style.interface';
import type { StyleProp } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';

let mockReducedTransparency = false;
const mockScrollY = { get: jest.fn(() => 0) };
const mockContext: {
    colorScheme: 'light';
    config: typeof SCREEN_CHROME_DEFAULT_CONFIG;
    renderEdgeFadeBand?: EdgeFadeBandRenderer;
    externalScrollY?: SharedValue<number>;
} = {
    colorScheme: 'light',
    config: SCREEN_CHROME_DEFAULT_CONFIG,
};

jest.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 10, right: 20, bottom: 30, left: 40 }),
}));
jest.mock('./hooks/use-edge-fade-reduced-transparency.hook', () => ({
    useEdgeFadeReducedTransparency: () => mockReducedTransparency,
}));
jest.mock('../hooks/use-screen-chrome/use-screen-chrome.hook', () => ({ useScreenChrome: () => mockContext }));
jest.mock('@rnw-community/react-native-collapsible-header', () => ({
    useCollapsibleHeaderScroll: () => ({ scrollY: mockScrollY }),
}));

beforeEach(() => {
    mockReducedTransparency = false;
    mockContext.renderEdgeFadeBand = void 0;
    mockScrollY.get.mockReturnValue(0);
});

const WEB_TOP_BAND = 86;
const WEB_TOP_RADIUS = 18;
const WEB_TOP_PLATEAU = 10 / WEB_TOP_BAND;
const TALL_CHROME = 60;
const MASK_STOP_COUNT = 9;
const MASK_STOP_FRACTIONS = Array.from({ length: MASK_STOP_COUNT }, (_, index) => index / (MASK_STOP_COUNT - 1));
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
const WEB_TOP_BLUR_LAYERS = getWebEdgeFadeBlurLayers('top', WEB_TOP_RADIUS, WEB_TOP_BAND, WEB_TOP_PLATEAU);

type HostInstance = ReturnType<ReturnType<typeof render>['getByTestId']>;

const flattenStyle = ({ props: { style } }: HostInstance): WebEdgeFadeStyleInterface =>
    StyleSheet.flatten(style as StyleProp<WebEdgeFadeStyleInterface>) ?? {};

const getLayerNodes = (root: HostInstance): HostInstance[] =>
    root.findAll(node => typeof node.type === 'string' && node !== root);

const getLayerStyles = (root: HostInstance): WebEdgeFadeStyleInterface[] => getLayerNodes(root).map(flattenStyle);

const getBlurLayerStyles = (root: HostInstance): WebEdgeFadeStyleInterface[] =>
    getLayerStyles(root).filter(({ backdropFilter }) => isDefined(backdropFilter));

const getWashStyle = (root: HostInstance): WebEdgeFadeStyleInterface | undefined =>
    getLayerStyles(root).find(({ backgroundImage }) => isDefined(backgroundImage));

describe('EdgeFade web', () => {
    it('renders the web defaults as an edge-anchored blur cascade under a plateau-aligned masked wash', () => {
        expect.hasAssertions();

        const screen = render(<EdgeFade testID="top-fade" position="top" />);
        const fade = screen.getByTestId('top-fade', { includeHiddenElements: true });
        const wash = getWashStyle(fade);

        expect(fade).toHaveProp('pointerEvents', 'none');
        expect(fade).toHaveProp('aria-hidden', true);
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
            backgroundImage: expect.stringMatching(
                /^linear-gradient\(to bottom, rgba\(255,255,255,0\.52\) 0%, rgba\(255,255,255,0\.52\) 11\.6279%, rgba\(255,255,255,0\.08\) 100%\)$/u
            ),
        });
        expect(wash?.maskImage).toMatch(/^linear-gradient\(to bottom, #000000 11\.6279%, /u);
    });

    it('keeps the safe-area plateau whatever chrome height it is given', () => {
        expect.hasAssertions();

        const screen = render(<EdgeFade testID="top-fade" position="top" chromeHeight={TALL_CHROME} />);
        const fade = screen.getByTestId('top-fade', { includeHiddenElements: true });

        expect(getBlurLayerStyles(fade).map(({ maskImage }) => maskImage)).toEqual(
            WEB_TOP_BLUR_LAYERS.map(({ maskImage }) => maskImage)
        );
    });

    it('fades every band layer by scroll instead of the container, keeping explicit zero blur and consumer styles', () => {
        expect.hasAssertions();

        mockScrollY.get.mockReturnValue(10);

        const screen = render(
            <EdgeFade
                testID="bottom-fade"
                position="bottom"
                height={50}
                intensity={0}
                scrollAnimation={{ opacityInputRange: [0, 20] }}
                style={{ zIndex: 9 }}
            />
        );
        const fade = screen.getByTestId('bottom-fade', { includeHiddenElements: true });
        const layers = getLayerStyles(fade);

        expect(fade).toHaveStyle({ height: 80, bottom: 0, zIndex: 9 });
        expect(flattenStyle(fade)).not.toHaveProperty('opacity');
        expect(getLayerNodes(fade).every(({ props: { jestAnimatedStyle } }) => isDefined(jestAnimatedStyle))).toBe(true);
        expect(layers.length).toBeGreaterThan(1);
        expect(layers.map(({ opacity }) => opacity)).toEqual(layers.map(() => 0.5));
        expect(getBlurLayerStyles(fade)[0].backdropFilter).toMatch(/^blur\(/u);
        expect(getWashStyle(fade)).toMatchObject({
            backgroundImage: expect.stringContaining('rgba(255,255,255,0.08) 0%'),
        });
    });

    it('renders no blur layers and paints the fallback scrim under reduced transparency', () => {
        expect.hasAssertions();

        mockReducedTransparency = true;

        const screen = render(<EdgeFade testID="top-fade" position="top" />);
        const fade = screen.getByTestId('top-fade', { includeHiddenElements: true });

        expect(getBlurLayerStyles(fade)).toEqual([]);
        expect(getWashStyle(fade)?.backgroundImage).toBe(
            'linear-gradient(to bottom, rgba(255,255,255,0.92) 0%, rgba(255,255,255,0.92) 11.6279%, rgba(255,255,255,0.18) 100%)'
        );
    });
});

describe('EdgeFade web band renderer', () => {
    it('keeps positioning, opacity and inertness on the container while handing the visuals to the renderer', () => {
        expect.hasAssertions();

        mockScrollY.get.mockReturnValue(10);

        const renderBand = jest.fn<EdgeFadeBandRenderer>(({ blur, defaultBand }) => (
            <View testID="custom-band">
                {blur}
                {defaultBand}
            </View>
        ));
        const screen = render(
            <EdgeFade
                testID="top-fade"
                position="top"
                renderBand={renderBand}
                scrollAnimation={{ opacityInputRange: [0, 20] }}
            />
        );
        const fade = screen.getByTestId('top-fade', { includeHiddenElements: true });

        expect(renderBand).toHaveBeenCalledWith(
            expect.objectContaining({
                position: 'top',
                colorScheme: 'light',
                height: 86,
                washColors: [
                    SCREEN_CHROME_DEFAULT_CONFIG.colors.light.solid,
                    SCREEN_CHROME_DEFAULT_CONFIG.colors.light.wash,
                ],
                maskColors: TOP_MASK_COLORS,
                maskLocations: MASK_STOP_FRACTIONS.map(fraction => WEB_TOP_PLATEAU + (1 - WEB_TOP_PLATEAU) * fraction),
            })
        );
        expect(fade).toHaveProp('aria-hidden', true);
        expect(fade).toHaveStyle({ height: 86, top: 0, opacity: 0.5 });
        expect(fade).not.toHaveProp(
            'style',
            expect.arrayContaining([expect.objectContaining({ backdropFilter: expect.any(String) })])
        );
        expect(screen.getByTestId('custom-band', { includeHiddenElements: true }).children).toHaveLength(2);
    });

    it('builds a blur-layers-only element and a complete default band for the renderer', () => {
        expect.hasAssertions();

        const renderBand = jest.fn<EdgeFadeBandRenderer>(() => null);

        render(<EdgeFade position="top" renderBand={renderBand} />);

        const [[{ blur, defaultBand }]] = renderBand.mock.calls;
        const blurLayers = getLayerStyles(render(<View testID="blur">{blur}</View>).getByTestId('blur'));
        const defaultBandLayers = getLayerStyles(
            render(<View testID="default-band">{defaultBand}</View>).getByTestId('default-band')
        );

        expect(blurLayers).toHaveLength(WEB_TOP_BLUR_LAYERS.length + 1);
        expect(blurLayers[0]).toEqual({ flex: 1 });
        expect(blurLayers[1]).toHaveProperty('backdropFilter', WEB_TOP_BLUR_LAYERS[0].backdropFilter);
        expect(defaultBandLayers).toHaveLength(WEB_TOP_BLUR_LAYERS.length + 2);
        expect(defaultBandLayers[1]).toHaveProperty('backdropFilter', WEB_TOP_BLUR_LAYERS[0].backdropFilter);
        expect(defaultBandLayers[defaultBandLayers.length - 1]).toMatchObject({
            maskImage: expect.stringMatching(/^linear-gradient\(to bottom, #000000 11\.6279%, /u),
            backgroundImage: expect.stringContaining('rgba(255,255,255,0.52) 11.6279%'),
        });
    });

    it('hands an empty blur and the fallback colors to the renderer under reduced transparency', () => {
        expect.hasAssertions();

        mockReducedTransparency = true;

        const renderBand = jest.fn<EdgeFadeBandRenderer>(() => null);

        render(<EdgeFade position="top" renderBand={renderBand} />);

        const [[{ blur, washColors }]] = renderBand.mock.calls;

        expect(washColors).toEqual([
            SCREEN_CHROME_DEFAULT_CONFIG.fallbackColors?.light.solid,
            SCREEN_CHROME_DEFAULT_CONFIG.fallbackColors?.light.wash,
        ]);
        expect(getLayerStyles(render(<View testID="blur">{blur}</View>).getByTestId('blur'))).toEqual([{ flex: 1 }]);
    });
});

describe('EdgeFade web band renderer provider integration', () => {
    it('inherits the provider renderer and prefers the per-instance renderer over it', () => {
        expect.hasAssertions();

        mockContext.renderEdgeFadeBand = () => <View testID="provider-band" />;

        const inherited = render(<EdgeFade position="bottom" />);

        expect(inherited.getByTestId('provider-band', { includeHiddenElements: true })).toBeTruthy();

        const overridden = render(<EdgeFade position="bottom" renderBand={() => <View testID="instance-band" />} />);

        expect(overridden.getByTestId('instance-band', { includeHiddenElements: true })).toBeTruthy();
        expect(overridden.queryByTestId('provider-band', { includeHiddenElements: true })).toBeNull();
    });

    it('fades from the provider external scroll offset instead of the provider-owned one', () => {
        expect.hasAssertions();

        mockScrollY.get.mockReturnValue(0);
        mockContext.externalScrollY = { get: () => 10 } as unknown as SharedValue<number>;

        const screen = render(
            <EdgeFade testID="external-fade" position="top" scrollAnimation={{ opacityInputRange: [0, 20] }} />
        );

        mockContext.externalScrollY = void 0;

        const layers = getLayerStyles(screen.getByTestId('external-fade', { includeHiddenElements: true }));

        expect(layers.map(({ opacity }) => opacity)).toEqual(layers.map(() => 0.5));
    });
});
