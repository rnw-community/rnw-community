import { describe, expect, it } from 'vitest';

import { evaluateEdgeFadeBlurWeight } from './evaluate-edge-fade-blur-weight.util';

const DERIVATIVE_STEP = 0.0001;
const FLAT_TOLERANCE = 5e-3;
const WEIGHT_SAMPLE_COUNT = 101;
const SIGMA_FLOOR = 0.25;
const HEAD_SPAN = 0.875;
const RADIUS = 18;
const SMALL_RADIUS = 0.1;
const GEOMETRIC_RATIO = Math.exp((Math.log(RADIUS / SIGMA_FLOOR) * 0.1) / HEAD_SPAN);
const GEOMETRIC_PAIRS: readonly { readonly from: number; readonly to: number }[] = [
    { from: 0.4, to: 0.5 },
    { from: 0.8, to: 0.9 },
];
const REFERENCE_VECTOR: readonly { readonly progress: number; readonly weight: number }[] = [
    { progress: 0, weight: 1 },
    { progress: 0.125, weight: 0.8583545162942708 },
    { progress: 0.25, weight: 0.5428336808647787 },
    { progress: 0.5, weight: 0.15995593496478377 },
    { progress: 0.75, weight: 0.04713396023934567 },
    { progress: 1, weight: SIGMA_FLOOR / RADIUS },
];

describe('evaluateEdgeFadeBlurWeight', () => {
    it('returns full weight at the edge and the sigma floor over the radius at the inner end', () => {
        expect.hasAssertions();

        expect(evaluateEdgeFadeBlurWeight(0, RADIUS)).toBe(1);
        expect(evaluateEdgeFadeBlurWeight(1, RADIUS) * RADIUS).toBeCloseTo(SIGMA_FLOOR, 9);
    });

    it('clamps progress outside the unit interval', () => {
        expect.hasAssertions();

        expect(evaluateEdgeFadeBlurWeight(-3, RADIUS)).toBe(1);
        expect(evaluateEdgeFadeBlurWeight(4, RADIUS)).toBeCloseTo(SIGMA_FLOOR / RADIUS, 9);
    });

    it.each([
        { progress: 0.625, weight: 1 - 0.5 / HEAD_SPAN },
        { progress: 1, weight: 0 },
    ])('falls to zero when the radius does not exceed the sigma floor at progress $progress', ({ progress, weight }) => {
        expect.hasAssertions();

        expect(evaluateEdgeFadeBlurWeight(progress, SMALL_RADIUS)).toBeCloseTo(weight, 9);
        expect(evaluateEdgeFadeBlurWeight(progress, SIGMA_FLOOR)).toBeCloseTo(weight, 9);
    });

    it('has a zero first derivative where the ramp joins the plateau', () => {
        expect.hasAssertions();

        const slope =
            (evaluateEdgeFadeBlurWeight(DERIVATIVE_STEP, RADIUS) - evaluateEdgeFadeBlurWeight(0, RADIUS)) / DERIVATIVE_STEP;

        expect(Math.abs(slope)).toBeLessThan(FLAT_TOLERANCE);
    });

    it.each([RADIUS, 9, SMALL_RADIUS])('never increases along the ramp for radius %s', radius => {
        expect.hasAssertions();

        const samples = Array.from({ length: WEIGHT_SAMPLE_COUNT }, (_, index) =>
            evaluateEdgeFadeBlurWeight(index / (WEIGHT_SAMPLE_COUNT - 1), radius)
        );

        expect(samples.every((value, index) => index === 0 || value <= samples[index - 1])).toBe(true);
    });

    it.each(GEOMETRIC_PAIRS)('keeps a constant log-slope after the head between $from and $to', ({ from, to }) => {
        expect.hasAssertions();

        const ratio = evaluateEdgeFadeBlurWeight(from, RADIUS) / evaluateEdgeFadeBlurWeight(to, RADIUS);

        expect(ratio).toBeCloseTo(GEOMETRIC_RATIO, 9);
    });

    it.each(REFERENCE_VECTOR)('matches the cross-platform reference vector at $progress', ({ progress, weight }) => {
        expect.hasAssertions();

        expect(evaluateEdgeFadeBlurWeight(progress, RADIUS)).toBeCloseTo(weight, 9);
    });
});
