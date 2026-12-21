import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { PNG } from 'pngjs';

import {
    checkBackgroundMetadata,
    checkBlurOnlyCapture,
    checkCompactCaptureDir,
    checkDoubleExposureLeak,
    checkRestCapture,
    checkScrolledCapture,
    checkTemporalCaptureDir,
    checkTemporalFrames,
} from './edge-fade-metrics.mjs';

const SCALE = 3;
const WIDTH = 402 * SCALE;
const HEIGHT = 874 * SCALE;
const TOP_INSET = 62 * SCALE;
const BOTTOM_INSET = 34 * SCALE;
const CHROME = 32 * SCALE;
const BAND = 128 * SCALE;
const COMPACT_BAND = 56 * SCALE;
const COMPACT_RAMP_POINTS = 24;
const RADIUS = 20 * SCALE;
const SIGMA_FLOOR = 0.25 * SCALE;
const HANDOFF_SIGMA = Math.min(1 * SCALE, RADIUS / 2);
const RAMP_HEAD = 0.25;
const PATTERN_WIDTH = WIDTH - 12 * SCALE;
const HIGH_STRIPE = 3 * SCALE;
const LOW_STRIPE = 12 * SCALE;
const SPLIT_COLUMN = PATTERN_WIDTH / 2;
const RULER_WIDTH = 6;
const WASH = 0.42;
const SCREEN_BACKGROUND = [16, 16, 16];
const TEMPORAL_SCALE_DOWN = 6;
const TEMPORAL_WITNESS_CONTENT_OFFSET = 430;
const patternLevel = x => {
    const isHigh = x >= SPLIT_COLUMN;
    const stripe = isHigh ? HIGH_STRIPE : LOW_STRIPE;
    const local = isHigh ? x - SPLIT_COLUMN : x;

    return Math.floor(local / stripe) % 2 === 0 ? 224 : 16;
};

const reference = (topInset = TOP_INSET, bottomInset = BOTTOM_INSET, bandHeight = BAND) => {
    const image = new PNG({ width: WIDTH, height: HEIGHT });

    for (let y = 0; y < HEIGHT; y++) {
        for (let x = 0; x < WIDTH; x++) {
            const index = (y * WIDTH + x) * 4;
            const level = x < PATTERN_WIDTH ? patternLevel(x) : 16;

            image.data.set([level, level, level, 255], index);
        }
    }

    const ruler = (from, to, color) => {
        for (let y = from; y < to; y++) {
            for (let x = WIDTH - 6 * SCALE; x < WIDTH; x++) {
                image.data.set([...color, 255], (y * WIDTH + x) * 4);
            }
        }
    };

    ruler(0, topInset + CHROME, [255, 0, 255]);
    ruler(topInset + CHROME, topInset + bandHeight, [0, 255, 255]);
    ruler(HEIGHT - bottomInset - bandHeight, HEIGHT - bottomInset - CHROME, [0, 255, 255]);
    ruler(HEIGHT - bottomInset - CHROME, HEIGHT, [255, 0, 255]);

    return image;
};

const SIGMA_QUANTUM = 0.05;
const GAUSSIAN_REACH = 4;
const ERF_P = 0.3275911;
const ERF_COEFFICIENTS = [0.254829592, -0.284496736, 1.421413741, -1.453152027, 1.061405429];
const PATTERN_RUNS = (() => {
    const runs = [];
    const level = index =>
        patternLevel(index < 0 ? -index - 1 : index >= PATTERN_WIDTH ? 2 * PATTERN_WIDTH - index - 1 : index);

    for (let x = -PATTERN_WIDTH; x < 2 * PATTERN_WIDTH; x++) {
        const last = runs.at(-1);

        if (last !== undefined && last.level === level(x)) {
            last.end = x + 1;
        } else {
            runs.push({ start: x, end: x + 1, level: level(x) });
        }
    }

    return runs;
})();
const BLURRED_ROWS = new Map();

const erf = value => {
    const t = 1 / (1 + ERF_P * Math.abs(value));
    const polynomial = ERF_COEFFICIENTS.reduce((sum, coefficient, index) => sum + coefficient * t ** (index + 1), 0);
    const magnitude = 1 - polynomial * Math.exp(-value * value);

    return value < 0 ? -magnitude : magnitude;
};

const gaussianCdf = (value, sigma) => 0.5 * (1 + erf(value / (sigma * Math.SQRT2)));

const blurredPatternRow = sigma => {
    const key = Math.round(sigma / SIGMA_QUANTUM);

    if (!BLURRED_ROWS.has(key)) {
        const effective = key * SIGMA_QUANTUM;
        const row = new Float64Array(PATTERN_WIDTH);

        if (effective < SIGMA_QUANTUM) {
            for (let x = 0; x < PATTERN_WIDTH; x++) {
                row[x] = patternLevel(x);
            }
        } else {
            let first = 0;

            for (let x = 0; x < PATTERN_WIDTH; x++) {
                const center = x + 0.5;
                let sum = 0;

                while (PATTERN_RUNS[first].end < center - GAUSSIAN_REACH * effective) {
                    first++;
                }

                for (
                    let run = first;
                    run < PATTERN_RUNS.length && PATTERN_RUNS[run].start < center + GAUSSIAN_REACH * effective;
                    run++
                ) {
                    const { start, end, level } = PATTERN_RUNS[run];

                    sum += level * (gaussianCdf(end - center, effective) - gaussianCdf(start - center, effective));
                }

                row[x] = sum;
            }
        }

        BLURRED_ROWS.set(key, row);
    }

    return BLURRED_ROWS.get(key);
};

