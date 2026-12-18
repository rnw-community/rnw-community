import React from 'react';

import { ScreenChromeFrame, ScreenChromeProvider } from '@rnw-community/react-native-screen-chrome';

import { AccessibleEdgeFade } from './accessible-edge-fade';
import { StaticDemoContent } from './static-demo-content';
import { StaticDemoHeader } from './static-demo-header';

export const StaticHeaderDemoScreen = () => (
    <ScreenChromeProvider>
        <ScreenChromeFrame>
            <StaticDemoContent />
            <AccessibleEdgeFade position="top" testID="static-demo-top-fade" />
            <StaticDemoHeader />
        </ScreenChromeFrame>
    </ScreenChromeProvider>
);
