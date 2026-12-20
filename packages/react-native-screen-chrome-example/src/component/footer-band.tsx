import React from 'react';
import { Text, View } from 'react-native';

import { ScreenChromeFooter } from '@rnw-community/react-native-screen-chrome';

import { CHROME_DEMO_STYLES as styles } from '../constant/chrome-demo-style';

const FOOTER_FADE_PROPS = { testID: 'footer-demo-fade' };

export const FooterBand = () => (
    <ScreenChromeFooter edgeFadeProps={FOOTER_FADE_PROPS} testID="footer-demo-band">
        <View style={styles.footerContent} testID="footer-demo-bar">
            <Text style={styles.footerLabel}>Total</Text>
            <Text style={styles.footerLabel} testID="footer-demo-total">
                25
            </Text>
        </View>
    </ScreenChromeFooter>
);
