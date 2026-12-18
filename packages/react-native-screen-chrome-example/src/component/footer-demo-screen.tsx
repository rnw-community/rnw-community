import React from 'react';

import {
    BottomChromeInsetProvider,
    EdgeFade,
    ScreenChromeFrame,
    ScreenChromeProvider,
} from '@rnw-community/react-native-screen-chrome';

import { FooterDemoContent } from './footer-demo-content';
import { FooterDemoHeader } from './footer-demo-header';

export const FooterDemoScreen = () => (
    <ScreenChromeProvider>
        <BottomChromeInsetProvider>
            <ScreenChromeFrame>
                <FooterDemoContent />
                <EdgeFade position="top" testID="footer-demo-top-fade" />
                <FooterDemoHeader />
            </ScreenChromeFrame>
        </BottomChromeInsetProvider>
    </ScreenChromeProvider>
);
