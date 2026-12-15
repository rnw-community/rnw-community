import { describe, expect, it } from '@jest/globals';

import { getEdgeFadeSigmaAtDistance } from './get-edge-fade-sigma-at-distance.util';

const PRECISION = 6;
const RADIUS = 22.5;
const BAND_HEIGHT = 128;
const PLATEAU = 0.25;
const NEGATIVE_RADIUS = -4;
const SAMPLE_COUNT = 64;
const REFERENCE_VECTOR: readonly { readonly progress: number; readonly weight: number }[] = [
    { progress: 0, weight: 1 },
    { progress: 0.125, weight: 0.8660752833805718 },
    { progress: 0.25, weight: 0.589810428739098 },
    { progress: 0.375, weight: 0.3362538118476835 },
    { progress: 0.5, weight: 0.16798161486607552 },
    { progress: 0.625, weight: 0.07447025840542093 },
    { progress: 0.75, weight: 0.027567000457087047 },
    { progress: 0.875, weight: 0.006263742348886004 },
    { progress: 1, weight: 0 },
];
const MIDPOINT_WEIGHT = 0.16798161486607552;

describe('getEdgeFadeSigmaAtDistance', () => {
    it('holds the full radius over the plateau', () => {
        expect.hasAssertions();

        expect(getEdgeFadeSigmaAtDistance(0, BAND_HEIGHT, PLATEAU, RADIUS)).toBe(RADIUS);
        expect(getEdgeFadeSigmaAtDistance(BAND_HEIGHT * PLATEAU, BAND_HEIGHT, PLATEAU, RADIUS)).toBe(RADIUS);
    });

    it('reaches zero at the inner edge of the band', () => {
        expect.hasAssertions();

        expect(getEdgeFadeSigmaAtDistance(BAND_HEIGHT, BAND_HEIGHT, PLATEAU, RADIUS)).toBeCloseTo(0, PRECISION);
        expect(getEdgeFadeSigmaAtDistance(BAND_HEIGHT * 2, BAND_HEIGHT, PLATEAU, RADIUS)).toBeCloseTo(0, PRECISION);
    });

    it('decays to the perceptual midpoint weight at the middle of the ramp', () => {
        expect.hasAssertions();

        const midpoint = BAND_HEIGHT * PLATEAU + (BAND_HEIGHT * (1 - PLATEAU)) / 2;

        expect(getEdgeFadeSigmaAtDistance(midpoint, BAND_HEIGHT, PLATEAU, RADIUS)).toBeCloseTo(
            RADIUS * MIDPOINT_WEIGHT,
            PRECISION
        );
    });

    it('never increases with distance', () => {
        expect.hasAssertions();

        const samples = Array.from({ length: SAMPLE_COUNT + 1 }, (_, index) =>
            getEdgeFadeSigmaAtDistance((index / SAMPLE_COUNT) * BAND_HEIGHT, BAND_HEIGHT, PLATEAU, RADIUS)
        );

        expect(samples.every((value, index) => index === 0 || value <= samples[index - 1])).toBe(true);
    });

    it('clamps a plateau outside the unit interval', () => {
        expect.hasAssertions();

        expect(getEdgeFadeSigmaAtDistance(10, BAND_HEIGHT, -1, RADIUS)).toBeCloseTo(
            getEdgeFadeSigmaAtDistance(10, BAND_HEIGHT, 0, RADIUS),
            PRECISION
        );
        expect(getEdgeFadeSigmaAtDistance(10, BAND_HEIGHT, 2, RADIUS)).toBe(RADIUS);
    });

    it('holds the full radius across a full plateau and nothing beyond the band', () => {
        expect.hasAssertions();

        expect(getEdgeFadeSigmaAtDistance(BAND_HEIGHT - 1, BAND_HEIGHT, 1, RADIUS)).toBe(RADIUS);
        expect(getEdgeFadeSigmaAtDistance(BAND_HEIGHT, BAND_HEIGHT, 1, RADIUS)).toBe(0);
    });

    it('returns zero for a zero or negative band height', () => {
        expect.hasAssertions();

        expect(getEdgeFadeSigmaAtDistance(0, 0, PLATEAU, RADIUS)).toBe(0);
        expect(getEdgeFadeSigmaAtDistance(0, -10, PLATEAU, RADIUS)).toBe(0);
    });

    it('returns zero for a zero or negative radius', () => {
        expect.hasAssertions();

        expect(getEdgeFadeSigmaAtDistance(0, BAND_HEIGHT, PLATEAU, 0)).toBe(0);
        expect(getEdgeFadeSigmaAtDistance(0, BAND_HEIGHT, PLATEAU, NEGATIVE_RADIUS)).toBe(0);
    });

    it.each(REFERENCE_VECTOR)(
        'matches the cross-platform reference sigma along the ramp at progress $progress',
        ({ progress, weight }) => {
            expect.hasAssertions();

            const distance = BAND_HEIGHT * PLATEAU + progress * BAND_HEIGHT * (1 - PLATEAU);

            expect(getEdgeFadeSigmaAtDistance(distance, BAND_HEIGHT, PLATEAU, RADIUS)).toBeCloseTo(
                RADIUS * weight,
                PRECISION
            );
        }
    );
});