const smootherstep = progress => progress ** 3 * (progress * (progress * 6 - 15) + 10);
const smoothstep = progress => progress ** 2 * (3 - 2 * progress);
const easedRamp = progress =>
    (progress < RAMP_HEAD ? (progress * progress) / (2 * RAMP_HEAD) : progress - RAMP_HEAD / 2) / (1 - RAMP_HEAD / 2);
const geometricBlurWeight = progress => Math.exp(-Math.log(Math.max(RADIUS / SIGMA_FLOOR, 1)) * easedRamp(progress));
const subFloorHandoff = sigma => {
    if (sigma >= HANDOFF_SIGMA) {
        return 1;
    }
    const floorSigma = Math.min(SIGMA_FLOOR, HANDOFF_SIGMA / 2);

    return smoothstep(Math.max(0, Math.min(1, (sigma - floorSigma) / (HANDOFF_SIGMA - floorSigma))));
};

const goodWash = progress => WASH * (1 - smootherstep(progress));
const gaussianRadius = progress => RADIUS * geometricBlurWeight(progress);

const band = ({
    radius = gaussianRadius,
    chromeRadius,
    wash = goodWash,
    plateau,
    bandHeight = BAND,
    paintHeight = bandHeight,
    blurMask,
} = {}) => {
    const source = reference(TOP_INSET, BOTTOM_INSET, bandHeight);
    const capture = reference(TOP_INSET, BOTTOM_INSET, bandHeight);
    const paint = (y, depth, inset) => {
        const bandRows = inset + paintHeight;
        const resolvedPlateau = plateau ?? inset / bandRows;
        const progress = Math.max(0, (depth + inset) / bandRows - resolvedPlateau) / (1 - resolvedPlateau);
        const rampProgress = Math.min(1, progress);
        const alpha = wash(rampProgress);
        const sigma = depth < CHROME && chromeRadius !== undefined ? chromeRadius : radius(rampProgress);
        const blurOpacity = blurMask ? blurMask(rampProgress) : subFloorHandoff(sigma);
        const blurred = blurredPatternRow(sigma);

        for (let x = 0; x < PATTERN_WIDTH; x++) {
            for (let channel = 0; channel < 3; channel++) {
                const index = (y * source.width + x) * 4 + channel;

                capture.data[index] =
                    (source.data[index] * (1 - blurOpacity) + blurred[x] * blurOpacity) * (1 - alpha) +
                    SCREEN_BACKGROUND[channel] * alpha;
            }
        }
    };

    for (let depth = 0; depth < TOP_INSET + paintHeight; depth++) {
        paint(depth, depth - TOP_INSET, TOP_INSET);
        paint(HEIGHT - 1 - depth, depth - BOTTOM_INSET, BOTTOM_INSET);
    }

    return { capture, reference: source };
};

const doubleExposureBand = options =>
    band({ ...options, radius: () => RADIUS, blurMask: progress => 1 - smoothstep(progress) });

const opaqueWashOnly = (topInset, bottomInset) => {
    const source = reference(topInset * SCALE, bottomInset * SCALE);
    const capture = new PNG({ width: WIDTH, height: HEIGHT });
    source.data.copy(capture.data);
    const stops = [
        [0, 1],
        [0.25, 143 / 255],
        [0.5, 64 / 255],
        [0.75, 15 / 255],
        [1, 0],
    ];

    for (let row = 0; row < HEIGHT; row++) {
        const depth =
            row < (topInset + BAND / SCALE) * SCALE
                ? row / ((topInset + BAND / SCALE) * SCALE)
                : row >= HEIGHT - (bottomInset + BAND / SCALE) * SCALE
                  ? (HEIGHT - 1 - row) / ((bottomInset + BAND / SCALE) * SCALE)
                  : 1;
        const stop = Math.min(3, Math.floor(depth * 4));
        const [fromDepth, fromAlpha] = stops[stop];
        const [toDepth, toAlpha] = stops[stop + 1];
        const alpha = fromAlpha + ((toAlpha - fromAlpha) * (depth - fromDepth)) / (toDepth - fromDepth);

        for (let x = 0; x < PATTERN_WIDTH; x++) {
            for (let channel = 0; channel < 3; channel++) {
                const index = (row * WIDTH + x) * 4 + channel;

                capture.data[index] = source.data[index] * (1 - alpha) + SCREEN_BACKGROUND[channel] * alpha;
            }
        }
    }

    return { capture, reference: source };
};

const EDGE_BACKGROUND_SHARE = 0.95;

