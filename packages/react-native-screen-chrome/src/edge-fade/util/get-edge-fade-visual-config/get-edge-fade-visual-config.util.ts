import { isDefined } from '@rnw-community/shared';

import type { ScreenChromeConfigInterface } from '../../../interface/screen-chrome-config.interface';

export const getEdgeFadeVisualConfig = (
    config: ScreenChromeConfigInterface,
    isReducedTransparency: boolean
): ScreenChromeConfigInterface =>
    isReducedTransparency && isDefined(config.fallbackColors) ? { ...config, colors: config.fallbackColors } : config;
