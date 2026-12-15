import { describe, expect, it } from '@jest/globals';
import { render } from '@testing-library/react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { isString } from '@rnw-community/shared';

import { EdgeFadeWebBand } from './edge-fade-web-band';

import type { WebEdgeFadeStyleInterface } from './web-edge-fade-style.interface';
import type { StyleProp } from 'react-native';

const hidden = { includeHiddenElements: true };

describe('EdgeFadeWebBand', () => {
    it('renders layers without a backdrop filter and a plain wash', () => {
        expect.hasAssertions();

        const screen = render(
            <View testID="root">
                <EdgeFadeWebBand blurLayers={[{ height: 10 }, { height: 20, backdropFilter: 'blur(4px)' }]} washStyle={{}} />
            </View>
        );
        const root = screen.getByTestId('root', hidden);
        const styles = root
            .findAll(node => isString(node.type) && node !== root)
            .map(({ props: { style } }) => StyleSheet.flatten(style as StyleProp<WebEdgeFadeStyleInterface>));

        expect(styles).toHaveLength(3);
        expect(styles[0]).toMatchObject({ position: 'absolute', left: 0, right: 0, height: 10 });
        expect(styles[1]).toMatchObject({ height: 20, backdropFilter: 'blur(4px)' });
    });

    it('renders no wash when none is provided', () => {
        expect.hasAssertions();

        const screen = render(
            <View testID="root">
                <EdgeFadeWebBand blurLayers={[]} />
            </View>
        );

        const root = screen.getByTestId('root', hidden);

        expect(root.findAll(node => isString(node.type) && node !== root)).toHaveLength(0);
    });
});