const fitBackgroundEdges = image => {
    const edgeRamp = 10 * SCALE;
    const blendRow = (row, depth) => {
        const backgroundShare = EDGE_BACKGROUND_SHARE * (1 - Math.min(1, depth / edgeRamp));

        for (let x = 0; x < WIDTH - RULER_WIDTH * SCALE; x++) {
            for (let channel = 0; channel < 3; channel++) {
                const index = (row * WIDTH + x) * 4 + channel;

                image.data[index] = image.data[index] * (1 - backgroundShare) + SCREEN_BACKGROUND[channel] * backgroundShare;
            }
        }
    };

    for (let depth = 0; depth < edgeRamp; depth++) {
        blendRow(depth, depth);
        blendRow(HEIGHT - 1 - depth, depth);
    }

    return image;
};

const temporalFrame = (source, luminanceShift) => {
    const image = new PNG({ width: source.width, height: source.height });
    source.data.copy(image.data);
    const scale = source.width / WIDTH;
    const topEnd = Math.round((TOP_INSET + BAND) * scale);
    const bottomStart = Math.round((HEIGHT - BOTTOM_INSET - BAND) * scale);
    const patternWidth = Math.round(PATTERN_WIDTH * scale);

    for (let y = 0; y < topEnd; y++) {
        for (let x = 0; x < patternWidth; x++) {
            for (let channel = 0; channel < 3; channel++) {
                const index = (y * source.width + x) * 4 + channel;

                image.data[index] = Math.min(255, image.data[index] + luminanceShift);
            }
        }
    }

    for (let y = bottomStart; y < source.height; y++) {
        for (let x = 0; x < patternWidth; x++) {
            for (let channel = 0; channel < 3; channel++) {
                const index = (y * source.width + x) * 4 + channel;

                image.data[index] = Math.min(255, image.data[index] + luminanceShift);
            }
        }
    }

    return image;
};

const temporalScaled = capture => {
    const image = new PNG({
        width: capture.width / TEMPORAL_SCALE_DOWN,
        height: capture.height / TEMPORAL_SCALE_DOWN,
    });

    for (let y = 0; y < image.height; y++) {
        for (let x = 0; x < image.width; x++) {
            const source = (y * TEMPORAL_SCALE_DOWN * capture.width + x * TEMPORAL_SCALE_DOWN) * 4;

            image.data.set(capture.data.subarray(source, source + 4), (y * image.width + x) * 4);
        }
    }

    return image;
};

const temporalBase = () => temporalScaled(band().capture);

const temporalFlatBackground = background => {
    const source = reference();

    for (let y = 0; y < source.height; y++) {
        for (let x = 0; x < PATTERN_WIDTH; x++) {
            const index = (y * source.width + x) * 4;

            source.data[index] = background[0];
            source.data[index + 1] = background[1];
            source.data[index + 2] = background[2];
            source.data[index + 3] = 255;
        }
    }

    const image = new PNG({
        width: source.width / TEMPORAL_SCALE_DOWN,
        height: source.height / TEMPORAL_SCALE_DOWN,
    });

    for (let y = 0; y < image.height; y++) {
        for (let x = 0; x < image.width; x++) {
            const sourceIndex = (y * TEMPORAL_SCALE_DOWN * source.width + x * TEMPORAL_SCALE_DOWN) * 4;

            image.data.set(source.data.subarray(sourceIndex, sourceIndex + 4), (y * image.width + x) * 4);
        }
    }

    return image;
};

const temporalCaptureAt = (source, offset) => {
    const image = new PNG({ width: source.width, height: source.height });
    source.data.copy(image.data);
    const left = 9;
    const top = Math.round((temporalWitnessTopPoints(offset) * SCALE) / TEMPORAL_SCALE_DOWN);
    const size = Math.round((18 * SCALE) / TEMPORAL_SCALE_DOWN);

    for (let y = top; y < top + size; y++) {
        for (let x = left; x < left + size; x++) {
            image.data.set([0, 255, 0, 255], (y * image.width + x) * 4);
        }
    }

    return image;
};

const withSystemPill = source => {
    const image = new PNG({ width: source.width, height: source.height });
    source.data.copy(image.data);
    const scale = source.width / WIDTH;
    const topSafeAreaRows = Math.round(TOP_INSET * scale);
    const pillLeft = Math.round(source.width * 0.34);
    const pillRight = Math.round(source.width * 0.66);

    for (let y = Math.round(topSafeAreaRows * 0.2); y < Math.round(topSafeAreaRows * 0.8); y++) {
        for (let x = pillLeft; x < pillRight; x++) {
            image.data.set([0, 0, 0, 255], (y * image.width + x) * 4);
        }
    }

    return image;
};

const withHomeIndicator = source => {
    const image = new PNG({ width: source.width, height: source.height });
    source.data.copy(image.data);
    const scale = source.width / (WIDTH / SCALE);
    const patternWidth = Math.round(PATTERN_WIDTH * (source.width / WIDTH));
    const indicatorLeft = Math.round(patternWidth * 0.34);
    const indicatorRight = Math.round(patternWidth * 0.66);
    const indicatorTop = Math.round(source.height - 9 * scale);
    const indicatorBottom = Math.round(source.height - 4 * scale);

    for (let y = indicatorTop; y < indicatorBottom; y++) {
        for (let x = indicatorLeft; x < indicatorRight; x++) {
            image.data.set([206, 206, 206, 255], (y * source.width + x) * 4);
        }
    }

    return image;
};

