import React from 'react';
import { Text } from 'react-native';

import { ScreenChromeHeader } from '@rnw-community/react-native-screen-chrome';

import { CHROME_DEMO_STYLES as styles } from '../constant/chrome-demo-style';

export const FooterDemoHeader = () => (
    <ScreenChromeHeader style={styles.headerBackdrop} testID="footer-demo-header">
        <Text style={styles.slotText} testID="footer-demo-title">
            Accounts
        </Text>
    </ScreenChromeHeader>
);
