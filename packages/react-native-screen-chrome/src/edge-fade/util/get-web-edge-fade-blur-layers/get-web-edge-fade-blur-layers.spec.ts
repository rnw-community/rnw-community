import { describe, expect, it } from '@jest/globals';

import { getWebEdgeFadeBlurLayers } from './get-web-edge-fade-blur-layers.util';

const BAND_HEIGHT = 128;
const RADIUS = 22.5;
const NEGATIVE_RADIUS = -4;
const PLATEAU = 0.25;
const MAX_LAYERS = 6;
const MIN_LAYERS = 3;

const parseBlur = (backdropFilter: string | undefined): number =>
    Number(/blur\(([\d.]+)px\)/u.exec(backdropFilter ?? '')?.[1]);
const parseOpacities = (maskImage: string | undefined): number[] =>
    [...(maskImage ?? '').matchAll(/rgba\(0,0,0,([\d.]+)\) [\d.]+%/gu)].map(([, opacity]) => Number(opacity));

describe('getWebEdgeFadeBlurLayers', () => {
    it.each([
        [0, BAND_HEIGHT],
        [NEGATIVE_RADIUS, BAND_HEIGHT],
        [RADIUS, 0],
        [RADIUS, -10],
    ])('renders no layers for radius %s and height %s', (radius, height) => {
        expect.hasAssertions();

        expect(getWebEdgeFadeBlurLayers('top', radius, height, PLATEAU)).toEqual([]);
    });

    it.each([
        [0.75, MIN_LAYERS],
        [1, MIN_LAYERS],
        [3, MIN_LAYERS],
        [4, 4],
        [8, 5],
        [RADIUS, MAX_LAYERS],
        [100, MAX_LAYERS],
    ])('uses a clamped layer cascade for radius %s', (radius, count) => {
        expect.hasAssertions();

        expect(getWebEdgeFadeBlurLayers('top', radius, BAND_HEIGHT, PLATEAU)).toHaveLength(count);
    });

    it('compounds the layer variances back to the full radius', () => {
        expect.hasAssertions();

        const layers = getWebEdgeFadeBlurLayers('top', RADIUS, BAND_HEIGHT, PLATEAU);
        const variance = layers.reduce((sum, { backdropFilter }) => sum + parseBlur(backdropFilter) ** 2, 0);

        expect(Math.sqrt(variance)).toBeCloseTo(RADIUS, 2);
    });

    it('adds saturation to the first layer only and mirrors the vendor-prefixed filter', () => {
        expect.hasAssertions();

        const layers = getWebEdgeFadeBlurLayers('top', RADIUS, BAND_HEIGHT, PLATEAU);

        expect(layers[0].backdropFilter).toMatch(/^blur\([\d.]+px\) saturate\(1\.08\)$/u);
        layers.slice(1).forEach(({ backdropFilter }) => {
            expect(backdropFilter).toMatch(/^blur\([\d.]+px\)$/u);
        });
        layers.forEach(({ backdropFilter, WebkitBackdropFilter }) => {
            expect(WebkitBackdropFilter).toBe(backdropFilter);
        });
    });

    it('anchors every layer to the top edge with its own height and a mirrored mask', () => {
        expect.hasAssertions();

        getWebEdgeFadeBlurLayers('top', RADIUS, BAND_HEIGHT, PLATEAU).forEach(layer => {
            expect(layer.top).toBe(0);
            expect(layer).not.toHaveProperty('bottom');
            expect(layer.height).toBeGreaterThan(0);
            expect(layer.maskImage).toMatch(/^linear-gradient\(to bottom, /u);
            expect(layer.WebkitMaskImage).toBe(layer.maskImage);
        });
    });

    it('mirrors the anchor and mask direction at the bottom edge', () => {
        expect.hasAssertions();

        getWebEdgeFadeBlurLayers('bottom', RADIUS, BAND_HEIGHT, PLATEAU).forEach(layer => {
            expect(layer.bottom).toBe(0);
            expect(layer).not.toHaveProperty('top');
            expect(layer.maskImage).toMatch(/^linear-gradient\(to top, /u);
        });
    });

    it('opens every layer with a solid mask while the plateau is held', () => {
        expect.hasAssertions();

        getWebEdgeFadeBlurLayers('top', RADIUS, BAND_HEIGHT, PLATEAU).forEach(({ maskImage }) => {
            expect(maskImage).toMatch(/^linear-gradient\(to bottom, #000000 0%, /u);
        });
    });

    it('starts the outermost layer straight at full weight without a plateau', () => {
        expect.hasAssertions();

        const layers = getWebEdgeFadeBlurLayers('top', RADIUS, BAND_HEIGHT, 0);
        const outermost = layers[layers.length - 1];

        expect(outermost.maskImage).toMatch(/^linear-gradient\(to bottom, rgba\(0,0,0,1\) 0%, /u);
        expect(layers[0].maskImage).toMatch(/^linear-gradient\(to bottom, #000000 0%, /u);
    });

    it('fades each layer mask monotonically to transparent', () => {
        expect.hasAssertions();

        getWebEdgeFadeBlurLayers('top', RADIUS, BAND_HEIGHT, PLATEAU).forEach(({ maskImage }) => {
            const opacities = parseOpacities(maskImage);

            expect(maskImage).toMatch(/rgba\(0,0,0,0\) 100%\)$/u);
            expect(opacities.every((opacity, index) => index === 0 || opacity <= opacities[index - 1])).toBe(true);
            expect(opacities.every(opacity => opacity >= 0 && opacity <= 1)).toBe(true);
        });
    });

    it('keeps the cascade defined when the plateau fills the band', () => {
        expect.hasAssertions();

        const layers = getWebEdgeFadeBlurLayers('top', RADIUS, BAND_HEIGHT, 1);

        expect(layers).toHaveLength(MAX_LAYERS);
        layers.forEach(({ maskImage }) => {
            expect(maskImage).toMatch(/^linear-gradient\(to bottom, #000000 0%, /u);
        });
    });
});
