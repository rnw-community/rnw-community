import type { PlaygroundConfigInterface } from '../interface/playground-config.interface';

export const PLAYGROUND_BUDGIE_CONFIG: PlaygroundConfigInterface = {
    topHeight: 128,
    bottomHeight: 138,
    topChrome: 32,
    bottomChrome: 68,
    intensity: 40,
    maxBlurIntensity: 44,
    alphas: {
        light: { solid: 0.52, wash: 0.08 },
        dark: { solid: 0.56, wash: 0.1 },
    },
};
