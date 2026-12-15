import { describe, expect, it } from '@jest/globals';

import { SCREEN_CHROME_DEFAULT_CONFIG } from '../../../constant/screen-chrome-default-config.constant';

import { getEdgeFadeVisuals } from './get-edge-fade-visuals.util';

const PLATEAU = 0.5;
const STOP_COUNT = 9;
const STOP_FRACTIONS = Array.from({ length: STOP_COUNT }, (_, index) => index / (STOP_COUNT - 1));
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
const BOTTOM_MASK_COLORS = [...TOP_MASK_COLORS].reverse();
describe('getEdgeFadeVisuals', () => {
    it('orders the wash from solid to wash at the top edge', () => {
        expect.hasAssertions();

        const { washColors } = getEdgeFadeVisuals('top', 'light', SCREEN_CHROME_DEFAULT_CONFIG);

        expect(washColors).toEqual([
            SCREEN_CHROME_DEFAULT_CONFIG.colors.light.solid,
            SCREEN_CHROME_DEFAULT_CONFIG.colors.light.wash,
        ]);
    });

    it('mirrors the wash order at the bottom edge', () => {
        expect.hasAssertions();

        const { washColors } = getEdgeFadeVisuals('bottom', 'light', SCREEN_CHROME_DEFAULT_CONFIG);

        expect(washColors).toEqual([
            SCREEN_CHROME_DEFAULT_CONFIG.colors.light.wash,
            SCREEN_CHROME_DEFAULT_CONFIG.colors.light.solid,
        ]);
    });

    it('resolves the nine easing stops of the top mask without a plateau', () => {
        expect.hasAssertions();

        const { maskColors, maskLocations } = getEdgeFadeVisuals('top', 'light', SCREEN_CHROME_DEFAULT_CONFIG);

        expect(maskColors).toEqual(TOP_MASK_COLORS);
        expect(maskLocations).toEqual(STOP_FRACTIONS);
    });

    it('resolves the nine easing stops of the bottom mask without a plateau', () => {
        expect.hasAssertions();

        const { maskColors, maskLocations } = getEdgeFadeVisuals('bottom', 'light', SCREEN_CHROME_DEFAULT_CONFIG);

        expect(maskColors).toEqual(BOTTOM_MASK_COLORS);
        expect(maskLocations).toEqual(STOP_FRACTIONS);
    });

    it('starts the top wash ramp at the plateau boundary and ends it at the inner edge', () => {
        expect.hasAssertions();

        const { maskLocations } = getEdgeFadeVisuals('top', 'light', SCREEN_CHROME_DEFAULT_CONFIG, PLATEAU);

        expect(maskLocations).toEqual(STOP_FRACTIONS.map(fraction => PLATEAU + (1 - PLATEAU) * fraction));
        expect(maskLocations[0]).toBe(PLATEAU);
        expect(maskLocations[maskLocations.length - 1]).toBe(1);
    });

    it('finishes the bottom wash ramp before the plateau', () => {
        expect.hasAssertions();

        const { maskLocations } = getEdgeFadeVisuals('bottom', 'light', SCREEN_CHROME_DEFAULT_CONFIG, PLATEAU);

        expect(maskLocations).toEqual(STOP_FRACTIONS.map(fraction => (1 - PLATEAU) * fraction));
        expect(maskLocations[0]).toBe(0);
        expect(maskLocations[maskLocations.length - 1]).toBe(1 - PLATEAU);
    });

    it('orders unsorted mask stop records by their position', () => {
        expect.hasAssertions();

        const config = {
            ...SCREEN_CHROME_DEFAULT_CONFIG,
            maskStops: {
                ...SCREEN_CHROME_DEFAULT_CONFIG.maskStops,
                top: { 1: { color: 'transparent' }, 0.5: { color: 'gray' }, 0: { color: 'black' } },
            },
        };

        expect(getEdgeFadeVisuals('top', 'light', config).maskColors).toEqual(['black', 'gray', 'transparent']);
    });

    it('preserves the top mask endpoint and stop ordering when the plateau fills the band', () => {
        expect.hasAssertions();

        const { maskColors, maskLocations } = getEdgeFadeVisuals('top', 'light', SCREEN_CHROME_DEFAULT_CONFIG, 1);

        expect(maskColors).toEqual(TOP_MASK_COLORS);
        expect(maskLocations).toEqual(STOP_FRACTIONS.map(() => 1));
    });

    it('preserves the bottom mask endpoint and stop ordering when the plateau fills the band', () => {
        expect.hasAssertions();

        const { maskColors, maskLocations } = getEdgeFadeVisuals('bottom', 'light', SCREEN_CHROME_DEFAULT_CONFIG, 1);

        expect(maskColors).toEqual(BOTTOM_MASK_COLORS);
        expect(maskLocations).toEqual(STOP_FRACTIONS.map(() => 0));
    });
});
