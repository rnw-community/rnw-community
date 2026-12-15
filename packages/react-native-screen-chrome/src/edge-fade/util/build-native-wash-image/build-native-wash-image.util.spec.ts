import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { Platform } from 'react-native';

import { SCREEN_CHROME_DEFAULT_CONFIG } from '../../../constant/screen-chrome-default-config.constant';
import { getEdgeFadeVisuals } from '../get-edge-fade-visuals/get-edge-fade-visuals.util';

import { buildNativeWashImage } from './build-native-wash-image.util';

import type { EdgeFadePosition } from '../../edge-fade-position.type';

const WASH_IMAGE = 'linear-gradient(to bottom, rgba(255,0,0,1) 0%, rgba(128,0,128,0.377) 50%, rgba(0,0,255,0) 100%)';
const CHROME_PLATEAU = 0.8;
const RGB_WASH_CONFIG = {
    ...SCREEN_CHROME_DEFAULT_CONFIG,
    colors: {
        ...SCREEN_CHROME_DEFAULT_CONFIG.colors,
        light: { solid: '#ff0000', wash: '#0000ff' },
    },
    maskStops: {
        ...SCREEN_CHROME_DEFAULT_CONFIG.maskStops,
        top: { 0: { color: '#000000' }, 1: { color: 'transparent' } },
        bottom: { 0: { color: 'transparent' }, 1: { color: '#000000' } },
    },
};
const SCHEME_RGB = { light: '255,255,255', dark: '0,0,0' } as const;
const QUARTER = 0.25;
const MEDIUM_ALPHA = 0.7;
const ALPHA_TOLERANCE = 0.002;
const EASE_TOLERANCE = 0.005;
const SMOOTHERSTEP_CUBIC = 6;
const SMOOTHERSTEP_QUADRATIC = 15;
const SMOOTHERSTEP_LINEAR = 10;

const evaluateSmootherstep = (progress: number): number =>
    progress ** 3 * (progress * (progress * SMOOTHERSTEP_CUBIC - SMOOTHERSTEP_QUADRATIC) + SMOOTHERSTEP_LINEAR);
const ALPHAS = [0, 0.35, MEDIUM_ALPHA, 1];
const MID_PLATEAU = 0.46;
const HIGH_PLATEAU = 0.7;
const PLATEAUS = [0, 0.1, MID_PLATEAU, HIGH_PLATEAU];
const POSITIONS: readonly EdgeFadePosition[] = ['top', 'bottom'];
const MATRIX = (['light', 'dark'] as const).flatMap(scheme =>
    ALPHAS.flatMap(solidAlpha =>
        POSITIONS.flatMap(position =>
            PLATEAUS.map(plateau => ({ scheme, solidAlpha, washAlpha: solidAlpha / 3, position, plateau }))
        )
    )
);

const parseStops = (image: string) =>
    [...image.matchAll(/rgba\((\d+),(\d+),(\d+),([\d.]+)\) ([\d.]+)%/gu)].map(([, red, green, blue, alpha, offset]) => ({
        rgb: `${red},${green},${blue}`,
        alpha: Number(alpha),
        location: Number(offset) / 100,
    }));

afterEach(() => {
    jest.restoreAllMocks();
});

