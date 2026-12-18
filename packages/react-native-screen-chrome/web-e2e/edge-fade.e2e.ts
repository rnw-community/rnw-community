import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';

const HARNESS_URL = pathToFileURL(join(__dirname, '..', 'node_modules', '.cache', 'web-e2e', 'index.html')).href;
const BAND_HEIGHT = 76;
const SCREEN_HEIGHT = 600;
const EDGE_STRIP_HEIGHT = 12;
const BLUR_RADIUS = 18;
const MINIMUM_BLUR_LAYERS = 3;
const GRATING_LOW_PERIOD = 24;
const GRATING_HIGH_PERIOD = 6;
const GRATING_AMPLITUDE = 100;
const GRATING_GUARD = 4;
const GRATING_WIDTH = 400;
const COMPOUNDING_EXPONENT = (GRATING_LOW_PERIOD / GRATING_HIGH_PERIOD) ** 2;
const COMPOUNDING_LEAK_MAX = 0.15;
const DOUBLE_EXPOSURE_LEAK_MIN = 0.4;
const REDUCED_TRANSPARENCY_FEATURE = 'prefers-reduced-transparency';
const MAX_ROW_STEP = 0.15;
const STRIPES_LEFT = 200;

type Position = 'top' | 'bottom';

interface LayerStyle {
    readonly top: number;
    readonly height: number;
    readonly backdropFilter: string;
    readonly maskImage: string;
    readonly backgroundImage: string;
    readonly opacity: string;
}

const readBand = async (page: Page, position: Position) =>
    page.evaluate(testID => {
        const band = document.querySelector<HTMLElement>(`[data-testid="${testID}"]`);

        if (band === null) {
            throw new Error(`${testID} is not rendered`);
        }

        const { top, height } = band.getBoundingClientRect();
        const layers = [...band.children].map(child => {
            const style = getComputedStyle(child);
            const rect = child.getBoundingClientRect();

            return {
                top: rect.top,
                height: rect.height,
                backdropFilter: style.backdropFilter,
                maskImage: style.maskImage,
                backgroundImage: style.backgroundImage,
                opacity: style.opacity,
            };
        });
        const backdropRootAncestors: string[] = [];

        for (let ancestor: HTMLElement | null = band; ancestor !== null; ancestor = ancestor.parentElement) {
            const style = getComputedStyle(ancestor);

            if (style.opacity !== '1' || style.filter !== 'none' || style.maskImage !== 'none') {
                backdropRootAncestors.push(ancestor.tagName);
            }
        }

        return { top, height, layers, backdropRootAncestors };
    }, `${position}-fade`);

const readRowContrast = async (page: Page, left: number): Promise<number[]> => {
    const screenshot = await page.screenshot();

    return page.evaluate(
        async ({ dataUrl, cssLeft, cssHeight }) => {
            const image = new Image();

            image.src = dataUrl;
            await image.decode();

            const canvas = document.createElement('canvas');

            canvas.width = image.width;
            canvas.height = image.height;

            const context = canvas.getContext('2d');

            if (context === null) {
                throw new Error('2d canvas is unavailable');
            }

            context.drawImage(image, 0, 0);

            const { data, width, height } = context.getImageData(0, 0, image.width, image.height);
            const scale = height / cssHeight;
            const firstColumn = Math.round(cssLeft * scale) + 1;

            return Array.from({ length: cssHeight }, (_, cssRow) => {
                let energy = 0;

                for (let row = Math.round(cssRow * scale); row < Math.round((cssRow + 1) * scale); row++) {
                    for (let column = firstColumn; column < width; column++) {
                        const index = (row * width + column) * 4;

                        energy += Math.abs(data[index] - data[index - 4]);
                    }
                }

                return energy / (width - firstColumn) / scale;
            });
        },
        { dataUrl: `data:image/png;base64,${screenshot.toString('base64')}`, cssLeft: left, cssHeight: SCREEN_HEIGHT }
    );
};

