import { render } from '@testing-library/react-native';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SCREEN_CHROME_DEFAULT_CONFIG } from '../constant/screen-chrome-default-config.constant';
import { EdgeFade } from '../edge-fade/edge-fade';

import { CollapsibleHeaderBackdrop } from './collapsible-header-backdrop';

let mockConfig = SCREEN_CHROME_DEFAULT_CONFIG;

vi.mock('../edge-fade/edge-fade', () => ({ EdgeFade: vi.fn(() => null) }));
vi.mock('../hooks/use-screen-chrome/use-screen-chrome.hook', () => ({
    useScreenChrome: () => ({ config: mockConfig }),
}));

beforeEach(() => {
    mockConfig = SCREEN_CHROME_DEFAULT_CONFIG;
    vi.mocked(EdgeFade).mockClear();
});

const BACKDROP_STYLE = { zIndex: 5 };

describe('CollapsibleHeaderBackdrop', () => {
    it('maps header collapse thresholds to a top edge fade', () => {
        expect.hasAssertions();

        render(<CollapsibleHeaderBackdrop />);

        expect(vi.mocked(EdgeFade).mock.calls[0][0]).toEqual({
            position: 'top',
            height: mockConfig.headerBackdropHeight,
            intensity: mockConfig.maxBlurIntensity,
            scrollAnimation: void 0,
        });
    });

    it('uses maximum blur intensity by default when the band stays persistent', () => {
        expect.hasAssertions();

        mockConfig = { ...SCREEN_CHROME_DEFAULT_CONFIG, intensity: 30, maxBlurIntensity: 45 };

        render(<CollapsibleHeaderBackdrop />);

        expect(vi.mocked(EdgeFade).mock.calls[0][0]).toEqual({
            position: 'top',
            height: mockConfig.headerBackdropHeight,
            intensity: 45,
            scrollAnimation: void 0,
        });
    });

    it('forwards edge-fade props and lets explicit geometry and animation override the header defaults', () => {
        expect.hasAssertions();

        const renderBand = vi.fn(() => null);
        const scrollAnimation = { opacityInputRange: [0, 10] as const };
        const unsafeProps = { position: 'bottom' } as object;

        render(
            <CollapsibleHeaderBackdrop
                {...unsafeProps}
                testID="backdrop"
                style={BACKDROP_STYLE}
                height={64}
                chromeHeight={40}
                intensity={12}
                scrollAnimation={scrollAnimation}
                renderBand={renderBand}
            />
        );

        expect(vi.mocked(EdgeFade).mock.calls[0][0]).toEqual({
            testID: 'backdrop',
            style: { zIndex: 5 },
            position: 'top',
            height: 64,
            chromeHeight: 40,
            intensity: 12,
            scrollAnimation,
            renderBand,
        });
    });
});
