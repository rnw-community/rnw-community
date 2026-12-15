import { describe, expect, it } from '@jest/globals';

import { evaluateEdgeFadeBlurWeight } from './evaluate-edge-fade-blur-weight.util';

const DERIVATIVE_STEP = 0.0001;
const FLAT_TOLERANCE = 5e-3;
const WEIGHT_SAMPLE_COUNT = 101;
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
