import { describe, expect, it } from 'vitest';

import { evaluateEdgeFadeBlurWeight } from '../evaluate-edge-fade-blur-weight/evaluate-edge-fade-blur-weight.util';

import { getEdgeFadeSigmaAtDistance } from './get-edge-fade-sigma-at-distance.util';

const PRECISION = 6;
const RADIUS = 22.5;
const BAND_HEIGHT = 128;
const PLATEAU = 0.25;
const NEGATIVE_RADIUS = -4;
const SAMPLE_COUNT = 64;
const SIGMA_FLOOR = 0.25;
const REFERENCE_VECTOR: readonly { readonly progress: number; readonly weight: number }[] = [
    { progress: 0, weight: 1 },
    { progress: 0.25, weight: 0.5428336808647787 },
];
const MIDPOINT_PROGRESS = 0.5;
const LOOKAHEAD = 20;
const MIN_VISIBLE_SIGMA = 0.3;
const STEP = 0.1;
const WORST_RATIO_CASES: readonly { readonly radius: number; readonly ramp: number; readonly maxRatio: number }[] = [
    { radius: 18, ramp: 84, maxRatio: 3.3 },
    { radius: 9, ramp: 60, maxRatio: 4 },
];

describe('getEdgeFadeSigmaAtDistance', () => {
    it('holds the full radius over the plateau', () => {
        expect.hasAssertions();

        expect(getEdgeFadeSigmaAtDistance(0, BAND_HEIGHT, PLATEAU, RADIUS)).toBe(RADIUS);
        expect(getEdgeFadeSigmaAtDistance(BAND_HEIGHT * PLATEAU, BAND_HEIGHT, PLATEAU, RADIUS)).toBe(RADIUS);
    });

    it('drops to zero at and beyond the inner edge of the band', () => {
        expect.hasAssertions();

        expect(getEdgeFadeSigmaAtDistance(BAND_HEIGHT, BAND_HEIGHT, PLATEAU, RADIUS)).toBe(0);
        expect(getEdgeFadeSigmaAtDistance(BAND_HEIGHT * 2, BAND_HEIGHT, PLATEAU, RADIUS)).toBe(0);
        expect(getEdgeFadeSigmaAtDistance(BAND_HEIGHT - STEP, BAND_HEIGHT, PLATEAU, RADIUS)).toBeGreaterThanOrEqual(
            SIGMA_FLOOR
        );
    });

    it('decays geometrically to the radius-dependent weight at the middle of the ramp', () => {
        expect.hasAssertions();

        const midpoint = BAND_HEIGHT * PLATEAU + (BAND_HEIGHT * (1 - PLATEAU)) / 2;

        expect(getEdgeFadeSigmaAtDistance(midpoint, BAND_HEIGHT, PLATEAU, RADIUS)).toBeCloseTo(
            RADIUS * evaluateEdgeFadeBlurWeight(MIDPOINT_PROGRESS, RADIUS),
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

            expect(getEdgeFadeSigmaAtDistance(distance, BAND_HEIGHT, PLATEAU, 18)).toBeCloseTo(18 * weight, PRECISION);
        }
    );

    it.each(WORST_RATIO_CASES)(
        'keeps sigma within a perceptually even ratio over 20 pt for radius $radius and ramp $ramp',
        ({ radius, ramp, maxRatio }) => {
            expect.hasAssertions();

            const ratios = Array.from({ length: Math.round(ramp / STEP) + 1 }, (_, index) => index * STEP)
                .map(distance => ({
                    near: getEdgeFadeSigmaAtDistance(distance, ramp, 0, radius),
                    far: getEdgeFadeSigmaAtDistance(distance + LOOKAHEAD, ramp, 0, radius),
                }))
                .filter(({ far }) => far >= MIN_VISIBLE_SIGMA)
                .map(({ near, far }) => near / far);

            expect(Math.max(...ratios)).toBeLessThanOrEqual(maxRatio);
        }
    );
});
