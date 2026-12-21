import { evaluateEdgeFadeBlurWeight } from '../evaluate-edge-fade-blur-weight/evaluate-edge-fade-blur-weight.util';

export const getEdgeFadeSigmaAtDistance = (
    distanceFromEdge: number,
    bandHeight: number,
    plateau: number,
    radius: number
): number => {
    if (bandHeight <= 0 || radius <= 0) {
        return 0;
    }

    const plateauHeight = Math.max(0, Math.min(1, plateau)) * bandHeight;
    const rampHeight = bandHeight - plateauHeight;

    if (rampHeight <= 0) {
        return distanceFromEdge < bandHeight ? radius : 0;
    }

    if (distanceFromEdge >= bandHeight) {
        return 0;
    }

    const rampProgress = (distanceFromEdge - plateauHeight) / rampHeight;

    return radius * evaluateEdgeFadeBlurWeight(rampProgress, radius);
};
