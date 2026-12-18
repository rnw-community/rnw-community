import { describe, expect, it } from '@jest/globals';

import { SCREEN_CHROME_DEFAULT_CONFIG } from '../../../constant/screen-chrome-default-config.constant';

import { getEdgeFadeVisualConfig } from './get-edge-fade-visual-config.util';

describe('getEdgeFadeVisualConfig', () => {
    it('keeps the config untouched when transparency is not reduced', () => {
        expect.hasAssertions();

        expect(getEdgeFadeVisualConfig(SCREEN_CHROME_DEFAULT_CONFIG, false)).toBe(SCREEN_CHROME_DEFAULT_CONFIG);
    });

    it('swaps the colors for the fallback colors when transparency is reduced', () => {
        expect.hasAssertions();

        const config = getEdgeFadeVisualConfig(SCREEN_CHROME_DEFAULT_CONFIG, true);

        expect(config.colors).toBe(SCREEN_CHROME_DEFAULT_CONFIG.fallbackColors);
        expect(config.maskStops).toBe(SCREEN_CHROME_DEFAULT_CONFIG.maskStops);
        expect(config.topFadeHeight).toBe(SCREEN_CHROME_DEFAULT_CONFIG.topFadeHeight);
    });

    it('keeps the regular colors when transparency is reduced but no fallback colors are configured', () => {
        expect.hasAssertions();

        const config = { ...SCREEN_CHROME_DEFAULT_CONFIG, fallbackColors: void 0 };

        expect(getEdgeFadeVisualConfig(config, true)).toBe(config);
    });
});
