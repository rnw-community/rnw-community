import React from 'react';

import { useScreenChromeHeaderMetrics } from '@rnw-community/react-native-screen-chrome';

import { ChromeDemoList } from './chrome-demo-list';

import type { ScreenChromeColorScheme } from '@rnw-community/react-native-screen-chrome';

export const ThemeDemoContent = ({ colorScheme }: { readonly colorScheme: ScreenChromeColorScheme }) => {
    const headerTotalHeight = useScreenChromeHeaderMetrics();

    return <ChromeDemoList colorScheme={colorScheme} contentInsetTop={headerTotalHeight} testID="theme-demo-scroll" />;
};
