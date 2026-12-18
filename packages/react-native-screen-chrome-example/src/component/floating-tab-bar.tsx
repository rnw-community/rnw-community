import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { ScreenChromeFooter } from '@rnw-community/react-native-screen-chrome';

import { CHROME_DEMO_STYLES as styles } from '../constant/chrome-demo-style';
import { TAB_DEMO_TABS } from '../constant/tab-demo-tabs';

interface TabBarProps {
    readonly onSelect: (tab: string) => void;
    readonly selectedTab: string;
}

export const FloatingTabBar = ({ onSelect, selectedTab }: TabBarProps) => {
    const tabs = TAB_DEMO_TABS.map(tab => ({
        tab,
        accessibilityState: { selected: tab === selectedTab },
        onPress: (): void => void onSelect(tab),
        style: [styles.tab, tab === selectedTab && styles.tabSelected],
    }));

    return (
        <ScreenChromeFooter contentStyle={styles.tabBarAnchor} testID="tab-demo-bar">
            <View collapsable={false} style={styles.tabBar}>
                {tabs.map(({ tab, accessibilityState, onPress, style }) => (
                    <Pressable
                        accessibilityRole="tab"
                        accessibilityState={accessibilityState}
                        key={tab}
                        onPress={onPress}
                        style={style}
                        testID={`tab-demo-tab-${tab.toLowerCase()}`}
                    >
                        <Text style={styles.footerLabel}>{tab}</Text>
                    </Pressable>
                ))}
            </View>
        </ScreenChromeFooter>
    );
};