describe('buildNativeWashImage', () => {
    it.each(['ios', 'android'] as const)(
        'blends the wash colors along the band and multiplies their alpha by the mask on %s',
        platform => {
            expect.hasAssertions();

            jest.replaceProperty(Platform, 'OS', platform);

            expect(
                buildNativeWashImage({
                    washColors: ['#ff0000', 'rgba(0,0,255,0.5)'],
                    maskColors: ['#000000', 'rgba(0,0,0,0.5)', 'transparent'],
                    maskLocations: [0, 0.5, 1],
                })
            ).toBe(WASH_IMAGE);
        }
    );

    it('keeps the translucency of the configured wash colors at the screen edge', () => {
        expect.hasAssertions();

        expect(
            buildNativeWashImage({
                washColors: ['rgba(255,255,255,0.42)', 'rgba(255,255,255,0.08)'],
                maskColors: ['#000000', 'transparent'],
                maskLocations: [0, 1],
            })
        ).toBe('linear-gradient(to bottom, rgba(255,255,255,0.42) 0%, rgba(255,255,255,0) 100%)');
    });

    it('keeps the custom top edge color when the mask ramp moves inward', () => {
        expect.hasAssertions();

        const visuals = getEdgeFadeVisuals('top', 'light', RGB_WASH_CONFIG, CHROME_PLATEAU);

        expect(buildNativeWashImage(visuals, 'top', CHROME_PLATEAU)).toBe(
            'linear-gradient(to bottom, rgba(255,0,0,1) 0%, rgba(255,0,0,1) 80%, rgba(0,0,255,0) 100%)'
        );
    });

    it('keeps the custom bottom edge color when the mask ramp moves inward', () => {
        expect.hasAssertions();

        const visuals = getEdgeFadeVisuals('bottom', 'light', RGB_WASH_CONFIG, CHROME_PLATEAU);

        expect(buildNativeWashImage(visuals, 'bottom', CHROME_PLATEAU)).toBe(
            'linear-gradient(to bottom, rgba(0,0,255,0) 0%, rgba(255,0,0,1) 20%, rgba(255,0,0,1) 100%)'
        );
    });

    it('keeps the wash color progress on the raw location when the plateau fills the band', () => {
        expect.hasAssertions();

        expect(
            buildNativeWashImage(
                { washColors: ['#ff0000', '#0000ff'], maskColors: ['#000000', '#000000'], maskLocations: [0, 1] },
                'top',
                1
            )
        ).toBe('linear-gradient(to bottom, rgba(255,0,0,1) 0%, rgba(0,0,255,1) 100%)');
    });

    it('adds missing edge stops so the gradient always spans the whole band', () => {
        expect.hasAssertions();

        expect(
            buildNativeWashImage(
                {
                    washColors: ['#ff0000', '#0000ff'],
                    maskColors: ['#000000', 'transparent'],
                    maskLocations: [QUARTER, QUARTER * 3],
                },
                'top',
                0
            )
        ).toBe(
            'linear-gradient(to bottom, rgba(255,0,0,1) 0%, rgba(191,0,64,1) 25%, rgba(64,0,191,0) 75%, rgba(0,0,255,0) 100%)'
        );
    });

    it.each(MATRIX)(
        '$scheme $position plateau $plateau with solid alpha $solidAlpha eases the wash by the smootherstep mask and never paints more than the configured colors',
        ({ scheme, solidAlpha, washAlpha, position, plateau }) => {
            expect.hasAssertions();

            const config = {
                ...SCREEN_CHROME_DEFAULT_CONFIG,
                colors: {
                    ...SCREEN_CHROME_DEFAULT_CONFIG.colors,
                    [scheme]: {
                        solid: `rgba(${SCHEME_RGB[scheme]},${solidAlpha})`,
                        wash: `rgba(${SCHEME_RGB[scheme]},${washAlpha})`,
                    },
                },
            };
            const visuals = getEdgeFadeVisuals(position, scheme, config, plateau);
            const stops = parseStops(buildNativeWashImage(visuals, position, plateau));
            const fromEdge = position === 'top' ? stops : [...stops].reverse();
            const edgeDistance = (location: number) => (position === 'top' ? location : 1 - location);
            const [edgeStop] = fromEdge;

            expect(stops.every(({ rgb }) => rgb === SCHEME_RGB[scheme])).toBe(true);
            expect(edgeStop.alpha).toBeCloseTo(solidAlpha, 2);
            expect(fromEdge[fromEdge.length - 1].alpha).toBe(0);
            expect(stops.every(({ alpha }) => alpha <= solidAlpha + ALPHA_TOLERANCE)).toBe(true);
            expect(
                fromEdge.every(({ alpha }, index) => index === 0 || alpha <= fromEdge[index - 1].alpha + ALPHA_TOLERANCE)
            ).toBe(true);
            fromEdge.forEach(({ alpha, location }) => {
                const ramp = Math.max(0, (edgeDistance(location) - plateau) / (1 - plateau));
                const colorAlpha = solidAlpha + (washAlpha - solidAlpha) * ramp;

                expect(Math.abs(alpha - colorAlpha * (1 - evaluateSmootherstep(ramp)))).toBeLessThanOrEqual(EASE_TOLERANCE);
            });
        }
    );
});
