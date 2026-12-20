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
    const washLayerStyle = [StyleSheet.absoluteFill, washStyle];
    const animatedWashLayerStyle = [StyleSheet.absoluteFill, washStyle, opacityStyle];
    const layers = blurLayers.map((layerStyle, index) => ({
        key: `${index}-${layerStyle.backdropFilter ?? ''}`,
        style: [styles.layer, layerStyle],
        animatedStyle: [styles.layer, layerStyle, opacityStyle],
    }));

    if (isDefined(opacityStyle)) {
        return (
            <>
                {layers.map(layer => (
                    <AnimatedView key={layer.key} style={layer.animatedStyle} />
                ))}
                {isDefined(washStyle) && <AnimatedView style={animatedWashLayerStyle} />}
            </>
        );
    }

    return (
        <>
            {layers.map(layer => (
                <View key={layer.key} style={layer.style} />
            ))}
            {isDefined(washStyle) && <View style={washLayerStyle} />}
        </>
    );
};
