import React from 'react';

import { useScreenChromeHeaderMetrics } from '@rnw-community/react-native-screen-chrome';

import { ChromeDemoList } from './chrome-demo-list';

export const BottomFadeDemoContent = () => {
    const headerTotalHeight = useScreenChromeHeaderMetrics();

    return <ChromeDemoList contentInsetTop={headerTotalHeight} testID="bottom-fade-demo-scroll" />;
};
