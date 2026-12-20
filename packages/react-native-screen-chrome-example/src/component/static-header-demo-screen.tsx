import React from 'react';

import { ScreenChromeFrame, ScreenChromeProvider } from '@rnw-community/react-native-screen-chrome';

import { TOP_FADE_SCROLL_ANIMATION } from '../constant/chrome-demo-top-fade-scroll-animation';

import { AccessibleEdgeFade } from './accessible-edge-fade';
import { StaticDemoContent } from './static-demo-content';
import { StaticDemoHeader } from './static-demo-header';

export const StaticHeaderDemoScreen = () => (
    <ScreenChromeProvider>
        <ScreenChromeFrame>
            <StaticDemoContent />
            <AccessibleEdgeFade position="top" scrollAnimation={TOP_FADE_SCROLL_ANIMATION} testID="static-demo-top-fade" />
            <StaticDemoHeader />
        </ScreenChromeFrame>
    </ScreenChromeProvider>
);
