import React, { useState } from 'react';
import { Pressable, Text } from 'react-native';

import {
    EdgeFade,
    ScreenChromeFrame,
    ScreenChromeHeader,
    ScreenChromeProvider,
} from '@rnw-community/react-native-screen-chrome';

import { CHROME_DEMO_STYLES as styles } from '../constant/chrome-demo-style';

import { AccessibleEdgeFade } from './accessible-edge-fade';
import { ThemeDemoContent } from './theme-demo-content';

import type { ScreenChromeColorScheme } from '@rnw-community/react-native-screen-chrome';

export const ThemeDemoScreen = () => {
    const [colorScheme, setColorScheme] = useState<ScreenChromeColorScheme>('light');
    const isDark = colorScheme === 'dark';
    const frameStyle = isDark ? styles.screenDark : styles.screenLight;
    const toggleColorScheme = (): void => void setColorScheme(isDark ? 'light' : 'dark');

    return (
        <ScreenChromeProvider colorScheme={colorScheme}>
            <ScreenChromeFrame style={frameStyle}>
                <ThemeDemoContent colorScheme={colorScheme} />
                <AccessibleEdgeFade position="top" testID="theme-demo-top-fade" />
                <EdgeFade position="bottom" testID="theme-demo-bottom-fade" />
                <ScreenChromeHeader style={styles.headerBackdrop} testID="theme-demo-header">
                    <Text style={styles.slotText} testID="theme-demo-scheme">
                        {isDark ? 'Dark' : 'Light'}
                    </Text>
                    <Pressable accessibilityRole="button" onPress={toggleColorScheme} testID="theme-demo-toggle">
                        <Text style={styles.slotText}>Switch</Text>
                    </Pressable>
                </ScreenChromeHeader>
            </ScreenChromeFrame>
        </ScreenChromeProvider>
    );
};
