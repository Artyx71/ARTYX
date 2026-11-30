import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const [origin, output] = process.argv.slice(2);
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
    executablePath: process.env.WS_DESCENT_CHROMIUM || '/usr/bin/chromium',
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
try {
    const measurements = [];
    const frames = [[0, 'all'], [0, 'base'], [6, 'all'], [15, 'all'], [25, 'all'], [35, 'all'], [45, 'all']];
    if (process.env.WS_DESCENT_DIAGNOSTIC) {
        for (const second of [6, 15, 25]) frames.push([second, 'base'], [second, 'scans']);
    }
    for (const [layout, width, height] of [['desktop', 1280, 720], ['portrait', 390, 844]]) {
        const page = await browser.newPage({ viewport: { width, height } });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        page.on('response', response => { if (!response.ok()) errors.push(`${response.status()} ${response.url()}`); });
        await page.goto(`${origin}/art/weight-of-silence/descent/preview.html`);
        await page.waitForFunction(() => typeof window.renderDescent === 'function');
        for (const [time, mode] of frames) {
            const frame = await page.evaluate(([time, mode]) => window.renderDescent(time, mode), [time, mode]);
            await page.locator('canvas').screenshot({ path: resolve(output, `${layout}-${String(time).padStart(3, '0')}-${mode}.png`) });
            measurements.push({ layout, time, mode, ...frame });
        }
        if (errors.length) throw new Error(errors.join('\n'));
        await page.close();
    }
    await writeFile(resolve(output, 'preview-metrics.json'), JSON.stringify(measurements, null, 2) + '\n');
} finally {
    await browser.close();
}
