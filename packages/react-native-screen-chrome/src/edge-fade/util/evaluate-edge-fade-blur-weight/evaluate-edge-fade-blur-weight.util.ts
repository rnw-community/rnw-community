const SIGMA_FLOOR = 0.25;
const HEAD = 0.25;

export const evaluateEdgeFadeBlurWeight = (progress: number, radius: number): number => {
    const clamped = Math.max(0, Math.min(1, progress));
    const eased = (clamped < HEAD ? (clamped * clamped) / (2 * HEAD) : clamped - HEAD / 2) / (1 - HEAD / 2);

    return Math.exp(-Math.log(Math.max(radius / SIGMA_FLOOR, 1)) * eased);
};