const temporalWitnessTopPoints = offset => TEMPORAL_WITNESS_CONTENT_OFFSET - offset;

const compactCaptureDir = wash => {
    const captureDir = mkdtempSync(join(tmpdir(), 'screen-chrome-compact-'));
    const { capture, reference: original } = band({ bandHeight: COMPACT_BAND, wash });
    const { capture: blurOnly } = band({ bandHeight: COMPACT_BAND, wash: () => 0 });

    for (const [name, image] of [
        ['compact-dark-dark-reference', original],
        ['compact-dark-dark-scrolled', capture],
        ['compact-dark-dark-blur-only', blurOnly],
    ]) {
        writeFileSync(join(captureDir, `${name}.png`), PNG.sync.write(image));
    }

    return captureDir;
};

const temporalSequence = (source, count) =>
    Array.from({ length: count }, (_, index) => temporalCaptureAt(source, (200 * index) / Math.max(1, count - 1)));

const temporalSequenceBetween = (source, count, startOffset, endOffset) =>
    Array.from({ length: count }, (_, index) =>
        temporalCaptureAt(source, startOffset + ((endOffset - startOffset) * index) / Math.max(1, count - 1))
    );

const fadedTemporalSequence = (source, count) => {
    const sharp = temporalScaled(reference());

    return Array.from({ length: count }, (_, index) => {
        const offset = (200 * index) / Math.max(1, count - 1);
        const opacity = Math.max(0, 1 - offset / 80);
        const frame = new PNG({ width: source.width, height: source.height });
        sharp.data.copy(frame.data);

        for (let y = 0; y < source.height; y++) {
            const isInBand =
                y < Math.round((TOP_INSET + BAND) / TEMPORAL_SCALE_DOWN) ||
                y >= Math.round((HEIGHT - BOTTOM_INSET - BAND) / TEMPORAL_SCALE_DOWN);

            if (!isInBand) {
                continue;
            }

            for (let x = 0; x < Math.round(PATTERN_WIDTH / TEMPORAL_SCALE_DOWN); x++) {
                const pixel = (y * source.width + x) * 4;

                for (let channel = 0; channel < 3; channel++) {
                    frame.data[pixel + channel] =
                        sharp.data[pixel + channel] * (1 - opacity) + source.data[pixel + channel] * opacity;
                }
            }
        }

        return temporalCaptureAt(frame, offset);
    });
};

const meanPreservingDetailFlash = source => {
    const image = new PNG({ width: source.width, height: source.height });
    source.data.copy(image.data);

    for (const [from, to] of [
        [49, 93],
        [380, 428],
    ]) {
        for (let y = from; y < to; y++) {
            for (let x = 24; x < image.width - 8; x += 2) {
                for (let channel = 0; channel < 3; channel++) {
                    const first = (y * image.width + x) * 4 + channel;
                    const second = first + 4;
                    const sum = image.data[first] + image.data[second];
                    image.data[first] = Math.min(255, sum);
                    image.data[second] = sum - image.data[first];
                }
            }
        }
    }

    return image;
};

const slowBackgroundReversal = (rate = 0.2, peak = 60) => {
    const image = reference();
    const reversal = index => Math.max(0, Math.min(index, peak) - Math.max(0, index - peak) * rate);
    const setRow = (row, distance) => {
        const value = Math.min(255, SCREEN_BACKGROUND[0] + distance);

        for (let x = 0; x < PATTERN_WIDTH; x++) {
            image.data.set([value, value, value, 255], (row * WIDTH + x) * 4);
        }
    };

    for (let row = 0; row < TOP_INSET + BAND; row++) {
        setRow(row, reversal(row));
        setRow(HEIGHT - 1 - row, reversal(row));
    }

    return image;
};

const restoreSharpChromeRow = (capture, original) => {
    const sharpRow = TOP_INSET + 8 * SCALE;

    for (let row = sharpRow; row < sharpRow + SCALE; row++) {
        for (let x = 0; x < PATTERN_WIDTH; x++) {
            capture.data.set(
                original.data.subarray((row * WIDTH + x) * 4, (row * WIDTH + x) * 4 + 4),
                (row * WIDTH + x) * 4
            );
        }
    }
};

