import React from 'react';

import {
    BottomChromeInsetProvider,
    EdgeFade,
    ScreenChromeFrame,
    ScreenChromeProvider,
} from '@rnw-community/react-native-screen-chrome';

import { TOP_FADE_SCROLL_ANIMATION } from '../constant/chrome-demo-top-fade-scroll-animation';

import { FooterDemoContent } from './footer-demo-content';
import { FooterDemoHeader } from './footer-demo-header';

export const FooterDemoScreen = () => (
    <ScreenChromeProvider>
        <BottomChromeInsetProvider>
            <ScreenChromeFrame>
                <FooterDemoContent />
                <EdgeFade position="top" scrollAnimation={TOP_FADE_SCROLL_ANIMATION} testID="footer-demo-top-fade" />
                <FooterDemoHeader />
            </ScreenChromeFrame>
        </BottomChromeInsetProvider>
    </ScreenChromeProvider>
);
