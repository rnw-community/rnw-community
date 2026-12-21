const SIGMA_FLOOR = 0.25;
const HEAD = 0.25;
const HEAD_HALF = HEAD / 2;

export const evaluateEdgeFadeBlurWeight = (progress: number, radius: number): number => {
    const clamped = Math.max(0, Math.min(1, progress));
    const eased = (clamped < HEAD ? (clamped * clamped) / (2 * HEAD) : clamped - HEAD_HALF) / (1 - HEAD_HALF);

    return radius > SIGMA_FLOOR ? Math.exp(-Math.log(radius / SIGMA_FLOOR) * eased) : 1 - eased;
};
