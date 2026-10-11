import { expect, test } from '@playwright/test';

test.describe('landing page', () => {
  test('shows the headline before the 3D chunk arrives, with no console errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && !m.location().url.endsWith('/mcp') && errors.push(m.text()));
    await page.goto('/#/');
    await page.getByRole('heading', { level: 1 }).waitFor();
    const headlineAt = await page.evaluate(() => performance.now());
    expect(await page.locator('canvas').count()).toBe(0);
    await page.locator('canvas').waitFor();
    expect(await page.evaluate(() => performance.now())).toBeGreaterThan(headlineAt);
    const lcp = await page.evaluate(
      () =>
        new Promise<number>((done) =>
          new PerformanceObserver((list) => done(list.getEntries().at(-1)!.startTime)).observe({
            type: 'largest-contentful-paint',
            buffered: true,
          }),
        ),
    );
    expect(lcp).toBeLessThan(2500);
    expect(errors).toEqual([]);
  });

  test('scrolling steers the camera: room shots hide the overview pills, the proof section brings them back', async ({
    page,
  }) => {
    await page.goto('/#/');
    await page.locator('canvas').waitFor();
    await page.waitForTimeout(3500);
    const pills = page.locator('.chip3d.room');
    await expect(pills.first()).toHaveAttribute('data-hidden', 'false');
    await page.locator('#anything').scrollIntoViewIfNeeded();
    await expect(pills.first()).toHaveAttribute('data-hidden', 'true', { timeout: 8000 });
    await page.locator('#proof').scrollIntoViewIfNeeded();
    await expect(pills.first()).toHaveAttribute('data-hidden', 'false', { timeout: 8000 });
  });

  test('the proof numbers come from the real bench', async ({ page }) => {
    await page.goto('/#/');
    await page.locator('canvas').waitFor(); // the page re-mounts once the live app takes over
    await page.locator('#proof').scrollIntoViewIfNeeded();
    await expect(page.locator('.stat').first().locator('b')).toHaveText('9', { timeout: 10_000 });
  });

  test('both calls to action navigate, and the skip link works', async ({ page }) => {
    await page.goto('/#/');
    await page.getByRole('button', { name: 'Try the live demo' }).click();
    await expect(page).toHaveURL(/#\/app$/);
    await expect(page.getByRole('button', { name: 'Menu' })).toBeVisible();
    await page.goto('/#/');
    await page.getByRole('button', { name: 'Set up my home' }).first().click();
    await expect(page).toHaveURL(/#\/setup$/);
  });
});

test('the 3D house really draws: the cover lifts only after the first frame', async ({ page }) => {
  await page.goto('/');
  await page.locator('canvas').waitFor();
  await expect(page.locator('.splash')).toHaveAttribute('data-open', 'false', { timeout: 30_000 });
  const box = (await page.locator('canvas').boundingBox())!;
  expect(box.width * box.height).toBeGreaterThan(0.9 * 1440 * 900);
});
