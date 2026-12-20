import { describe, expect, it } from 'vitest';

import { resolveScreenChromeColorScheme } from './resolve-screen-chrome-color-scheme.util';

import type { ScreenChromeColorSchemePreference } from '../../type/screen-chrome-color-scheme-preference.type';
import type { ScreenChromeColorScheme } from '../../type/screen-chrome-color-scheme.type';
import type { ColorSchemeName } from 'react-native';

// oxlint-disable-next-line typescript/no-unsafe-type-assertion, slop/no-chained-type-assertions -- 'unspecified' is a runtime value React Native can report that its ColorSchemeName type omits
const UNSPECIFIED_COLOR_SCHEME = 'unspecified' as string as ColorSchemeName;

describe('resolveScreenChromeColorScheme', () => {
    it.each<[ScreenChromeColorSchemePreference, ColorSchemeName | null | undefined, ScreenChromeColorScheme]>([
        ['light', 'dark', 'light'],
        ['dark', 'light', 'dark'],
        ['system', 'dark', 'dark'],
        ['system', 'light', 'light'],
        ['system', UNSPECIFIED_COLOR_SCHEME, 'light'],
        ['system', null, 'light'],
        ['system', void 0, 'light'],
    ])('resolves preference %s with system scheme %s to %s', (preference, systemColorScheme, expected) => {
        expect.hasAssertions();

        expect(resolveScreenChromeColorScheme(preference, systemColorScheme)).toBe(expected);
    });
});
