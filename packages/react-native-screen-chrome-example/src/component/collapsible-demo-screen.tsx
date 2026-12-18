import React from 'react';

import { EdgeFade, ScreenChromeFrame, ScreenChromeProvider } from '@rnw-community/react-native-screen-chrome';

import { TOP_FADE_SCROLL_ANIMATION } from '../constant/chrome-demo-top-fade-scroll-animation';

import { ChromeDemoCollapsibleHeader } from './chrome-demo-collapsible-header';
import { ChromeDemoList } from './chrome-demo-list';

const COLLAPSIBLE_DEMO_CONFIG = { snapToCollapse: true };

export const CollapsibleDemoScreen = () => (
    <ScreenChromeProvider config={COLLAPSIBLE_DEMO_CONFIG}>
        <ScreenChromeFrame>
            <ChromeDemoList testID="collapsible-demo-scroll" />
            <EdgeFade position="top" scrollAnimation={TOP_FADE_SCROLL_ANIMATION} testID="collapsible-demo-top-fade" />
            <ChromeDemoCollapsibleHeader testIDPrefix="collapsible-demo" />
        </ScreenChromeFrame>
    </ScreenChromeProvider>
);
