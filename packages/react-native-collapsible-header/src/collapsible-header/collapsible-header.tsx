import React, { useContext } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { cs, getDefined, isDefined } from '@rnw-community/shared';

import { assertSnappableCollapsibleHeaderScroll } from '../assert/assert-snappable-collapsible-header-scroll.assert';
import { assertValidCollapsibleHeaderGeometry } from '../assert/assert-valid-collapsible-header-geometry.assert';
import { assertValidCollapsibleHeaderMotionConfig } from '../assert/assert-valid-collapsible-header-motion-config.assert';
import { CollapsibleHeaderCollapsedLayer } from '../component/collapsible-header-collapsed-layer';
import { resolveCollapsibleHeaderMotionConfig } from '../config/resolve-collapsible-header-motion.config';
import { CollapsibleHeaderProgressContext } from '../context/collapsible-header-progress.context';
import { CollapsibleHeaderScrollContext } from '../context/collapsible-header-scroll.context';
import { useCollapsibleHeaderAnimatedLayers } from '../hooks/use-collapsible-header-animated-layers/use-collapsible-header-animated-layers.hook';
import { useCollapsibleHeaderSnapRegistration } from '../hooks/use-collapsible-header-snap-registration/use-collapsible-header-snap-registration.hook';

import type { CollapsibleHeaderProps } from '../interface/collapsible-header-props.interface';

interface CollapsibleHeaderLayerTestIDs {
    readonly background?: string;
    readonly collapsed?: string;
    readonly expanded?: string;
    readonly header?: string;
    readonly persistent?: string;
}

const getLayerTestIDs = (testID?: string): CollapsibleHeaderLayerTestIDs =>
    isDefined(testID)
        ? {
              background: `${testID}-background`,
              collapsed: `${testID}-collapsed`,
              expanded: `${testID}-expanded`,
              header: `${testID}-header`,
              persistent: `${testID}-persistent`,
          }
        : {};

const styles = StyleSheet.create({
    background: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
    header: { position: 'relative', pointerEvents: 'box-none' },
    content: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
    overlayContainer: { position: 'absolute', top: 0, right: 0, left: 0 },
});

interface LayerStylesInput extends CollapsibleHeaderProps {
    readonly layers: Omit<ReturnType<typeof useCollapsibleHeaderAnimatedLayers>, 'progress'>;
}

const getLayerStyles = ({
    mode,
    style,
    backgroundStyle,
    headerStyle,
    collapsedContentContainerStyle,
    expandedContentContainerStyle,
    persistentContentContainerStyle,
    testID,
    layers,
}: LayerStylesInput) => ({
    testIDs: getLayerTestIDs(testID),
    root: [cs(mode === 'overlay', styles.overlayContainer), style],
    background: [styles.background, backgroundStyle, layers.backgroundAnimatedStyle],
    header: [styles.header, headerStyle, layers.headerAnimatedStyle],
    collapsed: [styles.content, collapsedContentContainerStyle, layers.collapsedAnimatedStyle],
    expanded: [styles.content, expandedContentContainerStyle, layers.expandedAnimatedStyle],
    persistent: [styles.content, persistentContentContainerStyle],
});

/**
 * Renders caller-owned expanded and collapsed content inside an animated header shell.
 * @see https://github.com/rnw-community/rnw-community/tree/master/packages/react-native-collapsible-header#collapsibleheader
 */
export const CollapsibleHeader = (props: CollapsibleHeaderProps) => {
    const {
        expandedContent,
        collapsedContent,
        persistentContent,
        scrollY,
        expandedHeight,
        collapsedHeight,
        collapseDistance,
        collapseStart = 0,
        mode = 'flow',
        snap = false,
        stretchOnOverscroll = false,
        collapsedTransition = 'fade',
        motion,
        headerStyle,
        backgroundStyle,
        expandedContentContainerStyle,
        collapsedContentContainerStyle,
        persistentContentContainerStyle,
        style,
        ...viewProps
    } = props;
    const resolvedCollapseDistance = collapseDistance ?? expandedHeight - collapsedHeight;
    const scrollContext = useContext(CollapsibleHeaderScrollContext);
    const scrollSource = getDefined(scrollY ?? scrollContext?.scrollY, () => {
        throw new Error('CollapsibleHeader requires a scrollY prop or a CollapsibleHeaderProvider ancestor');
    });
    assertSnappableCollapsibleHeaderScroll(snap, scrollY);
    const motionConfig = resolveCollapsibleHeaderMotionConfig(motion, collapsedTransition, collapsedHeight);

    assertValidCollapsibleHeaderGeometry(expandedHeight, collapsedHeight, resolvedCollapseDistance, collapseStart);
    assertValidCollapsibleHeaderMotionConfig(motionConfig);
    useCollapsibleHeaderSnapRegistration(scrollContext, snap, collapseStart, collapseStart + resolvedCollapseDistance);
    const { progress, ...layers } = useCollapsibleHeaderAnimatedLayers({
        scrollY: scrollSource,
        expandedHeight,
        collapsedHeight,
        collapseStart,
        collapseDistance: resolvedCollapseDistance,
        motionConfig,
        stretchOnOverscroll,
    });

    const layerStyles = getLayerStyles({ ...props, mode, layers });

    return (
        <CollapsibleHeaderProgressContext.Provider value={progress}>
            <View {...viewProps} style={layerStyles.root}>
                <Animated.View pointerEvents="none" style={layerStyles.background} testID={layerStyles.testIDs.background} />
                <Animated.View style={layerStyles.header} testID={layerStyles.testIDs.header}>
                    <CollapsibleHeaderCollapsedLayer
                        transition={collapsedTransition}
                        collapsedHeight={collapsedHeight}
                        animatedProps={layers.collapsedAnimatedProps}
                        style={layerStyles.collapsed}
                        testID={layerStyles.testIDs.collapsed}
                    >
                        {collapsedContent}
                    </CollapsibleHeaderCollapsedLayer>
                    <Animated.View
                        animatedProps={layers.expandedAnimatedProps}
                        style={layerStyles.expanded}
                        testID={layerStyles.testIDs.expanded}
                    >
                        {expandedContent}
                    </Animated.View>
                    {isDefined(persistentContent) && (
                        <View
                            pointerEvents="box-none"
                            style={layerStyles.persistent}
                            testID={layerStyles.testIDs.persistent}
                        >
                            {persistentContent}
                        </View>
                    )}
                </Animated.View>
            </View>
        </CollapsibleHeaderProgressContext.Provider>
    );
};
