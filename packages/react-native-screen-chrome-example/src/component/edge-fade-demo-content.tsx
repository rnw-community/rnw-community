import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import type { ComponentProps } from 'react';

const LOW_FREQUENCY_STRIPE_WIDTH = 12;
const HIGH_FREQUENCY_STRIPE_WIDTH = 3;
const RULER_WIDTH = 6;
const TEMPORAL_WITNESS_CONTENT_OFFSET = 430;
const LOW_FREQUENCY_STRIPES = Array.from({ length: 40 }, (_, index) => index);
const HIGH_FREQUENCY_STRIPES = Array.from({ length: 80 }, (_, index) => index);
const TEXT_ROWS = Array.from({ length: 40 }, (_, index) => index);

const styles = StyleSheet.create({
    content: { position: 'relative' },
    pattern: {
        position: 'absolute',
        top: 0,
        bottom: 0,
        left: 0,
        right: RULER_WIDTH * 2,
        flexDirection: 'row',
    },
    half: { flex: 1, flexDirection: 'row', overflow: 'hidden' },
    lowFrequencyStripe: { width: LOW_FREQUENCY_STRIPE_WIDTH, marginRight: LOW_FREQUENCY_STRIPE_WIDTH },
    highFrequencyStripe: { width: HIGH_FREQUENCY_STRIPE_WIDTH, marginRight: HIGH_FREQUENCY_STRIPE_WIDTH },
    text: { position: 'absolute', top: 0, bottom: 0, left: 0, right: RULER_WIDTH * 2, overflow: 'hidden' },
    textRow: { fontSize: 13, lineHeight: 24, fontWeight: '700' },
    temporalWitness: {
        position: 'absolute',
        top: TEMPORAL_WITNESS_CONTENT_OFFSET,
        left: 18,
        width: 18,
        height: 18,
        backgroundColor: '#00FF00',
        zIndex: 5,
    },
});

interface Props {
    readonly base: string;
    readonly stripeColor: string;
    readonly height: number;
    readonly scrollRef: ComponentProps<typeof Animated.ScrollView>['ref'];
    readonly onScroll: ComponentProps<typeof Animated.ScrollView>['onScroll'];
    readonly temporalPrepared: boolean;
    readonly temporalDone: boolean;
}

export const EdgeFadeDemoContent = ({
    base,
    stripeColor,
    height,
    scrollRef,
    onScroll,
    temporalPrepared,
    temporalDone,
}: Props) => {
    const rootStyle = [StyleSheet.absoluteFill, { backgroundColor: base }];
    const scrollContentStyle = { height };
    const contentStyle = [styles.content, { height }];
    const lowFrequencyStripeStyle = [styles.lowFrequencyStripe, { backgroundColor: stripeColor }];
    const highFrequencyStripeStyle = [styles.highFrequencyStripe, { backgroundColor: stripeColor }];
    const textRowStyle = [styles.textRow, { color: base }];
    const witnessTestID = temporalDone ? 'edge-fade-harness-temporal-done' : 'edge-fade-harness-temporal-witness';

    return (
        <View style={rootStyle}>
            <Animated.ScrollView
                ref={scrollRef}
                onScroll={onScroll}
                scrollEventThrottle={16}
                showsVerticalScrollIndicator={false}
                style={StyleSheet.absoluteFill}
                contentContainerStyle={scrollContentStyle}
            >
                <View style={contentStyle} testID="edge-fade-harness">
                    <View style={styles.pattern}>
                        <View style={styles.half}>
                            {LOW_FREQUENCY_STRIPES.map(stripe => (
                                <View key={stripe} style={lowFrequencyStripeStyle} />
                            ))}
                        </View>
                        <View style={styles.half}>
                            {HIGH_FREQUENCY_STRIPES.map(stripe => (
                                <View key={stripe} style={highFrequencyStripeStyle} />
                            ))}
                        </View>
                    </View>
                    {temporalPrepared ? <View style={styles.temporalWitness} testID={witnessTestID} /> : null}
                </View>
            </Animated.ScrollView>
            <View style={styles.text}>
                {TEXT_ROWS.map(row => (
                    <Text key={row} numberOfLines={1} style={textRowStyle}>
                        Hamburgefonstiv 0123456789 Hamburgefonstiv
                    </Text>
                ))}
            </View>
        </View>
    );
};
