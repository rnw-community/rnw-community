import { processColor } from 'react-native';

import type { EdgeFadeBandRenderPropsInterface } from '../../edge-fade-band-render-props.interface';
import type { EdgeFadePosition } from '../../edge-fade-position.type';

const BYTE = 256;
const UINT32 = 2 ** 32;
const PERCENT = 100;

const toRgba = (color: string): readonly [number, number, number, number] => {
    const processed = Number(processColor(color));
    const argb = processed < 0 ? processed + UINT32 : processed;

    return [
        Math.floor(argb / BYTE ** 2) % BYTE,
        Math.floor(argb / BYTE) % BYTE,
        argb % BYTE,
        Math.floor(argb / BYTE ** 3) / (BYTE - 1),
    ];
};

const resolveColorProgress = (location: number, position: EdgeFadePosition, plateau: number): number => {
    if (plateau <= 0 || plateau >= 1) {
        return location;
    }

    const ramp = 1 - plateau;

    if (position === 'top') {
        return Math.max(0, Math.min(1, (location - plateau) / ramp));
    }

    return Math.max(0, Math.min(1, location / ramp));
};

export const buildNativeWashImage = (
    {
        washColors,
        maskColors,
        maskLocations,
    }: Pick<EdgeFadeBandRenderPropsInterface, 'maskColors' | 'maskLocations' | 'washColors'>,
    position: EdgeFadePosition = 'top',
    plateau = 0
): string => {
    const [topColor, bottomColor] = washColors.map(toRgba);
    const toStop = (location: number, maskColor: string): string => {
        const progress = resolveColorProgress(location, position, plateau);
        const [red, green, blue, alpha] = topColor.map(
            (channel, index) => channel + (bottomColor[index] - channel) * progress
        );
        const [, , , maskAlpha] = toRgba(maskColor);

        return `rgba(${Math.round(red)},${Math.round(green)},${Math.round(blue)},${Number((alpha * maskAlpha).toFixed(3))}) ${Number((location * PERCENT).toFixed(4))}%`;
    };
    const stops = maskLocations.map((location, index) => toStop(location, maskColors[index]));

    if (maskLocations[0] > 0) {
        stops.unshift(toStop(0, maskColors[0]));
    }

    if (maskLocations[maskLocations.length - 1] < 1) {
        stops.push(toStop(1, maskColors[maskLocations.length - 1]));
    }

    return `linear-gradient(to bottom, ${stops.join(', ')})`;
};
