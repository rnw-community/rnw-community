import React from 'react';
import { View } from 'react-native';
import { createAnimatedComponent } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isDefined } from '@rnw-community/shared';

import { useScreenChrome } from '../hooks/use-screen-chrome/use-screen-chrome.hook';

import { EdgeFadeWebBand } from './edge-fade-web-band';
import { edgeFadeStyles } from './edge-fade.styles';
import { useEdgeFadeOpacityStyle } from './hooks/use-edge-fade-opacity-style.hook';
import { useEdgeFadeReducedTransparency } from './hooks/use-edge-fade-reduced-transparency.hook';
import { getEdgeFadeBandMetrics } from './util/edge-fade-get-band-metrics/edge-fade-get-band-metrics.util';
import { getEdgeFadeBlurRadius } from './util/get-edge-fade-blur-radius/get-edge-fade-blur-radius.util';
import { getEdgeFadePlateau } from './util/get-edge-fade-plateau/get-edge-fade-plateau.util';
import { getEdgeFadeVisualConfig } from './util/get-edge-fade-visual-config/get-edge-fade-visual-config.util';
import { getEdgeFadeVisuals } from './util/get-edge-fade-visuals/get-edge-fade-visuals.util';
import { getWebEdgeFadeBlurLayers } from './util/get-web-edge-fade-blur-layers/get-web-edge-fade-blur-layers.util';
import { getWebEdgeFadeVisualStyle } from './util/get-web-edge-fade-visual-style/get-web-edge-fade-visual-style.util';

import type { EdgeFadePropsInterface } from './edge-fade-props.interface';
import type { ReactNode } from 'react';

const AnimatedView = createAnimatedComponent(View);

/**
 * Renders a decorative web progressive backdrop blur and color wash at one screen edge.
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
    const animatedStyle = useEdgeFadeOpacityStyle(scrollAnimation?.opacityInputRange);
    const metrics = getEdgeFadeBandMetrics(position, height, config, insets);
    const radius = getEdgeFadeBlurRadius(intensity, scrollAnimation, config);
    const plateau = getEdgeFadePlateau(metrics.height, insets[position], radius);
    const visualConfig = getEdgeFadeVisualConfig(config, isReducedTransparency);
    const washStyle = getWebEdgeFadeVisualStyle(position, colorScheme, visualConfig, plateau);
    const blurLayers = isReducedTransparency ? [] : getWebEdgeFadeBlurLayers(position, radius, metrics.height, plateau);
    const renderResolvedBand = renderBand ?? renderEdgeFadeBand;
    const animatedBandStyle = [edgeFadeStyles.band, metrics, animatedStyle, style];
    const staticBandStyle = [edgeFadeStyles.band, metrics, style];
    const staticOpacityStyle = isDefined(scrollAnimation?.opacityInputRange) ? animatedStyle : void 0;

    return isDefined(renderResolvedBand) ? (
        <AnimatedView {...viewProps} pointerEvents="none" aria-hidden style={animatedBandStyle}>
            {renderResolvedBand({
                position,
                colorScheme,
                height: metrics.height,
                ...getEdgeFadeVisuals(position, colorScheme, visualConfig, plateau),
                blur: (
                    <View style={edgeFadeStyles.fill}>
                        <EdgeFadeWebBand blurLayers={blurLayers} />
                    </View>
                ),
                defaultBand: (
                    <View style={edgeFadeStyles.fill}>
                        <EdgeFadeWebBand blurLayers={blurLayers} washStyle={washStyle} />
                    </View>
                ),
            })}
        </AnimatedView>
    ) : (
        <View {...viewProps} pointerEvents="none" aria-hidden style={staticBandStyle}>
            <EdgeFadeWebBand blurLayers={blurLayers} washStyle={washStyle} opacityStyle={staticOpacityStyle} />
        </View>
    );
};
