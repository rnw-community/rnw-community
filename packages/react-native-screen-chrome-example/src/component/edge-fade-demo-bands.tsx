import React from 'react';

import { CollapsibleHeaderBackdrop, EdgeFade } from '@rnw-community/react-native-screen-chrome';

import type {
    EdgeFadeBandRenderPropsInterface,
    EdgeFadeScrollAnimationInterface,
} from '@rnw-community/react-native-screen-chrome';

interface Props {
    readonly bandHeight: number;
    readonly isBlurOnly: boolean;
    readonly isTemporal: boolean;
    readonly intensity?: number;
}

const CHROME_HEIGHT = 32;
const OPACITY_SCROLL_ANIMATION: EdgeFadeScrollAnimationInterface = { opacityInputRange: [0, 40] };
const renderBlurOnlyBand = ({ blur }: EdgeFadeBandRenderPropsInterface) => blur;

export const EdgeFadeDemoBands = ({ bandHeight, isBlurOnly, isTemporal, intensity }: Props) => {
    const blurOnlyRenderBand = isBlurOnly ? { renderBand: renderBlurOnlyBand } : {};
    const fadeAnimation = isTemporal ? {} : { scrollAnimation: OPACITY_SCROLL_ANIMATION };
    const topBand = isTemporal ? (
        <CollapsibleHeaderBackdrop
            height={bandHeight}
            chromeHeight={CHROME_HEIGHT}
            intensity={intensity}
            testID="edge-fade-harness-temporal-backdrop"
            {...blurOnlyRenderBand}
        />
    ) : (
        <EdgeFade
            position="top"
            height={bandHeight}
            chromeHeight={CHROME_HEIGHT}
            intensity={intensity}
            scrollAnimation={OPACITY_SCROLL_ANIMATION}
            {...blurOnlyRenderBand}
        />
    );

    return (
        <>
            {topBand}
            <EdgeFade
                position="bottom"
                height={bandHeight}
                chromeHeight={CHROME_HEIGHT}
                intensity={intensity}
                {...fadeAnimation}
                {...blurOnlyRenderBand}
            />
        </>
    );
};
