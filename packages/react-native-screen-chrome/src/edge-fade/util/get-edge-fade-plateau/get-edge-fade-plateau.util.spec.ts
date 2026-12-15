import { describe, expect, it } from '@jest/globals';

import { getEdgeFadePlateau } from './get-edge-fade-plateau.util';

const PRECISION = 6;
const RADIUS = 22.5;
const BAND_HEIGHT = 128;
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
const SHORT_BAND_HEIGHT = 20;
const HUGE_INSET = 200;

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
