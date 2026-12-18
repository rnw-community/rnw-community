import React, { useState } from 'react';
import { Text } from 'react-native';

import {
    ScreenChromeHeader,
    useBottomChromeInset,
    useScreenChromeHeaderMetrics,
} from '@rnw-community/react-native-screen-chrome';

import { CHROME_DEMO_STYLES as styles } from '../constant/chrome-demo-style';
import { TAB_DEMO_TABS } from '../constant/tab-demo-tabs';

import { ChromeDemoList } from './chrome-demo-list';
import { FloatingTabBar } from './floating-tab-bar';

export const TabBarDemoContent = () => {
    const [selectedTab, setSelectedTab] = useState<string>(TAB_DEMO_TABS[0]);
    const headerTotalHeight = useScreenChromeHeaderMetrics();
    const { chromeHeight } = useBottomChromeInset();

    return (
        <>
            <ChromeDemoList contentInsetBottom={chromeHeight} contentInsetTop={headerTotalHeight} testID="tab-demo-scroll" />
            <ScreenChromeHeader style={styles.headerBackdrop} testID="tab-demo-header">
                <Text style={styles.slotText} testID="tab-demo-title">
                    {selectedTab}
                </Text>
            </ScreenChromeHeader>
            <FloatingTabBar onSelect={setSelectedTab} selectedTab={selectedTab} />
        </>
    );
};
