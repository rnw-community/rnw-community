import type { ScreenChromeColorSetInterface } from '../../../interface/screen-chrome-color-set.interface';
import type { EdgeFadePosition } from '../../edge-fade-position.type';

const PERCENT = 100;

const toPercent = (fraction: number): string => `${Number((fraction * PERCENT).toFixed(4))}%`;

export const buildBackgroundImage = (
    colorSet: ScreenChromeColorSetInterface,
    position: EdgeFadePosition,
    plateau = 0
): string => {
    if (plateau <= 0) {
        return position === 'top'
            ? `linear-gradient(to bottom, ${colorSet.solid} 0%, ${colorSet.wash} 100%)`
            : `linear-gradient(to bottom, ${colorSet.wash} 0%, ${colorSet.solid} 100%)`;
    }

    return position === 'top'
        ? `linear-gradient(to bottom, ${colorSet.solid} 0%, ${colorSet.solid} ${toPercent(plateau)}, ${colorSet.wash} 100%)`
        : `linear-gradient(to bottom, ${colorSet.wash} 0%, ${colorSet.solid} ${toPercent(1 - plateau)}, ${colorSet.solid} 100%)`;
};
