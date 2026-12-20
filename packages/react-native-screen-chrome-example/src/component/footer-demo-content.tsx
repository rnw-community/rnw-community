import React from 'react';

import { useBottomChromeInset, useScreenChromeHeaderMetrics } from '@rnw-community/react-native-screen-chrome';

import { ChromeDemoList } from './chrome-demo-list';
import { FooterBand } from './footer-band';

export const FooterDemoContent = () => {
    const headerTotalHeight = useScreenChromeHeaderMetrics();
    const { chromeHeight } = useBottomChromeInset();

    return (
        <>
            <ChromeDemoList
                contentInsetBottom={chromeHeight}
                contentInsetTop={headerTotalHeight}
                testID="footer-demo-scroll"
            />
            <FooterBand />
        </>
    );
};
