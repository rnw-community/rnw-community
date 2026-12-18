import React, { useState } from 'react';
import { Text } from 'react-native';
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
    ScreenChromeFooter,
    ScreenChromeHeader,
    useBottomChromeInset,
    useScreenChromeHeaderMetrics,
} from '@rnw-community/react-native-screen-chrome';

import { CHROME_DEMO_STYLES as styles } from '../constant/chrome-demo-style';

import { ChromeDemoList } from './chrome-demo-list';
import { KeyboardDemoMessageComposer } from './keyboard-demo-message-composer';

export const KeyboardDemoContent = () => {
    const [lastSent, setLastSent] = useState('');
    const insets = useSafeAreaInsets();
    const headerTotalHeight = useScreenChromeHeaderMetrics();
    const { chromeHeight } = useBottomChromeInset();
    const stickyOffset = { closed: 0, opened: insets.bottom };

    return (
        <>
            <ChromeDemoList
                contentInsetBottom={chromeHeight}
                contentInsetTop={headerTotalHeight}
                testID="keyboard-demo-scroll"
            />
            <ScreenChromeHeader style={styles.headerBackdrop} testID="keyboard-demo-header">
                <Text style={styles.slotText} testID="keyboard-demo-last-sent">
                    {lastSent === '' ? 'Nothing sent' : `Sent: ${lastSent}`}
                </Text>
            </ScreenChromeHeader>
            <KeyboardStickyView offset={stickyOffset} style={styles.keyboardFooterAnchor}>
                <ScreenChromeFooter style={styles.keyboardFooter} testID="keyboard-demo-footer">
                    <KeyboardDemoMessageComposer onSend={setLastSent} />
                </ScreenChromeFooter>
            </KeyboardStickyView>
        </>
    );
};
