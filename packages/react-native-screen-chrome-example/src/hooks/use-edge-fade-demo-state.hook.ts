import { useState } from 'react';

import { useEdgeFadeScroll } from '../component/use-edge-fade-scroll';

import type { ScreenChromeColorScheme } from '@rnw-community/react-native-screen-chrome';

const SCHEMES: readonly ScreenChromeColorScheme[] = ['dark', 'light'];
const VIVID_BACKGROUND_RGB = { red: 10, green: 132, blue: 255 };
const BACKGROUNDS = [
    {
        name: 'dark',
        base: '#101010',
        rgb: [16, 16, 16],
        solid: 'rgba(16,16,16,0.4)',
        wash: 'rgba(16,16,16,0.08)',
        stripe: '#E0E0E0',
    },
    {
        name: 'light',
        base: '#FFFFFF',
        rgb: [255, 255, 255],
        solid: 'rgba(255,255,255,0.4)',
        wash: 'rgba(255,255,255,0.08)',
        stripe: '#202020',
    },
    {
        name: 'vivid',
        base: '#0A84FF',
        rgb: [VIVID_BACKGROUND_RGB.red, VIVID_BACKGROUND_RGB.green, VIVID_BACKGROUND_RGB.blue],
        solid: 'rgba(10,132,255,0.4)',
        wash: 'rgba(10,132,255,0.08)',
        stripe: '#FF2D55',
    },
] as const;
const STATES = ['reference', 'rest', 'scrolled', 'blur-only'] as const;
const BAND_HEIGHT = 128;
const COMPACT_BAND_HEIGHT = 56;

const next = <T>(values: readonly T[], value: T): T => values[(values.indexOf(value) + 1) % values.length];

export const useEdgeFadeDemoState = () => {
    const [scheme, setScheme] = useState<ScreenChromeColorScheme>('dark');
    const [background, setBackground] = useState<(typeof BACKGROUNDS)[number]>(BACKGROUNDS[0]);
    const [state, setState] = useState<(typeof STATES)[number]>('reference');
    const [isCompact, setIsCompact] = useState(false);
    const scroll = useEdgeFadeScroll(state, state === 'scrolled' || state === 'blur-only');
    const advanceState = (): void => {
        scroll.resetTemporalScroll();
        setState(next(STATES, state));
    };
    const prepareTemporal = (): void => {
        setState('scrolled');
        scroll.prepareTemporalScroll();
    };
    const toggleScheme = (): void => void setScheme(next(SCHEMES, scheme));
    const cycleBackground = (): void => void setBackground(next(BACKGROUNDS, background));
    const toggleCompact = (): void => {
        setIsCompact(value => !value);
    };

    return {
        ...scroll,
        scheme,
        background,
        state,
        isCompact,
        bandHeight: isCompact ? COMPACT_BAND_HEIGHT : BAND_HEIGHT,
        advanceState,
        prepareTemporal,
        toggleScheme,
        cycleBackground,
        toggleCompact,
    };
};
