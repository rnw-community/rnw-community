import React from 'react';
import { Text } from 'react-native';

import { ScreenChromeHeader } from '@rnw-community/react-native-screen-chrome';

import { CHROME_DEMO_STYLES as styles } from '../constant/chrome-demo-style';

export const StaticDemoHeader = () => (
    <ScreenChromeHeader style={styles.headerBackdrop} testID="static-demo-header">
        <Text style={styles.slotText} testID="static-demo-title">
            Settings
        </Text>
        <Text style={styles.slotText} testID="static-demo-action">
            Edit
        </Text>
    </ScreenChromeHeader>
);
