import type { ScreenChromeColorSetInterface } from './screen-chrome-color-set.interface';
import type { EdgeFadePosition } from '../edge-fade/edge-fade-position.type';
import type { ScreenChromeMaskStopInterface } from '../edge-fade/screen-chrome-mask-stop.interface';
import type { ScreenChromeColorScheme } from '../type/screen-chrome-color-scheme.type';

/**
 * Configures screen chrome geometry, colors, fade masks, scroll throttling, and collapse thresholds.
 * @see https://github.com/rnw-community/rnw-community/tree/master/packages/react-native-screen-chrome#screenchromeconfiginterface
 */
export interface ScreenChromeConfigInterface {
    readonly headerHeight: number;
    /**
     * Collapsed `CollapsibleHeader` content height below the safe area, positive and not greater than `headerHeight`.
     * @defaultValue `headerHeight`
     */
    readonly collapsedHeaderHeight?: number;
    readonly topFadeHeight: number;
    readonly bottomFadeHeight: number;
    readonly headerBackdropHeight: number;
    readonly intensity: number;
    readonly maxBlurIntensity: number;
    readonly collapseStart: number;
    readonly smallTitleStart: number;
    readonly largeTitleEnd: number;
    readonly collapseEnd: number;
    readonly scrollEventThrottle: number;
    readonly snapToCollapse: boolean;
    readonly colors: Readonly<Record<ScreenChromeColorScheme, ScreenChromeColorSetInterface>>;
    /**
     * Scrim colors used when live blur is unavailable (Android below API 31) or disabled by Reduce Transparency.
     * @defaultValue light `rgba(255,255,255,0.92)` / `rgba(255,255,255,0.18)`, dark `rgba(0,0,0,0.88)` / `rgba(0,0,0,0.16)`
     */
    readonly fallbackColors?: Readonly<Record<ScreenChromeColorScheme, ScreenChromeColorSetInterface>>;
    readonly maskStops: Readonly<Record<EdgeFadePosition, Readonly<Record<number, ScreenChromeMaskStopInterface>>>>;
}