const readGratingContrast = async (page: Page): Promise<{ readonly low: number[]; readonly high: number[] }> => {
    const screenshot = await page.screenshot();

    return page.evaluate(
        async ({ dataUrl, cssHeight, split, guard }) => {
            const image = new Image();

            image.src = dataUrl;
            await image.decode();

            const canvas = document.createElement('canvas');

            canvas.width = image.width;
            canvas.height = image.height;

            const context = canvas.getContext('2d');

            if (context === null) {
                throw new Error('2d canvas is unavailable');
            }

            context.drawImage(image, 0, 0);

            const { data, width, height } = context.getImageData(0, 0, image.width, image.height);
            const scale = height / cssHeight;
            const deviation = (row: number, from: number, to: number): number => {
                let sum = 0;
                let squares = 0;

                for (let column = from; column < to; column++) {
                    const value = data[(row * width + column) * 4 + 1];

                    sum += value;
                    squares += value * value;
                }

                const average = sum / (to - from);

                return Math.sqrt(Math.max(0, squares / (to - from) - average * average));
            };
            const lowRange = [0, Math.round((split - guard) * scale)] as const;
            const highRange = [Math.round((split + guard) * scale), width] as const;
            const referenceRow = Math.round((cssHeight / 2) * scale);
            const lowReference = deviation(referenceRow, ...lowRange);
            const highReference = deviation(referenceRow, ...highRange);
            const rows = Array.from({ length: cssHeight }, (_, cssRow) => Math.floor((cssRow + 0.5) * scale));

            return {
                low: rows.map(row => deviation(row, ...lowRange) / lowReference),
                high: rows.map(row => deviation(row, ...highRange) / highReference),
            };
        },
        {
            dataUrl: `data:image/png;base64,${screenshot.toString('base64')}`,
            cssHeight: SCREEN_HEIGHT,
            split: GRATING_WIDTH / 2,
            guard: GRATING_GUARD,
        }
    );
};

const installSineGratings = async (page: Page, isDoubleExposureControl = false): Promise<void> => {
    await page.evaluate(
        ({ lowPeriod, highPeriod, amplitude, width, height, bandHeight, radius, isControl }) => {
            const screen = document.querySelector('[data-testid="screen"]');

            if (screen === null) {
                throw new Error('the harness screen is not rendered');
            }

            const canvas = document.createElement('canvas');

            canvas.width = width;
            canvas.height = 1;

            const context = canvas.getContext('2d');

            if (context === null) {
                throw new Error('2d canvas is unavailable');
            }

            const pixels = context.createImageData(width, 1);

            for (let column = 0; column < width; column++) {
                const isHigh = column >= width / 2;
                const period = isHigh ? highPeriod : lowPeriod;
                const level = Math.round(
                    128 + amplitude * Math.sin((2 * Math.PI * (column - (isHigh ? width / 2 : 0))) / period)
                );

                pixels.data.set([level, level, level, 255], column * 4);
            }

            context.putImageData(pixels, 0, 0);
            canvas.style.cssText = `position:absolute;left:0;top:0;width:${width}px;height:${height}px;image-rendering:pixelated`;
            screen.insertBefore(canvas, screen.firstChild);

            for (const child of screen.children) {
                const testID = child.getAttribute('data-testid');

                if (child instanceof HTMLElement && child !== canvas && testID !== 'top-fade' && testID !== 'bottom-fade') {
                    child.style.display = 'none';
                }
            }

            for (const [testID, side, direction] of [
                ['top-fade', 'top', 'to bottom'],
                ['bottom-fade', 'bottom', 'to top'],
            ]) {
                const band = document.querySelector<HTMLElement>(`[data-testid="${testID}"]`);

                if (band === null) {
                    continue;
                }

                if (isControl) {
                    const ghost = document.createElement('div');
                    const mask = `linear-gradient(${direction}, #000 0%, transparent 100%)`;

                    ghost.style.cssText = `position:absolute;left:0;right:0;${side}:0;height:${bandHeight}px;backdrop-filter:blur(${radius}px);-webkit-backdrop-filter:blur(${radius}px);mask-image:${mask};-webkit-mask-image:${mask}`;
                    screen.append(ghost);
                    band.style.display = 'none';
                } else if (band.lastElementChild instanceof HTMLElement) {
                    band.lastElementChild.style.display = 'none';
                }
            }
        },
        {
            lowPeriod: GRATING_LOW_PERIOD,
            highPeriod: GRATING_HIGH_PERIOD,
            amplitude: GRATING_AMPLITUDE,
            width: GRATING_WIDTH,
            height: SCREEN_HEIGHT,
            bandHeight: BAND_HEIGHT,
            radius: BLUR_RADIUS,
            isControl: isDoubleExposureControl,
        }
    );
};

