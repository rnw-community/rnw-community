import { describe, expect, it } from '@jest/globals';

import { SCREEN_CHROME_DEFAULT_CONFIG } from '../../../constant/screen-chrome-default-config.constant.web';

import { getWebEdgeFadeVisualStyle } from './get-web-edge-fade-visual-style.util';

const PLATEAU = 0.25;
const TWO_STOP_CONFIG = {
    ...SCREEN_CHROME_DEFAULT_CONFIG,
    maskStops: { ...SCREEN_CHROME_DEFAULT_CONFIG.maskStops, bottom: { 1: { color: '#000' }, 0: { color: 'red' } } },
};

describe('getWebEdgeFadeVisualStyle', () => {
    it('masks the wash with the ordered edge mask mirrored for WebKit and carries no backdrop filter', () => {
        expect.hasAssertions();

        const style = getWebEdgeFadeVisualStyle('bottom', 'dark', TWO_STOP_CONFIG);

        expect(style).toEqual({
            maskImage: 'linear-gradient(to bottom, red 0%, #000 100%)',
            WebkitMaskImage: 'linear-gradient(to bottom, red 0%, #000 100%)',
            backgroundImage: 'linear-gradient(to bottom, rgba(0,0,0,0.1) 0%, rgba(0,0,0,0.56) 100%)',
        });
        expect(style).not.toHaveProperty('backdropFilter');
    });

    it('holds the solid color over the plateau at the top edge', () => {
        expect.hasAssertions();

        const style = getWebEdgeFadeVisualStyle('top', 'light', SCREEN_CHROME_DEFAULT_CONFIG, PLATEAU);

        expect(style.backgroundImage).toBe(
            'linear-gradient(to bottom, rgba(255,255,255,0.52) 0%, rgba(255,255,255,0.52) 25%, rgba(255,255,255,0.08) 100%)'
        );
        expect(style.maskImage).toMatch(/^linear-gradient\(to bottom, #000000 25%, rgba\(0,0,0,0\.984\) 34\.375%, /u);
        expect(style.maskImage).toMatch(/transparent 100%\)$/u);
    });

    it('holds the solid color over the plateau at the bottom edge', () => {
        expect.hasAssertions();

        const style = getWebEdgeFadeVisualStyle('bottom', 'light', SCREEN_CHROME_DEFAULT_CONFIG, PLATEAU);

        expect(style.backgroundImage).toBe(
            'linear-gradient(to bottom, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0.52) 75%, rgba(255,255,255,0.52) 100%)'
        );
        expect(style.maskImage).toMatch(/^linear-gradient\(to bottom, transparent 0%, rgba\(0,0,0,0\.016\) 9\.375%, /u);
        expect(style.maskImage).toMatch(/#000000 75%\)$/u);
    });
});
