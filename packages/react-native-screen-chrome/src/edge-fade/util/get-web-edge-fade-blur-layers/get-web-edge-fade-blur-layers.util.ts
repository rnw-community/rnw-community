import { isDefined, isString } from '@rnw-community/shared';

import { getEdgeFadeSigmaAtDistance } from '../get-edge-fade-sigma-at-distance/get-edge-fade-sigma-at-distance.util';

import type { EdgeFadePosition } from '../../edge-fade-position.type';
import type { WebEdgeFadeStyleInterface } from '../../web-edge-fade-style.interface';

const MINIMUM_LAYER_SIGMA = 1.35;
const MAX_LAYERS = 4;
const WEBKIT_MAX_LAYERS = 1;
const LOG_SPACING_EXPONENT = 1.2;
const TRANSITION_STEPS = 12;
const SATURATION = 1.08;
const INNER_PADDING_SIGMAS = 2;
const BISECTION_STEPS = 24;
const MASK_DIRECTION = { top: 'to bottom', bottom: 'to top' } as const;
const WEBKIT_ENGINE_PATTERN = /AppleWebKit/u;
const NON_WEBKIT_ENGINE_PATTERN = /Chrome|Chromium|Edg|OPR|Android|Firefox/u;

const isWebKitEngine = (): boolean => {
    const navigatorObject: unknown = Reflect.get(globalThis, 'navigator');
    const userAgent: unknown =
        typeof navigatorObject === 'object' && isDefined(navigatorObject)
            ? Reflect.get(navigatorObject, 'userAgent')
            : void 0;

    return isString(userAgent) && WEBKIT_ENGINE_PATTERN.test(userAgent) && !NON_WEBKIT_ENGINE_PATTERN.test(userAgent);
};

const toPercent = (fraction: number): string => `${Number((fraction * 100).toFixed(4))}%`;
const toPx = (value: number): string => `${Number(value.toFixed(3))}px`;

const findDistanceForSigma = (targetSigma: number, bandHeight: number, plateau: number, radius: number): number => {
    if (targetSigma <= 0) {
        return bandHeight;
    }

    if (targetSigma >= radius) {
        return plateau * bandHeight;
    }

    let low = plateau * bandHeight;
    let high = bandHeight;

    for (let step = 0; step < BISECTION_STEPS; step += 1) {
        const mid = (low + high) / 2;

        if (getEdgeFadeSigmaAtDistance(mid, bandHeight, plateau, radius) > targetSigma) {
            low = mid;
        } else {
            high = mid;
        }
    }

    return (low + high) / 2;
};

export const getWebEdgeFadeBlurLayers = (
    position: EdgeFadePosition,
    radius: number,
    height: number,
    plateau: number
): readonly WebEdgeFadeStyleInterface[] => {
    if (radius <= 0 || height <= 0) {
        return [];
    }

    const maxLayers = isWebKitEngine() ? WEBKIT_MAX_LAYERS : MAX_LAYERS;
    const layerCount =
        radius <= MINIMUM_LAYER_SIGMA || maxLayers === 1
            ? 1
            : Math.min(maxLayers, 1 + Math.ceil(Math.log2(radius / MINIMUM_LAYER_SIGMA)));
    const startSigma = Math.min(radius, MINIMUM_LAYER_SIGMA);
    const getCumulativeSigma = (layerIndex: number): number => {
        if (layerIndex < 0) {
            return 0;
        }

        if (layerIndex === layerCount - 1) {
            return radius;
        }

        return startSigma * (radius / startSigma) ** ((layerIndex / (layerCount - 1)) ** LOG_SPACING_EXPONENT);
    };

    return Array.from({ length: layerCount }, (_, index) => {
        const cumulativeSigma = getCumulativeSigma(index);
        const previousSigma = getCumulativeSigma(index - 1);
        const incrementalSigma = Math.sqrt(cumulativeSigma ** 2 - previousSigma ** 2);
        const transitionStart = findDistanceForSigma(cumulativeSigma, height, plateau, radius);
        const transitionEnd = findDistanceForSigma(previousSigma, height, plateau, radius);
        const layerHeight =
            maxLayers === WEBKIT_MAX_LAYERS
                ? Math.max(1, Math.ceil(height))
                : Math.max(1, Math.ceil(transitionEnd + INNER_PADDING_SIGMAS * Math.min(incrementalSigma, height / 2)));
        const transitionStops = Array.from({ length: TRANSITION_STEPS + 1 }, (__, step) => {
            const distance = transitionStart + ((transitionEnd - transitionStart) * step) / TRANSITION_STEPS;
            const sigma = getEdgeFadeSigmaAtDistance(distance, height, plateau, radius);
            const weight = Math.max(0, Math.min(1, (sigma ** 2 - previousSigma ** 2) / incrementalSigma ** 2));
            const opacity = Number(weight.toFixed(4));

            return `rgba(0,0,0,${opacity}) ${toPercent(distance / layerHeight)}`;
        });
        const maskImage = `linear-gradient(${MASK_DIRECTION[position]}, ${[
            ...(transitionStart > 0 ? ['#000000 0%'] : []),
            ...transitionStops,
            `rgba(0,0,0,0) ${toPercent(transitionEnd / layerHeight)}`,
            'rgba(0,0,0,0) 100%',
        ].join(', ')})`;
        const backdropFilter =
            index === 0 ? `blur(${toPx(incrementalSigma)}) saturate(${SATURATION})` : `blur(${toPx(incrementalSigma)})`;

        return {
            [position]: 0,
            height: layerHeight,
            backdropFilter,
            WebkitBackdropFilter: backdropFilter,
            maskImage,
            WebkitMaskImage: maskImage,
        };
    });
};
