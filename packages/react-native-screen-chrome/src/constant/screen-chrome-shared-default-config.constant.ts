import type { ScreenChromeConfigInterface } from '../interface/screen-chrome-config.interface';

/**
 * Defines platform-independent screen chrome defaults shared by native and web.
 * @see https://github.com/rnw-community/rnw-community/tree/master/packages/react-native-screen-chrome#screen_chrome_shared_default_config
 */
export const SCREEN_CHROME_SHARED_DEFAULT_CONFIG: Omit<
    ScreenChromeConfigInterface,
    'topFadeHeight' | 'bottomFadeHeight' | 'headerBackdropHeight'
> = {
    headerHeight: 64,
    intensity: 40,
    maxBlurIntensity: 44,
    collapseStart: 0,
    smallTitleStart: 40,
    largeTitleEnd: 60,
    collapseEnd: 80,
    scrollEventThrottle: 16,
    snapToCollapse: false,
    colors: {
        light: { solid: 'rgba(255,255,255,0.52)', wash: 'rgba(255,255,255,0.08)' },
        dark: { solid: 'rgba(0,0,0,0.56)', wash: 'rgba(0,0,0,0.1)' },
    },
    fallbackColors: {
        light: { solid: 'rgba(255,255,255,0.92)', wash: 'rgba(255,255,255,0.18)' },
        dark: { solid: 'rgba(0,0,0,0.88)', wash: 'rgba(0,0,0,0.16)' },
    },
    maskStops: {
        top: {
            0: { color: '#000000' },
            0.125: { color: 'rgba(0,0,0,0.984)' },
            0.25: { color: 'rgba(0,0,0,0.896)' },
            0.375: { color: 'rgba(0,0,0,0.727)' },
            0.5: { color: 'rgba(0,0,0,0.5)' },
            0.625: { color: 'rgba(0,0,0,0.273)' },
            0.75: { color: 'rgba(0,0,0,0.104)' },
            0.875: { color: 'rgba(0,0,0,0.016)' },
            1: { color: 'transparent' },
        },
        bottom: {
            0: { color: 'transparent' },
            0.125: { color: 'rgba(0,0,0,0.016)' },
            0.25: { color: 'rgba(0,0,0,0.104)' },
            0.375: { color: 'rgba(0,0,0,0.273)' },
            0.5: { color: 'rgba(0,0,0,0.5)' },
            0.625: { color: 'rgba(0,0,0,0.727)' },
            0.75: { color: 'rgba(0,0,0,0.896)' },
            0.875: { color: 'rgba(0,0,0,0.984)' },
            1: { color: '#000000' },
        },
    },
};
