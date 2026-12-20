import { render } from '@testing-library/react-native';
import React from 'react';
import { Text, View } from 'react-native';
import { makeMutable } from 'react-native-reanimated';
import { describe, expect, it } from 'vitest';

import { CollapsibleHeader } from '../../collapsible-header/collapsible-header';

import { useCollapsibleHeaderProgress } from './use-collapsible-header-progress.hook';

const EXPANDED_HEIGHT = 156;
const COLLAPSED_HEIGHT = 40;
const COLLAPSE_DISTANCE = 100;
const INTERMEDIATE_SCROLL_OFFSET = 58;
const INTERMEDIATE_PROGRESS = 0.58;

const ProgressProbe = () => {
    const progress = useCollapsibleHeaderProgress();

    const style = { opacity: progress.get() };

    return <View style={style} testID="progress-probe" />;
};

const renderSubject = (scrollOffset: number) =>
    render(
        <CollapsibleHeader
            scrollY={makeMutable(scrollOffset)}
            expandedHeight={EXPANDED_HEIGHT}
            collapsedHeight={COLLAPSED_HEIGHT}
            collapseDistance={COLLAPSE_DISTANCE}
            expandedContent={<ProgressProbe />}
            collapsedContent={<Text>Collapsed</Text>}
        />
    );

describe('useCollapsibleHeaderProgress', () => {
    it.each([
        { name: 'expanded endpoint', scrollOffset: 0, progress: 0 },
        { name: 'intermediate offset', scrollOffset: INTERMEDIATE_SCROLL_OFFSET, progress: INTERMEDIATE_PROGRESS },
        { name: 'collapsed endpoint', scrollOffset: COLLAPSE_DISTANCE, progress: 1 },
    ])('exposes collapse progress to slot content at the $name', ({ scrollOffset, progress }) => {
        expect.hasAssertions();
        const screen = renderSubject(scrollOffset);
        const probe = screen.getByTestId('progress-probe', { includeHiddenElements: true });
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- ReactTestInstance props are untyped; only the style prop is read
        const probeStyle = (probe.props as { style: { opacity: number } }).style;

        expect(probeStyle.opacity).toBeCloseTo(progress);
    });

    it('requires a header ancestor', () => {
        expect.hasAssertions();

        expect(() => render(<ProgressProbe />)).toThrow(
            'useCollapsibleHeaderProgress requires a CollapsibleHeader ancestor'
        );
    });
});