const parseBlurRadius = (backdropFilter: string): number =>
    Number(/blur\((?<radius>[\d.]+)px\)/u.exec(backdropFilter)?.groups?.radius);

const readEdgeSharpness = async (page: Page, rowStart: number): Promise<number> =>
    (await readRowContrast(page, 0))
        .slice(rowStart, rowStart + EDGE_STRIP_HEIGHT)
        .reduce((sum, contrast) => sum + contrast, 0) / EDGE_STRIP_HEIGHT;

const setScrollY = async (page: Page, offset: number): Promise<void> => {
    await page.evaluate(value => window.setEdgeFadeScrollY?.(value), offset);
};

const getBlurLayers = (layers: readonly LayerStyle[]): LayerStyle[] =>
    layers.filter(layer => layer.backdropFilter !== 'none');

test.beforeEach(async ({ page }) => {
    await page.goto(HARNESS_URL);
    await expect(page.getByTestId('top-fade')).toBeAttached();
});

for (const position of ['top', 'bottom'] as const) {
    test.describe(`${position} edge fade`, () => {
        test('sits at its screen edge with the web band height', async ({ page }) => {
            const band = await readBand(page, position);

            expect(band.height).toBe(BAND_HEIGHT);
            expect(band.top).toBe(position === 'top' ? 0 : SCREEN_HEIGHT - BAND_HEIGHT);
        });

        test('compounds a geometric cascade of blur layers whose radii grow toward the edge', async ({ page }) => {
            const blurLayers = getBlurLayers((await readBand(page, position)).layers);
            const radii = blurLayers.map(layer => parseBlurRadius(layer.backdropFilter));

            expect(blurLayers.length).toBeGreaterThanOrEqual(MINIMUM_BLUR_LAYERS);
            expect(radii).toStrictEqual([...radii].sort((first, second) => first - second));
            expect(new Set(radii).size).toBe(radii.length);
            expect(Math.hypot(...radii)).toBeCloseTo(BLUR_RADIUS, 1);
            expect(blurLayers.map(layer => layer.backdropFilter.includes('saturate(1.08)'))).toStrictEqual(
                blurLayers.map((_, index) => index === 0)
            );
            expect(blurLayers.every(layer => layer.maskImage.startsWith('linear-gradient('))).toBe(true);
            expect(blurLayers.every(layer => Number.isInteger(layer.height))).toBe(true);
        });

        test('ramps the blur in from the plateau without a hard edge', async ({ page }) => {
            await setScrollY(page, 80);

            const band = await readBand(page, position);
            const contrast = await readRowContrast(page, STRIPES_LEFT);
            const baseline = contrast[SCREEN_HEIGHT / 2];
            const bandRows = contrast.slice(Math.max(band.top, 0), band.top + band.height);
            const inwardRows = position === 'top' ? bandRows : [...bandRows].reverse();
            const rowSteps = inwardRows.slice(1).map((row, index) => row - inwardRows[index]);

            expect(inwardRows[0]).toBeLessThan(baseline * 0.1);
            expect(inwardRows[inwardRows.length - 1]).toBeGreaterThan(baseline * 0.95);
            expect(Math.min(...rowSteps)).toBeGreaterThan(-baseline * 0.1);
            expect(Math.max(...rowSteps)).toBeLessThan(baseline * MAX_ROW_STEP);
        });

        test('paints the wash above the blurs, solid at the edge and transparent inward', async ({ page }) => {
            const { layers } = await readBand(page, position);
            const wash = layers[layers.length - 1];

            expect(layers).toHaveLength(getBlurLayers(layers).length + 1);
            expect(layers.slice(0, -1).every(layer => layer.backdropFilter !== 'none')).toBe(true);
            expect(wash.backdropFilter).toBe('none');
            expect(wash.backgroundImage).toBe('linear-gradient(rgb(255, 255, 255) 0%, rgb(255, 255, 255) 100%)');
        });

        test('resolves the rendered CSS variable to an opaque wash color', async ({ page }) => {
            const { layers } = await readBand(page, position);

            expect(layers.at(-1)?.backgroundImage).toBe('linear-gradient(rgb(255, 255, 255) 0%, rgb(255, 255, 255) 100%)');
        });

        test('keeps every ancestor free of opacity, filter, and mask so the blurs sample the page', async ({ page }) => {
            await setScrollY(page, 40);

            expect((await readBand(page, position)).backdropRootAncestors).toStrictEqual([]);
        });
    });
}

