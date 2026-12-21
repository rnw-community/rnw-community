const SIGMA_FLOOR = 0.25;
const HEAD = 0.25;
const HEAD_HALF = HEAD / 2;

export const evaluateEdgeFadeBlurWeight = (progress: number, radius: number): number => {
    const clamped = Math.max(0, Math.min(1, progress));
    const eased = (clamped < HEAD ? (clamped * clamped) / (2 * HEAD) : clamped - HEAD_HALF) / (1 - HEAD_HALF);

    return Math.exp(-Math.log(Math.max(radius / SIGMA_FLOOR, 1)) * eased);
};
