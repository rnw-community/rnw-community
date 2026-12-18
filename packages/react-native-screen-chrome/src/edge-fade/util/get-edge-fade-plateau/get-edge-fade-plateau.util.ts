const MINIMUM_RAMP_HEIGHT = 24;
const MINIMUM_RAMP_RADII = 2;

export const getEdgeFadePlateau = (bandHeight: number, inset: number, radius: number): number => {
    if (bandHeight <= 0) {
        return 0;
    }

    const minimumRamp = Math.max(MINIMUM_RAMP_HEIGHT, MINIMUM_RAMP_RADII * radius);
    const maxPlateauHeight = Math.max(0, bandHeight - minimumRamp);
    const plateauHeight = Math.max(0, Math.min(maxPlateauHeight, inset));

    return plateauHeight / bandHeight;
};
