import React from 'react';
import { StatusBar, useWindowDimensions } from 'react-native';

import { ScreenChromeProvider } from '@rnw-community/react-native-screen-chrome';

import { useEdgeFadeDemoState } from '../hooks/use-edge-fade-demo-state.hook';

import { EdgeFadeDemoBands } from './edge-fade-demo-bands';
import { EdgeFadeDemoContent } from './edge-fade-demo-content';
import { EdgeFadeDemoControls } from './edge-fade-demo-controls';
import { EdgeFadeDemoRuler } from './edge-fade-demo-ruler';

const COMPACT_INTENSITY = 17;
const SCROLL_CONTENT_VIEWPORTS = 3;

export const EdgeFadeDemoScreen = () => {
    const { height: viewportHeight } = useWindowDimensions();
    const demo = useEdgeFadeDemoState();
    const { scheme, background, state, isCompact, bandHeight, temporalPrepared } = demo;
    const screenChromeConfig = { colors: { [scheme]: { solid: background.solid, wash: background.wash } } };
    const contentHeight = viewportHeight * SCROLL_CONTENT_VIEWPORTS;
    const backgroundLabel = `${background.name}:${background.rgb.join(',')}`;

    return (
        <ScreenChromeProvider colorScheme={scheme} config={screenChromeConfig} scrollY={demo.scrollY}>
            <StatusBar hidden />
            <EdgeFadeDemoContent
                base={background.base}
                stripeColor={background.stripe}
                height={contentHeight}
                scrollRef={demo.scrollRef}
                onScroll={demo.onScroll}
                temporalPrepared={temporalPrepared}
                temporalDone={demo.temporalDone}
            />
            {state === 'reference' ? null : (
                <EdgeFadeDemoBands
                    bandHeight={bandHeight}
                    isBlurOnly={state === 'blur-only'}
                    isTemporal={temporalPrepared}
                    {...(isCompact && { intensity: COMPACT_INTENSITY })}
                />
            )}
            <EdgeFadeDemoRuler bandHeight={bandHeight} />
            <EdgeFadeDemoControls
                backgroundLabel={backgroundLabel}
                onScheme={demo.toggleScheme}
                onBackground={demo.cycleBackground}
                onState={demo.advanceState}
                onCompact={demo.toggleCompact}
                onPrepare={demo.prepareTemporal}
                onStart={demo.startTemporalScroll}
            />
        </ScreenChromeProvider>
    );
};