test('blurs the content under the top edge relative to the same content outside the band', async ({ page }) => {
    const edgeSharpness = await readEdgeSharpness(page, 0);
    const contentSharpness = await readEdgeSharpness(page, 288);

    expect(contentSharpness).toBeGreaterThan(0);
    expect(edgeSharpness).toBeLessThan(contentSharpness * 0.25);
});

test('fades the scroll-animated bottom layers with the scroll offset while the container stays opaque', async ({ page }) => {
    const bottomEdgeRow = SCREEN_HEIGHT - EDGE_STRIP_HEIGHT;
    const contentSharpness = await readEdgeSharpness(page, 288);

    for (const [offset, opacity] of [
        [0, '0'],
        [40, '0.5'],
        [80, '1'],
    ] as const) {
        await setScrollY(page, offset);

        await expect
            .poll(async () => [...new Set((await readBand(page, 'bottom')).layers.map(layer => layer.opacity))])
            .toStrictEqual([opacity]);
    }

    expect(await readEdgeSharpness(page, bottomEdgeRow)).toBeLessThan(contentSharpness * 0.25);

    await setScrollY(page, 0);
    await expect.poll(async () => (await readBand(page, 'bottom')).layers[0].opacity).toBe('0');

    expect(await readEdgeSharpness(page, bottomEdgeRow)).toBeGreaterThan(contentSharpness * 0.5);
    expect([...new Set((await readBand(page, 'top')).layers.map(layer => layer.opacity))]).toStrictEqual(['1']);
});

const readCompoundingLeaks = async (page: Page, position: Position, isDoubleExposureControl: boolean) => {
    await setScrollY(page, 80);
    await installSineGratings(page, isDoubleExposureControl);

    const { low, high } = await readGratingContrast(page);
    const edgeFirst = (values: readonly number[]) =>
        position === 'top' ? values.slice(0, BAND_HEIGHT) : values.slice(SCREEN_HEIGHT - BAND_HEIGHT).reverse();
    const lowRamp = edgeFirst(low);
    const highRamp = edgeFirst(high);

    return {
        lowRamp,
        leak: Math.max(...lowRamp.map((contrast, row) => highRamp[row] - contrast ** COMPOUNDING_EXPONENT)),
    };
};

for (const position of ['top', 'bottom'] as const) {
    test(`compounds the ${position} blur cascade without double-exposing fine detail over the coarse blur`, async ({
        page,
    }) => {
        const { lowRamp, leak } = await readCompoundingLeaks(page, position, false);

        expect(lowRamp[0]).toBeLessThan(0.1);
        expect(lowRamp[lowRamp.length - 1]).toBeGreaterThan(0.9);
        expect(lowRamp.some(contrast => contrast > 0.25 && contrast < 0.85)).toBe(true);
        expect(leak).toBeLessThanOrEqual(COMPOUNDING_LEAK_MAX);
    });

    test(`measures the alpha-masked double exposure of a single ${position} blur as a leak`, async ({ page }) => {
        const { leak } = await readCompoundingLeaks(page, position, true);

        expect(leak).toBeGreaterThan(DOUBLE_EXPOSURE_LEAK_MIN);
    });
}

test('replaces the blur cascade with the opaque fallback scrim under Reduce Transparency', async ({ page }) => {
    const session = await page.context().newCDPSession(page);

    await session.send('Emulation.setEmulatedMedia', {
        features: [{ name: REDUCED_TRANSPARENCY_FEATURE, value: 'reduce' }],
    });

    for (const position of ['top', 'bottom'] as const) {
        await expect.poll(async () => getBlurLayers((await readBand(page, position)).layers)).toHaveLength(0);

        const { layers } = await readBand(page, position);

        expect(layers).toHaveLength(1);
        expect(layers[0].backdropFilter).toBe('none');
        expect(layers[0].backgroundImage).toContain('rgba(255, 255, 255, 0.92)');
    }

    await session.send('Emulation.setEmulatedMedia', {
        features: [{ name: REDUCED_TRANSPARENCY_FEATURE, value: 'no-preference' }],
    });

    await expect
        .poll(async () => getBlurLayers((await readBand(page, 'top')).layers).length)
        .toBeGreaterThanOrEqual(MINIMUM_BLUR_LAYERS);
});
