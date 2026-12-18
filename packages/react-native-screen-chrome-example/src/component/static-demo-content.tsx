import React from 'react';

import { useScreenChromeHeaderMetrics } from '@rnw-community/react-native-screen-chrome';

import { ChromeDemoList } from './chrome-demo-list';

export const StaticDemoContent = () => {
    const headerTotalHeight = useScreenChromeHeaderMetrics();

    // The metrics API replaces the app-side default-config re-merge: the gap equals the rendered header height
    return <ChromeDemoList contentInsetTop={headerTotalHeight} testID="static-demo-scroll" />;
};
