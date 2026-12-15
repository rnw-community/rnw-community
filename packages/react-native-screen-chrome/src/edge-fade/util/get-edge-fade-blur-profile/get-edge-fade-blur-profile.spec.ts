import { describe, expect, it } from '@jest/globals';

import {
    evaluateEdgeFadeBlurWeight,
    getEdgeFadePlateau,
    getEdgeFadeSigmaAtDistance,
} from './get-edge-fade-blur-profile.util';

const PRECISION = 6;
const DERIVATIVE_STEP = 0.0001;
const FLAT_TOLERANCE = 5e-3;
const RADIUS = 22.5;
const BAND_HEIGHT = 128;
const PLATEAU = 0.25;
const BUDGIE_BAND_HEIGHT = 128;
const BUDGIE_INSET = 59;
const WEB_BAND_HEIGHT = 86;
const WEB_INSET = 10;
const COMPACT_BAND_HEIGHT = 56;
const COMPACT_INSET = 62;
const COMPACT_RADIUS = 4;
const COMPACT_MINIMUM_RAMP = 24;
const LARGE_RADIUS = 30;
const LARGE_BAND_HEIGHT = 100;
const LARGE_INSET = 90;
const NEGATIVE_RADIUS = -4;
const SHORT_BAND_HEIGHT = 20;
const HUGE_INSET = 200;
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
const WEIGHT_SAMPLE_COUNT = 101;

describe('evaluateEdgeFadeBlurWeight', () => {
    it('returns full weight at the edge and zero at the inner end', () => {
        expect.hasAssertions();

        expect(evaluateEdgeFadeBlurWeight(0)).toBe(1);
        expect(evaluateEdgeFadeBlurWeight(1)).toBe(0);
    });

    it('clamps progress outside the unit interval', () => {
        expect.hasAssertions();

        expect(evaluateEdgeFadeBlurWeight(-3)).toBe(1);
        expect(evaluateEdgeFadeBlurWeight(4)).toBe(0);
    });

    it.each([0, 1])('has a zero first derivative at %s', edge => {
        expect.hasAssertions();

        const inward = edge === 0 ? 1 : -1;
        const slope =
            (evaluateEdgeFadeBlurWeight(edge + inward * DERIVATIVE_STEP) - evaluateEdgeFadeBlurWeight(edge)) /
            DERIVATIVE_STEP;

        expect(Math.abs(slope)).toBeLessThan(FLAT_TOLERANCE);
    });

    it('falls strictly monotonically', () => {
        expect.hasAssertions();

        const samples = Array.from({ length: WEIGHT_SAMPLE_COUNT }, (_, index) =>
            evaluateEdgeFadeBlurWeight(index / (WEIGHT_SAMPLE_COUNT - 1))
        );

        expect(samples.every((value, index) => index === 0 || value < samples[index - 1])).toBe(true);
    });

    it.each(REFERENCE_VECTOR)('matches the cross-platform reference vector at $progress', ({ progress, weight }) => {
        expect.hasAssertions();

        expect(evaluateEdgeFadeBlurWeight(progress)).toBeCloseTo(weight, 9);
    });
});

describe('getEdgeFadePlateau', () => {
    it('reserves the safe area inset as the Budgie plateau', () => {
        expect.hasAssertions();

        expect(getEdgeFadePlateau(BUDGIE_BAND_HEIGHT, BUDGIE_INSET, RADIUS)).toBeCloseTo(
            BUDGIE_INSET / BUDGIE_BAND_HEIGHT,
            PRECISION
        );
    });

    it('reserves the safe area inset as the web plateau', () => {
        expect.hasAssertions();

        expect(getEdgeFadePlateau(WEB_BAND_HEIGHT, WEB_INSET, RADIUS)).toBeCloseTo(WEB_INSET / WEB_BAND_HEIGHT, PRECISION);
    });

    it('keeps a compact band ramp of at least the minimum ramp height', () => {
        expect.hasAssertions();

        expect(getEdgeFadePlateau(COMPACT_BAND_HEIGHT, COMPACT_INSET, COMPACT_RADIUS)).toBeCloseTo(
            (COMPACT_BAND_HEIGHT - COMPACT_MINIMUM_RAMP) / COMPACT_BAND_HEIGHT,
            PRECISION
        );
    });

    it('keeps a ramp of two radii when the radius exceeds the minimum ramp', () => {
        expect.hasAssertions();

        expect(getEdgeFadePlateau(LARGE_BAND_HEIGHT, LARGE_INSET, LARGE_RADIUS)).toBeCloseTo(
            (LARGE_BAND_HEIGHT - 2 * LARGE_RADIUS) / LARGE_BAND_HEIGHT,
            PRECISION
        );
    });

    it('has no plateau without an inset', () => {
        expect.hasAssertions();

        expect(getEdgeFadePlateau(BAND_HEIGHT, 0, RADIUS)).toBe(0);
    });

    it('clamps a negative inset to no plateau', () => {
        expect.hasAssertions();

        expect(getEdgeFadePlateau(BAND_HEIGHT, -10, RADIUS)).toBe(0);
    });

    it('has no plateau for a zero or negative band height', () => {
        expect.hasAssertions();

        expect(getEdgeFadePlateau(0, 20, RADIUS)).toBe(0);
        expect(getEdgeFadePlateau(-5, 20, RADIUS)).toBe(0);
    });

    it('has no plateau when the band is shorter than the minimum ramp', () => {
        expect.hasAssertions();

        expect(getEdgeFadePlateau(SHORT_BAND_HEIGHT, SHORT_BAND_HEIGHT, 0)).toBe(0);
    });

    it('treats a zero radius as the minimum ramp height only', () => {
        expect.hasAssertions();

        expect(getEdgeFadePlateau(LARGE_BAND_HEIGHT, HUGE_INSET, 0)).toBeCloseTo(
            (LARGE_BAND_HEIGHT - COMPACT_MINIMUM_RAMP) / LARGE_BAND_HEIGHT,
            PRECISION
        );
    });
});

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
