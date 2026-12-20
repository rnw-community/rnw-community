import { render } from '@testing-library/react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { describe, expect, it } from 'vitest';

import { isDefined, isString } from '@rnw-community/shared';

import { EdgeFadeWebBand } from './edge-fade-web-band';

import type { WebEdgeFadeStyleInterface } from './web-edge-fade-style.interface';
import type { StyleProp } from 'react-native';
import type { AnimatedStyle } from 'react-native-reanimated';

const hidden = { includeHiddenElements: true };
const TWO_BLUR_LAYERS = [{ height: 10 }, { height: 20, backdropFilter: 'blur(4px)' }];
const ONE_BLUR_LAYER = [{ height: 12 }];
const NO_BLUR_LAYERS: [] = [];
const EMPTY_WASH = {};
const GRADIENT_WASH = { backgroundImage: 'linear-gradient(#fff, #fff)' };

describe('EdgeFadeWebBand', () => {
    it('renders plain View layers and wash when opacityStyle is omitted', () => {
        expect.hasAssertions();

        const screen = render(
            <View testID="root">
                <EdgeFadeWebBand blurLayers={TWO_BLUR_LAYERS} washStyle={EMPTY_WASH} />
            </View>
        );
        const root = screen.getByTestId('root', hidden);
        const nodes = root.findAll(node => isString(node.type) && node !== root);
        const styles = nodes.map(({ props: { style } }) =>
            // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- ReactTestInstance props are untyped; only the style prop is read
            StyleSheet.flatten(style as StyleProp<WebEdgeFadeStyleInterface>)
        );

        expect(nodes.every(({ props: { jestAnimatedStyle } }) => !isDefined(jestAnimatedStyle))).toBe(true);
        expect(styles).toHaveLength(3);
        expect(styles[0]).toMatchObject({ position: 'absolute', left: 0, right: 0, height: 10 });
        expect(styles[1]).toMatchObject({ height: 20, backdropFilter: 'blur(4px)' });
    });

    it('renders no wash when none is provided', () => {
        expect.hasAssertions();

        const screen = render(
            <View testID="root">
                <EdgeFadeWebBand blurLayers={NO_BLUR_LAYERS} />
            </View>
        );

        const root = screen.getByTestId('root', hidden);

        expect(root.findAll(node => isString(node.type) && node !== root)).toHaveLength(0);
    });

    it('renders AnimatedView layers and wash when opacityStyle is provided', () => {
        expect.hasAssertions();

        const opacityStyle: AnimatedStyle<{ opacity?: number }> = { opacity: 0.5 };
        const screen = render(
            <View testID="root">
                <EdgeFadeWebBand blurLayers={TWO_BLUR_LAYERS} washStyle={GRADIENT_WASH} opacityStyle={opacityStyle} />
            </View>
        );
        const root = screen.getByTestId('root', hidden);
        const nodes = root.findAll(node => isString(node.type) && node !== root);

        expect(nodes).toHaveLength(3);
        expect(nodes.every(({ props: { jestAnimatedStyle } }) => isDefined(jestAnimatedStyle))).toBe(true);
        nodes.forEach(node => {
            expect(node).toHaveStyle({ opacity: 0.5 });
        });
    });

    it('renders AnimatedView layers without a wash when opacityStyle is provided and washStyle is omitted', () => {
        expect.hasAssertions();

        const opacityStyle: AnimatedStyle<{ opacity?: number }> = { opacity: 0.25 };
        const screen = render(
            <View testID="root">
                <EdgeFadeWebBand blurLayers={ONE_BLUR_LAYER} opacityStyle={opacityStyle} />
            </View>
        );
        const root = screen.getByTestId('root', hidden);
        const nodes = root.findAll(node => isString(node.type) && node !== root);

        expect(nodes).toHaveLength(1);
        expect(nodes[0].props).toHaveProperty('jestAnimatedStyle');
        expect(nodes[0]).toHaveStyle({ height: 12, opacity: 0.25 });
    });
});
