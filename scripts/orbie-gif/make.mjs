// Renders scene.html frame by frame and encodes assets/orbie.gif (3:2, under 5 MB). Run: node scripts/orbie-gif/make.mjs
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const FRAMES = 60;
const LOOP_MS = 3000;
const FPS = FRAMES / (LOOP_MS / 1000);
const tmp = '/tmp/orbie-frames';
const out = here('../../assets/orbie.gif');

const font = pathToFileURL(here('../../node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2')).href;
const html = readFileSync(here('./scene.html'), 'utf8').replace('FONT', font);

rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
mkdirSync(here('../../assets'), { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 600 }, deviceScaleFactor: 2 });
await page.setContent(html, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
// Every animation is paused and set to the same moment, so the frames are exact and the loop is seamless.
for (let i = 0; i < FRAMES; i++) {
  const t = (i / FRAMES) * LOOP_MS;
  await page.evaluate((ms) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = ms; }), t);
  await page.screenshot({ path: `${tmp}/f${String(i).padStart(3, '0')}.png` });
}
await browser.close();

const filters = `scale=900:600:flags=lanczos,split[a][b];[a]palettegen=max_colors=192:stats_mode=full[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`;
execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', String(FPS), '-i', `${tmp}/f%03d.png`, '-filter_complex', filters, '-loop', '0', out]);
console.log(`${out}: ${(statSync(out).size / 1e6).toFixed(2)} MB, ${FRAMES} frames at ${FPS} fps`);
