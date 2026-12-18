import React from 'react';

import {
    BottomChromeInsetProvider,
    ScreenChromeFrame,
    ScreenChromeProvider,
} from '@rnw-community/react-native-screen-chrome';

import { KeyboardDemoContent } from './keyboard-demo-content';

export const KeyboardDemoScreen = () => (
    <ScreenChromeProvider>
        <BottomChromeInsetProvider>
            <ScreenChromeFrame>
                <KeyboardDemoContent />
            </ScreenChromeFrame>
        </BottomChromeInsetProvider>
    </ScreenChromeProvider>
);
