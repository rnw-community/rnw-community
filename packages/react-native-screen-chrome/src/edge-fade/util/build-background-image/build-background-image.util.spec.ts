import { describe, expect, it } from '@jest/globals';

import { buildBackgroundImage } from './build-background-image.util';

const PLATEAU = 0.25;
const COLOR_SET = { solid: 'rgba(255,0,0,0.4)', wash: 'rgba(0,0,255,0.1)' };

describe('buildBackgroundImage', () => {
    it('fades the translucent solid color into the translucent wash color from the top edge', () => {
        expect.hasAssertions();

        expect(buildBackgroundImage(COLOR_SET, 'top')).toBe(
            'linear-gradient(to bottom, rgba(255,0,0,0.4) 0%, rgba(0,0,255,0.1) 100%)'
        );
    });

    it('fades the translucent wash color into the translucent solid color at the bottom edge', () => {
        expect.hasAssertions();

        expect(buildBackgroundImage(COLOR_SET, 'bottom')).toBe(
            'linear-gradient(to bottom, rgba(0,0,255,0.1) 0%, rgba(255,0,0,0.4) 100%)'
        );
    });

    it.each(['var(--screen-background)', 'currentColor', 'color(display-p3 1 0 0 / 0.35)', 'oklch(60% 0.1 30 / 0)'])(
        'passes browser color syntax %s through with its own alpha',
        color => {
            expect.hasAssertions();

            expect(buildBackgroundImage({ solid: color, wash: color }, 'top')).toBe(
                `linear-gradient(to bottom, ${color} 0%, ${color} 100%)`
            );
        }
    );
});

describe('buildBackgroundImage plateau', () => {
    it('holds the solid color over a top plateau before easing into the wash', () => {
        expect.hasAssertions();

        expect(buildBackgroundImage(COLOR_SET, 'top', PLATEAU)).toBe(
            'linear-gradient(to bottom, rgba(255,0,0,0.4) 0%, rgba(255,0,0,0.4) 25%, rgba(0,0,255,0.1) 100%)'
        );
    });

    it('holds the solid color over a bottom plateau after easing out of the wash', () => {
        expect.hasAssertions();

        expect(buildBackgroundImage(COLOR_SET, 'bottom', PLATEAU)).toBe(
            'linear-gradient(to bottom, rgba(0,0,255,0.1) 0%, rgba(255,0,0,0.4) 75%, rgba(255,0,0,0.4) 100%)'
        );
    });

    it('trims long fractional plateau percentages', () => {
        expect.hasAssertions();

        expect(buildBackgroundImage(COLOR_SET, 'top', 1 / 3)).toContain('rgba(255,0,0,0.4) 33.3333%');
    });

    it.each([0, -0.5])('ignores a non-positive plateau %s', plateau => {
        expect.hasAssertions();

        expect(buildBackgroundImage(COLOR_SET, 'top', plateau)).toBe(buildBackgroundImage(COLOR_SET, 'top'));
    });
});
