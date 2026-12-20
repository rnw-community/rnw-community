import { describe, expect, it } from 'vitest';

import * as screenChrome from './index';

const anyFunction: unknown = expect.any(Function);

describe('public API', () => {
    it('exports the documented generic screen chrome surface', () => {
        expect.hasAssertions();

        expect(screenChrome).toEqual(
            expect.objectContaining({
                BottomChromeInsetProvider: anyFunction,
                CollapsibleHeader: anyFunction,
                CollapsibleHeaderBackdrop: anyFunction,
                CollapsibleHeaderSlot: anyFunction,
                CollapsibleHeaderTitleSlot: anyFunction,
                EdgeFade: anyFunction,
                getEdgeFadeBandMetrics: anyFunction,
                ScreenChromeFooter: anyFunction,
                ScreenChromeFrame: anyFunction,
                ScreenChromeProvider: anyFunction,
                ScreenChromeScrollView: anyFunction,
                SCREEN_CHROME_HEADER_LAYOUT_METRICS: { rowPadding: 16, slotSize: 44, titleInset: 72 },
                useBottomChromeHeightPublisher: anyFunction,
                useBottomChromeInset: anyFunction,
                useScreenChrome: anyFunction,
                useScreenChromeScrollProps: anyFunction,
                useScreenChromeScrollY: anyFunction,
                useScrollFadeStyle: anyFunction,
                useScrollInterpolation: anyFunction,
            })
        );
        expect(screenChrome).not.toHaveProperty('CollapsibleHeaderLargeTitle');
        expect(screenChrome).not.toHaveProperty('CollapsibleHeaderLeading');
        expect(screenChrome).not.toHaveProperty('CollapsibleHeaderSmallTitle');
        expect(screenChrome).not.toHaveProperty('CollapsibleHeaderTrailing');
        expect(screenChrome).not.toHaveProperty('useScreenChromeScrollHandler');
    });
});
