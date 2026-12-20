import React from 'react';

import {
    BottomChromeInsetProvider,
    ScreenChromeFrame,
    ScreenChromeProvider,
} from '@rnw-community/react-native-screen-chrome';

import { TabBarDemoContent } from './tab-bar-demo-content';

export const TabBarDemoScreen = () => (
    <ScreenChromeProvider>
        <BottomChromeInsetProvider>
            <ScreenChromeFrame>
                <TabBarDemoContent />
            </ScreenChromeFrame>
        </BottomChromeInsetProvider>
    </ScreenChromeProvider>
);
