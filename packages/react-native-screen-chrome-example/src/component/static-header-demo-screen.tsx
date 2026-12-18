import React from 'react';
import { Text } from 'react-native';

import {
    ScreenChromeFrame,
    ScreenChromeHeader,
    ScreenChromeProvider,
    useScreenChromeHeaderMetrics,
} from '@rnw-community/react-native-screen-chrome';

import { CHROME_DEMO_STYLES as styles } from '../constant/chrome-demo-style';
import { TOP_FADE_SCROLL_ANIMATION } from '../constant/chrome-demo-top-fade-scroll-animation';

import { AccessibleEdgeFade } from './accessible-edge-fade';
import { ChromeDemoList } from './chrome-demo-list';

const StaticDemoHeader = () => (
    <ScreenChromeHeader style={styles.headerBackdrop} testID="static-demo-header">
        <Text style={styles.slotText} testID="static-demo-title">
            Settings
        </Text>
        <Text style={styles.slotText} testID="static-demo-action">
            Edit
        </Text>
    </ScreenChromeHeader>
);

const StaticDemoContent = () => {
    const headerTotalHeight = useScreenChromeHeaderMetrics();

    // The metrics API replaces the app-side default-config re-merge: the gap equals the rendered header height.
    return <ChromeDemoList contentInsetTop={headerTotalHeight} testID="static-demo-scroll" />;
};

export const StaticHeaderDemoScreen = () => (
    <ScreenChromeProvider>
        <ScreenChromeFrame>
            <StaticDemoContent />
            <AccessibleEdgeFade position="top" scrollAnimation={TOP_FADE_SCROLL_ANIMATION} testID="static-demo-top-fade" />
            <StaticDemoHeader />
        </ScreenChromeFrame>
    </ScreenChromeProvider>
);