describe('edge-fade harness metrics', () => {
    it('passes a true progressive Gaussian blur on every check', () => {
        const { capture, reference: original } = band();
        const { capture: blurOnly } = band({ wash: () => 0 });

        assert.deepEqual(checkScrolledCapture(capture, original), []);
        assert.deepEqual(checkScrolledCapture(capture, original, SCREEN_BACKGROUND), []);
        assert.deepEqual(checkBlurOnlyCapture(blurOnly, original), []);
        assert.deepEqual(checkDoubleExposureLeak(blurOnly, original), []);
        assert.deepEqual(checkRestCapture(original, original), []);
    });

    it('rejects alpha-masked double exposure of sharp content over a blur on the M1 leak check', () => {
        const { capture: blurOnly, reference: original } = doubleExposureBand({ wash: () => 0 });
        const { capture: washed } = doubleExposureBand();
        const failures = checkBlurOnlyCapture(blurOnly, original).join('\n');

        assert.deepEqual(checkScrolledCapture(blurOnly, original), []);
        assert.deepEqual(checkScrolledCapture(washed, original, SCREEN_BACKGROUND), []);
        assert.match(failures, /top: the 6pt detail exceeds the Gaussian bound by 0\.\d+ mid-ramp/u);
        assert.match(failures, /bottom: the 6pt detail exceeds the Gaussian bound by 0\.\d+ mid-ramp/u);
        assert.match(checkDoubleExposureLeak(blurOnly, original).join('\n'), /double-exposed over the blur/u);
    });

    it('keeps the leak check silent when the capture and reference sizes differ', () => {
        assert.deepEqual(checkDoubleExposureLeak(new PNG({ width: WIDTH + 1, height: HEIGHT }), reference()), []);
    });

    it('ignores a system home indicator inside the bottom safe area on the M1 leak check', () => {
        const { capture, reference: original } = band({ wash: () => 0 });
        const pillFrom = Math.round(PATTERN_WIDTH * 0.35);
        const pillTo = Math.round(PATTERN_WIDTH * 0.65);

        for (let row = HEIGHT - BOTTOM_INSET + 4 * SCALE; row < HEIGHT - 4 * SCALE; row++) {
            for (let x = pillFrom; x < pillTo; x++) {
                capture.data.set([255, 255, 255, 255], (row * WIDTH + x) * 4);
            }
        }

        assert.deepEqual(checkDoubleExposureLeak(capture, original), []);
    });

    it('rejects sharp 6pt detail in a single chrome row that the zone averages hide', () => {
        const { capture, reference: original } = band();
        restoreSharpChromeRow(capture, original);

        assert.match(
            checkScrolledCapture(capture, original, SCREEN_BACKGROUND).join('\n'),
            /top: chrome zone keeps \d\.\d+ of the 6pt detail in its worst row/u
        );
    });

    it('still enforces the chrome fine detail check on a full band whose ramp is slightly taller than nominal', () => {
        const { capture, reference: original } = band({ bandHeight: BAND + 1 });
        restoreSharpChromeRow(capture, original);

        assert.match(
            checkScrolledCapture(capture, original, SCREEN_BACKGROUND).join('\n'),
            /top: chrome zone keeps \d\.\d+ of the 6pt detail in its worst row/u
        );
    });

    it('rejects a hard blur edge that holds the full radius and then drops to sharp', () => {
        const { capture, reference: original } = band({ radius: progress => (progress < 0.3 ? RADIUS : 0) });

        assert.match(checkScrolledCapture(capture, original).join('\n'), /visible blur edge|compressed blur transition/u);
    });

    it('measures compact blur independently when the wash attenuates stripe contrast', () => {
        const captureDir = compactCaptureDir(goodWash);

        try {
            const washed = PNG.sync.read(readFileSync(join(captureDir, 'compact-dark-dark-scrolled.png')));
            const blurOnly = PNG.sync.read(readFileSync(join(captureDir, 'compact-dark-dark-blur-only.png')));
            const firstRampRow = TOP_INSET + CHROME;
            const rowContrast = image => {
                let contrast = 0;

                for (let x = 0; x < PATTERN_WIDTH - 1; x++) {
                    for (let channel = 0; channel < 3; channel++) {
                        const pixel = (firstRampRow * image.width + x) * 4 + channel;
                        contrast += Math.abs(image.data[pixel] - image.data[pixel + 4]);
                    }
                }

                return contrast;
            };

            assert.ok(rowContrast(washed) < rowContrast(blurOnly));
            assert.deepEqual(checkCompactCaptureDir(captureDir), []);
        } finally {
            rmSync(captureDir, { recursive: true });
        }
    });

    it('rejects a compact band whose wash finishes before the blur transition', () => {
        const captureDir = compactCaptureDir(progress => (progress < 0.5 ? WASH : 0));

        try {
            assert.match(checkCompactCaptureDir(captureDir).join('\n'), /wash and blur ramp differ/u);
        } finally {
            rmSync(captureDir, { recursive: true });
        }
    });

    it('accepts a translucent physical edge that keeps the blurred content visible', () => {
        const { capture, reference: original } = band();

        assert.deepEqual(checkScrolledCapture(capture, original, SCREEN_BACKGROUND), []);
    });

    it('rejects an opaque chrome plateau that hides the blurred content', () => {
        const { capture, reference: original } = band({ wash: progress => (progress < 0.4 ? 1 : (1 - progress) ** 2) });
        const failures = checkScrolledCapture(capture, original, SCREEN_BACKGROUND).join('\n');

        assert.match(failures, /top: chrome zone shows only 0\.\d+ of the content, the wash hides it/u);
        assert.match(failures, /bottom: chrome zone shows only 0\.\d+ of the content, the wash hides it/u);
    });

    it('rejects a translucent chrome plateau whose content stays sharp', () => {
        const { capture, reference: original } = band({ chromeRadius: 0 });

        assert.match(checkScrolledCapture(capture, original, SCREEN_BACKGROUND).join('\n'), /the blur is missing/u);
    });

    it('reports when the declared background metadata disagrees with the reference pixels', () => {
        assert.match(
            checkBackgroundMetadata(reference(), [255, 255, 255], SCALE).join('\n'),
            /background metadata declares 255,255,255 but the reference shows/u
        );
    });

    it('checks the physical last row of the bottom edge', () => {
        const { capture, reference: original } = band();
        fitBackgroundEdges(capture);

        for (let y = HEIGHT - 9 * SCALE; y < HEIGHT - 4 * SCALE; y++) {
            for (let x = Math.round(PATTERN_WIDTH * 0.34); x < PATTERN_WIDTH * 0.66; x++) {
                capture.data.set([128, 128, 128, 255], (y * WIDTH + x) * 4);
            }
        }

        assert.deepEqual(checkScrolledCapture(capture, original, SCREEN_BACKGROUND), []);

        for (let x = 0; x < PATTERN_WIDTH; x++) {
            capture.data.set([255, 255, 255, 255], ((HEIGHT - 1) * WIDTH + x) * 4);
        }

        assert.match(
            checkScrolledCapture(capture, original, SCREEN_BACKGROUND).join('\n'),
            /bottom: the physical edge row stands out/u
        );
    });

    it('accepts an edge that converges to the known screen background', () => {
        const { capture, reference: original } = band();

        assert.deepEqual(checkScrolledCapture(fitBackgroundEdges(capture), original, SCREEN_BACKGROUND), []);
    });

    it('accepts a home indicator artifact inside the bottom safe area', () => {
        const { capture, reference: original } = band();
        fitBackgroundEdges(capture);

        for (let y = HEIGHT - 9 * SCALE; y < HEIGHT - 4 * SCALE; y++) {
            for (let x = Math.round(PATTERN_WIDTH * 0.34); x < PATTERN_WIDTH * 0.66; x++) {
                capture.data.set([128, 128, 128, 255], (y * WIDTH + x) * 4);
            }
        }

        assert.deepEqual(checkScrolledCapture(capture, original, SCREEN_BACKGROUND), []);
    });

    it('keeps the full-width background check active above the bottom safe area', () => {
        const { capture, reference: original } = band();
        fitBackgroundEdges(capture);

        for (let y = HEIGHT - 9 * SCALE; y < HEIGHT - 4 * SCALE; y++) {
            for (let x = Math.round(PATTERN_WIDTH * 0.34); x < PATTERN_WIDTH * 0.66; x++) {
                capture.data.set([128, 128, 128, 255], (y * WIDTH + x) * 4);
            }
        }

        const rampTop = HEIGHT - BOTTOM_INSET - CHROME;

        for (let y = rampTop - 40 * SCALE; y < rampTop - 20 * SCALE; y++) {
            for (let x = Math.round(PATTERN_WIDTH * 0.2); x < PATTERN_WIDTH * 0.8; x++) {
                capture.data.set([255, 255, 255, 255], (y * WIDTH + x) * 4);
            }
        }

        assert.match(
            checkScrolledCapture(capture, original, SCREEN_BACKGROUND).join('\n'),
            /bottom background delta reverses/u
        );
    });

    it('requires blur in the independent wash-free control capture', () => {
        const source = reference();
        const unblurred = reference();

        assert.match(checkBlurOnlyCapture(unblurred, source).join('\n'), /blur is missing/u);
    });

    it('rejects wash-only captures at zero and 24-point insets', () => {
        for (const [topInset, bottomInset] of [
            [0, 0],
            [0, 24],
            [24, 24],
        ]) {
            const { capture, reference: original } = opaqueWashOnly(topInset, bottomInset);

            const failures = checkScrolledCapture(capture, original, SCREEN_BACKGROUND);

            assert.ok(failures.some(failure => failure.includes('the wash hides it')));
            assert.match(checkBlurOnlyCapture(original, original).join('\n'), /blur is missing/u);
        }
    });

    it('rejects a sharp unblurred physical last row', () => {
        const { capture, reference: original } = band();
        fitBackgroundEdges(capture);

        for (let x = 0; x < PATTERN_WIDTH; x++) {
            const value = patternLevel(x) === 224 ? 0 : 255;

            capture.data.set([value, value, value, 255], ((HEIGHT - 1) * WIDTH + x) * 4);
        }

        const failures = checkScrolledCapture(capture, original, SCREEN_BACKGROUND);

        assert.ok(failures.some(failure => /bottom physical edge keeps .* the blur is missing/u.test(failure)));
    });

    it('rejects an opaque slab on the physical last row', () => {
        const { capture, reference: original } = band();
        fitBackgroundEdges(capture);

        for (let x = 0; x < PATTERN_WIDTH; x++) {
            capture.data.set([...SCREEN_BACKGROUND, 255], ((HEIGHT - 1) * WIDTH + x) * 4);
        }

        const failures = checkScrolledCapture(capture, original, SCREEN_BACKGROUND);

        assert.ok(failures.some(failure => /bottom physical edge keeps no content/u.test(failure)));
    });

    it('rejects a bottom ramp blur edge while a home indicator is present in the safe area', () => {
        const { capture, reference: original } = band({ radius: progress => (progress < 0.5 ? RADIUS : 0) });
        fitBackgroundEdges(capture);

        for (let y = HEIGHT - 9 * SCALE; y < HEIGHT - 4 * SCALE; y++) {
            for (let x = Math.round(PATTERN_WIDTH * 0.34); x < PATTERN_WIDTH * 0.66; x++) {
                capture.data.set([128, 128, 128, 255], (y * WIDTH + x) * 4);
            }
        }

        const failures = checkScrolledCapture(capture, original, SCREEN_BACKGROUND);

        assert.ok(
            failures.some(
                failure => failure.startsWith('bottom:') && /visible blur edge|compressed blur transition/u.test(failure)
            )
        );
    });

    it('tolerates a background-distance dip that is small against the visible content range', () => {
        const failures = checkScrolledCapture(slowBackgroundReversal(0.02, 200), reference(), SCREEN_BACKGROUND);

        assert.ok(!failures.some(failure => /background delta reverses/u.test(failure)));
    });

    it('rejects a slow background-distance reversal that never exceeds the adjacent-row limit', () => {
        const capture = slowBackgroundReversal();
        const original = reference();

        assert.match(checkScrolledCapture(capture, original, SCREEN_BACKGROUND).join('\n'), /background delta reverses/u);
    });

    it('requires enough frames and elapsed recording time', () => {
        const source = temporalBase();
        const still = temporalCaptureAt(source, 200);

        assert.match(checkTemporalFrames([still, still, still], undefined, 5).join('\n'), /requires at least 60 frames/u);
        assert.match(checkTemporalFrames(temporalSequence(source, 60), undefined, 0.25).join('\n'), /lasted only/u);
    });

    it('requires measured scroll-witness movement instead of accepting a still recording', () => {
        const source = temporalBase();
        const still = temporalCaptureAt(source, 200);
        const frames = Array.from({ length: 60 }, () => still);

        assert.match(checkTemporalFrames(frames, undefined, 5).join('\n'), /scroll witness moved only/u);
    });

    it('keeps the scrolling witness visible between both band ROIs on iOS and Android', () => {
        for (const [platform, viewport] of [
            ['iOS', { height: 874, topInset: 62, bottomInset: 34 }],
            ['Android', { height: 640, topInset: 24, bottomInset: 24 }],
        ]) {
            for (const offset of [0, 200]) {
                const witnessTop = temporalWitnessTopPoints(offset);

                assert.ok(witnessTop > viewport.topInset + BAND / SCALE, `${platform} witness clears the top band`);
                assert.ok(
                    witnessTop + 18 < viewport.height - viewport.bottomInset - BAND / SCALE,
                    `${platform} witness clears the bottom band`
                );
            }

            assert.equal(temporalWitnessTopPoints(0) - temporalWitnessTopPoints(200), 200);
        }
    });

    it('accepts smooth luminance changes during an actual traversal', () => {
        const source = temporalBase();
        const frames = temporalSequence(source, 61).map((frame, index) => temporalFrame(frame, index / 3));

        assert.deepEqual(checkTemporalFrames(frames, undefined, 5), []);
    });

    it('rejects a smooth full-band fade across the actual 0–80 point backdrop thresholds', () => {
        const source = temporalBase();

        assert.match(
            checkTemporalFrames(fadedTemporalSequence(source, 61), undefined, 5).join('\n'),
            /changes by .* across scroll offsets 0–80/u
        );
    });

    it('requires recorded frames on both sides of the 0–80 point backdrop thresholds', () => {
        const source = temporalBase();

        assert.match(
            checkTemporalFrames(temporalSequenceBetween(source, 61, 100, 300), undefined, 5).join('\n'),
            /does not cover both sides of scroll offsets 0–80/u
        );
    });

    it('ignores system and home indicators in safe-area profiles while keeping physical-edge checks', () => {
        const source = temporalFlatBackground([255, 255, 255]);
        const frames = temporalSequence(source, 61).map(frame => withHomeIndicator(withSystemPill(frame)));

        assert.deepEqual(checkTemporalFrames(frames, [255, 255, 255], 5), []);

        const brokenTopEdge = frames.map(frame => {
            const image = new PNG({ width: frame.width, height: frame.height });
            frame.data.copy(image.data);

            for (let x = 0; x < image.width - 5; x++) {
                image.data.set([80, 80, 80, 255], x * 4);
            }

            return image;
        });

        assert.match(checkTemporalFrames(brokenTopEdge, [255, 255, 255], 5).join('\n'), /top background delta reverses/u);

        const brokenBottomEdge = frames.map(frame => {
            const image = new PNG({ width: frame.width, height: frame.height });
            frame.data.copy(image.data);

            for (let x = 0; x < image.width - 5; x++) {
                image.data.set([80, 80, 80, 255], ((image.height - 1) * image.width + x) * 4);
            }

            return image;
        });

        assert.match(
            checkTemporalFrames(brokenBottomEdge, [255, 255, 255], 5).join('\n'),
            /bottom background delta reverses/u
        );
    });

    it('rejects an isolated temporal band luminance spike', () => {
        const source = temporalBase();
        const frames = temporalSequence(source, 61);
        frames[30] = temporalFrame(frames[30], 64);
        const failures = checkTemporalFrames(frames, undefined, 5).join('\n');

        assert.match(failures, /top temporal band luminance spike/u);
        assert.match(failures, /bottom temporal band luminance spike/u);
    });

    it('rejects a mean-preserving temporal contrast flash', () => {
        const source = temporalBase();
        const frames = temporalSequence(source, 61);
        frames[30] = meanPreservingDetailFlash(frames[30]);
        const failures = checkTemporalFrames(frames, undefined, 5).join('\n');

        assert.match(failures, /temporal band detail spike/u);
        assert.match(failures, /temporal band energy steps/u);
    });

    it('detects a one-frame 60 fps flash between the old 12 fps sample points', () => {
        const source = temporalBase();
        const frames = temporalSequence(source, 241);
        frames[122] = temporalFrame(frames[122], 64);
        const failures = checkTemporalFrames(frames, undefined, 4).join('\n');

        assert.match(failures, /top temporal band luminance spike/u);
        assert.match(failures, /bottom temporal band luminance spike/u);
    });

    it('fails when native temporal artifacts are missing', () => {
        assert.match(
            checkTemporalCaptureDir('/missing/edge-fade/temporal').join('\n'),
            /temporal capture artifacts are missing/u
        );
    });

    it('rejects rest and scrolled captures with different dimensions', () => {
        const original = reference();
        const capture = new PNG({ width: WIDTH + 1, height: HEIGHT + 1 });

        for (const check of [checkRestCapture, checkScrolledCapture]) {
            assert.match(check(capture, original).join('\n'), /size differs/u);
        }
    });

    it('fails a blur that never renders, as inside a MaskedView on iOS', () => {
        const { capture, reference: original } = band({ radius: () => 0, chromeRadius: 0 });

        assert.match(checkScrolledCapture(capture, original).join('\n'), /blur is missing/u);
    });

    it('fails the four stepped blur slices', () => {
        const slices = progress => (RADIUS / 2 ** Math.min(3, Math.floor(progress * 4))) * (progress < 1 ? 1 : 0);
        const { capture, reference: original } = band({ radius: slices });

        assert.match(checkScrolledCapture(capture, original).join('\n'), /visible blur edge|still blurred/u);
    });

    it('fails a half-band plateau that compresses the ramp to the slope measured on iOS', () => {
        const { capture, reference: original } = band({ plateau: 0.7 });

        assert.match(checkScrolledCapture(capture, original).join('\n'), /visible blur edge|compressed blur transition/u);
    });

    it('rejects a smooth but compressed transition below the adjacent-row energy limit', () => {
        const { capture, reference: original } = band({ plateau: 0.6 });

        assert.match(checkScrolledCapture(capture, original).join('\n'), /compressed blur transition/u);
    });

    it('rejects a one-row sharp-to-blurred step', () => {
        const { capture, reference: original } = band({ radius: progress => (progress < 0.8 ? RADIUS : 0) });

        assert.match(checkScrolledCapture(capture, original).join('\n'), /visible blur edge|compressed blur transition/u);
    });

    it('fails an opaque tint slab', () => {
        const { capture, reference: original } = band({ wash: () => 1 });

        assert.match(checkScrolledCapture(capture, original).join('\n'), /wash does not fade out/u);
    });

    it('fails a wash that ends in a hard edge', () => {
        const { capture, reference: original } = band({ wash: progress => (progress < 1 ? WASH / 2 : 0) });

        assert.match(checkScrolledCapture(capture, original).join('\n'), /does not fade out/u);
    });

    it('fails a blur visible at rest even when the row mean stays unchanged', () => {
        const { capture, reference: original } = band({ wash: () => 0 });

        assert.match(checkRestCapture(capture, original).join('\n'), /visible at rest/u);
    });

    it('ignores system chrome in the safe areas at rest: the home indicator and status bar come and go', () => {
        const original = reference();
        const capture = reference();
        const paint = (rows, level) => {
            for (const y of rows) {
                for (let x = WIDTH / 3; x < (WIDTH * 2) / 3; x++) {
                    capture.data.set([level, level, level, 255], (y * WIDTH + x) * 4);
                }
            }
        };

        paint(
            Array.from({ length: 5 * SCALE }, (_, row) => HEIGHT - 13 * SCALE + row),
            120
        );
        paint(
            Array.from({ length: 17 * SCALE }, (_, row) => 21 * SCALE + row),
            255
        );

        assert.deepEqual(checkRestCapture(capture, original), []);
    });

    it('fails a band that is visible at rest', () => {
        const { capture, reference: original } = band();

        assert.match(checkRestCapture(capture, original).join('\n'), /visible at rest/u);
    });
});
