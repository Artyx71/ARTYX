import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const [origin, output] = process.argv.slice(2);
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
    executablePath: process.env.WS_UNKNOWN_CHROMIUM || '/usr/bin/chromium',
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
try {
    const reports = [];
    for (const [view, width, height] of [['desktop', 1280, 720], ['portrait', 390, 844]]) {
        const page = await browser.newPage({ viewport: { width, height } });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
        await page.goto(`${origin}/art/weight-of-silence/unknown/preview.html`);
        await page.waitForFunction(() => typeof window.renderVoid === 'function', undefined, { timeout: 5000 });
        const frames = [];
        for (const time of [92, 97, 103, 112, 118, 124, 130, 138, 145, 151, 158, 161, 164, 165, 166]) {
            const current = await page.evaluate(time => {
                const base = window.renderVoid(time, 'base');
                const basePng = window.sampleVoid();
                const foreground = window.renderVoid(time);
                return { ...foreground, additionalCalls: foreground.calls - base.calls,
                    additionalTriangles: foreground.triangles - base.triangles,
                    equalsBase: window.sampleVoid() === basePng };
            }, time);
            assert.ok(current.additionalCalls <= 1);
            if ([92, 164, 165, 166].includes(time)) assert.ok(current.equalsBase);
            if ([118, 145, 158].includes(time)) assert.ok(!current.equalsBase);
            await page.locator('canvas').screenshot({ path: resolve(output, `${view}-${String(time).padStart(3, '0')}.png`) });
            frames.push({ time, ...current });
        }
        const motion = await page.evaluate(() => window.measureVoid());
        assert.ok(motion.highestY < motion.waterLevelM, JSON.stringify(motion));
        assert.ok(motion.nearestVertexMeters > 30, JSON.stringify(motion));
        const probes = await page.evaluate(() => {
            window.renderVoid(145);
            const start = window.sampleVoid();
            window.renderVoid(165);
            window.renderVoid(118);
            window.renderVoid(145);
            const deterministic = start === window.sampleVoid();
            window.renderVoid(145, 'occluded-base');
            const occluded = window.sampleVoid();
            window.renderVoid(145, 'occluded');
            const depthOcclusion = occluded === window.sampleVoid();
            const remainingGeometries = window.disposeVoid();
            return { deterministic, depthOcclusion, remainingGeometries };
        });
        assert.ok(probes.deterministic && probes.depthOcclusion && probes.remainingGeometries === 2);
        assert.deepEqual(errors, []);
        reports.push({ view, width, height, motion, probes, frames });
        await page.close();
    }
    await writeFile(resolve(output, 'render-report.json'), JSON.stringify(reports, null, 2) + '\n');
} finally {
    await browser.close();
}
