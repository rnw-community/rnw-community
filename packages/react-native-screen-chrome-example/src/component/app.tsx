import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { enableFreeze } from 'react-native-screens';

import { BottomFadeDemoScreen } from './bottom-fade-demo-screen';
import { ChromeDemoHomeRoute } from './chrome-demo-home-route';
import { CollapsibleDemoScreen } from './collapsible-demo-screen';
import { EdgeFadeDemoScreen } from './edge-fade-demo-screen';
import { FooterDemoScreen } from './footer-demo-screen';
import { KeyboardDemoScreen } from './keyboard-demo-screen';
import { PlaygroundScreen } from './playground-screen';
import { SnapOffDemoScreen } from './snap-off-demo-screen';
import { StaticHeaderDemoScreen } from './static-header-demo-screen';
import { TabBarDemoScreen } from './tab-bar-demo-screen';
import { ThemeDemoScreen } from './theme-demo-screen';

import type { ChromeDemoStackParamList } from '../type/chrome-demo-stack-param-list.type';

enableFreeze(true);

const Stack = createNativeStackNavigator<ChromeDemoStackParamList>();

const SCREEN_OPTIONS = { freezeOnBlur: true, headerShown: false };
const HIDDEN_STATUS_BAR_OPTIONS = { statusBarHidden: true };

export const App = () => (
    <SafeAreaProvider>
        <KeyboardProvider>
            <NavigationContainer>
                <Stack.Navigator screenOptions={SCREEN_OPTIONS}>
                    <Stack.Screen component={ChromeDemoHomeRoute} name="Home" />
                    <Stack.Screen component={CollapsibleDemoScreen} name="Collapsible" />
                    <Stack.Screen component={StaticHeaderDemoScreen} name="StaticHeader" />
                    <Stack.Screen component={FooterDemoScreen} name="Footer" />
                    <Stack.Screen component={SnapOffDemoScreen} name="SnapOff" />
                    <Stack.Screen component={BottomFadeDemoScreen} name="BottomFade" />
                    <Stack.Screen component={TabBarDemoScreen} name="TabBar" />
                    <Stack.Screen component={KeyboardDemoScreen} name="Keyboard" />
                    <Stack.Screen component={ThemeDemoScreen} name="Theme" />
                    <Stack.Screen component={EdgeFadeDemoScreen} name="EdgeFade" options={HIDDEN_STATUS_BAR_OPTIONS} />
                    <Stack.Screen component={PlaygroundScreen} name="Playground" options={HIDDEN_STATUS_BAR_OPTIONS} />
                </Stack.Navigator>
            </NavigationContainer>
        </KeyboardProvider>
    </SafeAreaProvider>
);
