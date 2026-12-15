const SMOOTHSTEP_A = 3;
const SMOOTHSTEP_B = 2;
const PERCEPTUAL_DECAY_K = 3.2;
const PERCEPTUAL_DECAY_FLOOR = Math.exp(-PERCEPTUAL_DECAY_K);
const PERCEPTUAL_DECAY_SPAN = 1 - PERCEPTUAL_DECAY_FLOOR;

export const evaluateEdgeFadeBlurWeight = (progress: number): number => {
    const clamped = Math.max(0, Math.min(1, progress));
    const smooth = clamped * clamped * (SMOOTHSTEP_A - SMOOTHSTEP_B * clamped);

    return (Math.exp(-PERCEPTUAL_DECAY_K * smooth) - PERCEPTUAL_DECAY_FLOOR) / PERCEPTUAL_DECAY_SPAN;
};
