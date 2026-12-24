import React from 'react';
import { StyleSheet, View } from 'react-native';
import { createAnimatedComponent } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isDefined } from '@rnw-community/shared';

import { useScreenChrome } from '../hooks/use-screen-chrome/use-screen-chrome.hook';

import { EdgeFadeProgressiveBlur } from './edge-fade-progressive-blur';
import { edgeFadeStyles } from './edge-fade.styles';
import { useEdgeFadeOpacityStyle } from './hooks/use-edge-fade-opacity-style.hook';
import { useEdgeFadeReducedTransparency } from './hooks/use-edge-fade-reduced-transparency.hook';
import { buildNativeWashImage } from './util/build-native-wash-image/build-native-wash-image.util';
import { getEdgeFadeBandMetrics } from './util/edge-fade-get-band-metrics/edge-fade-get-band-metrics.util';
import { getEdgeFadeBlurRadius } from './util/get-edge-fade-blur-radius/get-edge-fade-blur-radius.util';
import { getEdgeFadePlateau } from './util/get-edge-fade-plateau/get-edge-fade-plateau.util';
import { getEdgeFadeVisualConfig } from './util/get-edge-fade-visual-config/get-edge-fade-visual-config.util';
import { getEdgeFadeVisuals } from './util/get-edge-fade-visuals/get-edge-fade-visuals.util';

import type { EdgeFadePropsInterface } from './edge-fade-props.interface';
import type { ReactNode } from 'react';

const AnimatedView = createAnimatedComponent(View);

/**
 * Renders a decorative native progressive blur and color wash band at one screen edge.
 * @see https://github.com/rnw-community/rnw-community/tree/master/packages/react-native-screen-chrome#edgefade
 */
// oxlint-disable-next-line max-statements
export const EdgeFade = ({
    position,
    height,
    chromeHeight: _chromeHeight,
    intensity,
    scrollAnimation,
    renderBand,
    style,
    ...viewProps
}: EdgeFadePropsInterface): ReactNode => {
    const { config, colorScheme, renderEdgeFadeBand } = useScreenChrome();
    const insets = useSafeAreaInsets();
    const isReducedTransparency = useEdgeFadeReducedTransparency();
    const containerAnimatedStyle = useEdgeFadeOpacityStyle(scrollAnimation?.opacityInputRange);
    const positionalStyle = getEdgeFadeBandMetrics(position, height, config, insets);
    const radius = getEdgeFadeBlurRadius(intensity, scrollAnimation, config);
    const plateau = getEdgeFadePlateau(positionalStyle.height, insets[position], radius);
    const visualConfig = getEdgeFadeVisualConfig(config, isReducedTransparency);
    const visuals = getEdgeFadeVisuals(position, colorScheme, visualConfig, plateau);
    const renderResolvedBand = renderBand ?? renderEdgeFadeBand;
    const washImage = buildNativeWashImage(visuals, position, plateau);
    const blur = isReducedTransparency ? null : (
        <EdgeFadeProgressiveBlur position={position} radius={radius} plateau={plateau} scrollAnimation={scrollAnimation} />
    );
    const washLayerStyle = [StyleSheet.absoluteFill, { experimental_backgroundImage: washImage }];
    const bandStyle = [edgeFadeStyles.band, positionalStyle, containerAnimatedStyle, style];
    const defaultBand = (
        <View style={edgeFadeStyles.fill}>
            {blur}
            <View style={washLayerStyle} />
        </View>
    );

    return (
        <AnimatedView
            {...viewProps}
            pointerEvents="none"
            accessible={false}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={bandStyle}
        >
            {isDefined(renderResolvedBand)
                ? renderResolvedBand({
                      position,
                      colorScheme,
                      height: positionalStyle.height,
                      ...visuals,
                      blur,
                      defaultBand,
                  })
                : defaultBand}
        </AnimatedView>
    );
};
