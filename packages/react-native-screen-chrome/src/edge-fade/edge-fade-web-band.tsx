import React from 'react';
import { StyleSheet, View } from 'react-native';
import { createAnimatedComponent } from 'react-native-reanimated';

import { isDefined } from '@rnw-community/shared';

import type { WebEdgeFadeStyleInterface } from './web-edge-fade-style.interface';
import type { ReactNode } from 'react';
import type { AnimatedStyle } from 'react-native-reanimated';

const AnimatedView = createAnimatedComponent(View);
const styles = StyleSheet.create({
    layer: {
        position: 'absolute',
        left: 0,
        right: 0,
    },
});

interface Props {
    readonly blurLayers: readonly WebEdgeFadeStyleInterface[];
    readonly washStyle?: WebEdgeFadeStyleInterface;
    readonly opacityStyle?: AnimatedStyle<{ opacity?: number }>;
}

export const EdgeFadeWebBand = ({ blurLayers, washStyle, opacityStyle }: Props): ReactNode => {
    if (isDefined(opacityStyle)) {
        return (
            <>
                {blurLayers.map((layerStyle, index) => (
                    <AnimatedView
                        key={`${index}-${layerStyle.backdropFilter ?? ''}`}
                        style={[styles.layer, layerStyle, opacityStyle]}
                    />
                ))}
                {isDefined(washStyle) && <AnimatedView style={[StyleSheet.absoluteFill, washStyle, opacityStyle]} />}
            </>
        );
    }

    return (
        <>
            {blurLayers.map((layerStyle, index) => (
                <View key={`${index}-${layerStyle.backdropFilter ?? ''}`} style={[styles.layer, layerStyle]} />
            ))}
            {isDefined(washStyle) && <View style={[StyleSheet.absoluteFill, washStyle]} />}
        </>
    );
};
