const MINIMUM_RAMP_HEIGHT = 24;
const MINIMUM_RAMP_RADII = 2;
const SMOOTHSTEP_A = 3;
const SMOOTHSTEP_B = 2;
const PERCEPTUAL_DECAY_K = 3.2;
const PERCEPTUAL_DECAY_FLOOR = Math.exp(-PERCEPTUAL_DECAY_K);
const PERCEPTUAL_DECAY_SPAN = 1 - PERCEPTUAL_DECAY_FLOOR;

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

export const evaluateEdgeFadeBlurWeight = (progress: number): number => {
    const clamped = clamp(progress, 0, 1);
    const smooth = clamped * clamped * (SMOOTHSTEP_A - SMOOTHSTEP_B * clamped);

    return (Math.exp(-PERCEPTUAL_DECAY_K * smooth) - PERCEPTUAL_DECAY_FLOOR) / PERCEPTUAL_DECAY_SPAN;
};

export const getEdgeFadePlateau = (bandHeight: number, inset: number, radius: number): number => {
    if (bandHeight <= 0) {
        return 0;
    }

    const minimumRamp = Math.max(MINIMUM_RAMP_HEIGHT, MINIMUM_RAMP_RADII * radius);
    const maxPlateauHeight = Math.max(0, bandHeight - minimumRamp);
    const plateauHeight = clamp(inset, 0, maxPlateauHeight);

    return plateauHeight / bandHeight;
};

export const getEdgeFadeSigmaAtDistance = (
    distanceFromEdge: number,
    bandHeight: number,
    plateau: number,
    radius: number
): number => {
    if (bandHeight <= 0 || radius <= 0) {
        return 0;
    }

    const plateauHeight = clamp(plateau, 0, 1) * bandHeight;
    const rampHeight = bandHeight - plateauHeight;

    if (rampHeight <= 0) {
        return distanceFromEdge < bandHeight ? radius : 0;
    }

    const rampProgress = (distanceFromEdge - plateauHeight) / rampHeight;

    return radius * evaluateEdgeFadeBlurWeight(rampProgress);
};
