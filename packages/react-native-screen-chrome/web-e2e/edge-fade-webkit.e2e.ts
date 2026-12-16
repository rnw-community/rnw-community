import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const HARNESS_URL = pathToFileURL(join(__dirname, '..', 'node_modules', '.cache', 'web-e2e', 'index.html')).href;
const FRAME_BUDGET_MS = 3000;
const MIN_BLUR_LAYERS = 3;
const MAX_BLUR_LAYERS = 4;

test('keeps WebKit iPhone 14 2x rAF responsive with top/bottom EdgeFade and an overlapping floating backdrop bar', async ({
    page,
}) => {
    await page.goto(HARNESS_URL);
    await expect(page.getByTestId('top-fade')).toBeAttached();
    await expect(page.getByTestId('bottom-fade')).toBeAttached();

    await page.evaluate(() => {
        window.setEdgeFadeScrollY?.(80);
    });
    await expect
        .poll(async () =>
            page.evaluate(() => {
                const band = document.querySelector<HTMLElement>('[data-testid="bottom-fade"]');

                if (band === null) {
                    return [];
                }

                return [...new Set([...band.children].map(child => getComputedStyle(child).opacity))];
            })
        )
        .toStrictEqual(['1']);

    await page.evaluate(() => {
        const bar = document.createElement('div');

        bar.setAttribute('data-testid', 'floating-bottom-bar');
        bar.style.cssText =
            'position:fixed;left:20px;right:20px;bottom:20px;height:66px;backdrop-filter:saturate(1.8) blur(16px);-webkit-backdrop-filter:saturate(1.8) blur(16px);';
        document.body.append(bar);
    });

    const initialFrameMs = await page.evaluate(
        () =>
            new Promise<number>(resolve => {
                const start = performance.now();

                requestAnimationFrame(() => {
                    requestAnimationFrame(() => {
                        resolve(performance.now() - start);
                    });
                });
            })
    );

    console.log(`WebKit 2x requestAnimationFrame with floating bar: ${initialFrameMs.toFixed(1)}ms`);
    expect(initialFrameMs).toBeLessThan(FRAME_BUDGET_MS);

    const { clearFrameMs, restoreFrameMs, blurredElementCount } = await page.evaluate(async () => {
        const nextTwoFrames = (): Promise<number> =>
            new Promise(resolve => {
                const start = performance.now();

                requestAnimationFrame(() => {
                    requestAnimationFrame(() => {
                        resolve(performance.now() - start);
                    });
                });
            });
        const blurred = [...document.querySelectorAll<HTMLElement>('*')].filter(element => {
            const style = getComputedStyle(element);
            const webkitFilter = style.getPropertyValue('-webkit-backdrop-filter');

            return (
                (style.backdropFilter !== '' && style.backdropFilter !== 'none') ||
                (webkitFilter !== '' && webkitFilter !== 'none')
            );
        });
        const saved = blurred.map(element => ({
            element,
            backdropFilter: element.style.backdropFilter,
            webkitBackdropFilter: element.style.getPropertyValue('-webkit-backdrop-filter'),
        }));

        for (const { element } of saved) {
            element.style.backdropFilter = 'none';
            element.style.setProperty('-webkit-backdrop-filter', 'none');
        }

        const clearedMs = await nextTwoFrames();

        for (const { element, backdropFilter, webkitBackdropFilter } of saved) {
            element.style.backdropFilter = backdropFilter;
            element.style.setProperty('-webkit-backdrop-filter', webkitBackdropFilter);
        }

        const restoredMs = await nextTwoFrames();

        return { clearFrameMs: clearedMs, restoreFrameMs: restoredMs, blurredElementCount: blurred.length };
    });

    console.log(
        `WebKit clear/restore (${blurredElementCount} blurred elements): clear=${clearFrameMs.toFixed(1)}ms, restore=${restoreFrameMs.toFixed(1)}ms`
    );
    expect(blurredElementCount).toBeGreaterThan(0);
    expect(clearFrameMs).toBeLessThan(FRAME_BUDGET_MS);
    expect(restoreFrameMs).toBeLessThan(FRAME_BUDGET_MS);

    for (const testID of ['top-fade', 'bottom-fade'] as const) {
        const blurLayerCount = await page.evaluate(id => {
            const band = document.querySelector<HTMLElement>(`[data-testid="${id}"]`);

            if (band === null) {
                throw new Error(`${id} is not rendered`);
            }

            return [...band.children].filter(child => {
                const style = getComputedStyle(child);
                const webkitFilter = style.getPropertyValue('-webkit-backdrop-filter');

                return (
                    (style.backdropFilter !== '' && style.backdropFilter !== 'none') ||
                    (webkitFilter !== '' && webkitFilter !== 'none')
                );
            }).length;
        }, testID);

        expect(blurLayerCount).toBeGreaterThanOrEqual(MIN_BLUR_LAYERS);
        expect(blurLayerCount).toBeLessThanOrEqual(MAX_BLUR_LAYERS);
    }
});
