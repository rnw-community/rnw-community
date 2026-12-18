import React from 'react';
import { StatusBar } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CollapsibleHeaderProvider } from '@rnw-community/react-native-collapsible-header';

import { HeaderDemoStyles as styles } from '../constant/header-demo-style';

import { HeaderDemoScreen } from './header-demo-screen';

export const HeaderDemoHomeScreen = () => (
    <CollapsibleHeaderProvider>
        <SafeAreaView style={styles.safeArea}>
            <StatusBar barStyle="light-content" />
            <HeaderDemoScreen />
        </SafeAreaView>
    </CollapsibleHeaderProvider>
);
