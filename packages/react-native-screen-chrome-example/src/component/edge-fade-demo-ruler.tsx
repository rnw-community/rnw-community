import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const CHROME_HEIGHT = 32;
const RULER_WIDTH = 6;
const styles = StyleSheet.create({
    ruler: { position: 'absolute', right: 0, width: RULER_WIDTH, zIndex: 10 },
});

interface Props {
    readonly bandHeight: number;
}

export const EdgeFadeDemoRuler = ({ bandHeight }: Props) => {
    const insets = useSafeAreaInsets();
    const rulerSegments = [
        { top: 0, height: insets.top + CHROME_HEIGHT, backgroundColor: '#FF00FF' },
        { top: insets.top + CHROME_HEIGHT, height: bandHeight - CHROME_HEIGHT, backgroundColor: '#00FFFF' },
        { bottom: 0, height: insets.bottom + CHROME_HEIGHT, backgroundColor: '#FF00FF' },
        { bottom: insets.bottom + CHROME_HEIGHT, height: bandHeight - CHROME_HEIGHT, backgroundColor: '#00FFFF' },
    ].map(segment => ({ key: JSON.stringify(segment), style: [styles.ruler, segment] }));

    return (
        <>
            {rulerSegments.map(segment => (
                <View key={segment.key} style={segment.style} />
            ))}
        </>
    );
};
