import { expect, test, type Page } from '@playwright/test';

const boxes = (page: Page, selector: string) =>
  page.$$eval(selector, (els) =>
    els.map((e) => {
      const r = e.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    }),
  );
const area = (rs: { w: number; h: number }[]) => rs.reduce((n, r) => n + r.w * r.h, 0);

async function openApp(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // The MCP client opens an optional GET stream, which a stateless server answers with 405 as the spec allows.
  page.on('console', (m) => m.type() === 'error' && !m.location().url.endsWith('/mcp') && errors.push(m.text()));
  await page.goto('/#/app');
  await page.locator('canvas').waitFor();
  await page.waitForTimeout(3500); // let the fly-in settle
  return errors;
}

test.describe('calm HUD at 1440x900', () => {
  test('shows at most six HUD elements and leaves the house at least 80% visible', async ({ page }) => {
    const errors = await openApp(page);
    const hud = await boxes(page, '[data-hud]');
    expect(hud.length).toBeLessThanOrEqual(6);
    expect(1 - area(hud) / (1440 * 900)).toBeGreaterThanOrEqual(0.8);
    expect(errors).toEqual([]);
  });

  test('room pills in the overview never overlap each other or leave the screen', async ({ page }) => {
    await openApp(page);
    const pills = await boxes(page, '.chip3d.room');
    expect(pills.length).toBeGreaterThanOrEqual(5);
    for (const [i, a] of pills.entries()) {
      expect(a.x).toBeGreaterThanOrEqual(0);
      expect(a.x + a.w).toBeLessThanOrEqual(1440);
      for (const b of pills.slice(i + 1)) {
        const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        expect(overlap).toBe(false);
      }
    }
  });

  test('a receipt opens the drawer and the camera keeps the house clear of it', async ({ page }) => {
    await openApp(page);
    await page.getByLabel('Command').fill('lights off');
    await page.getByLabel('Command').press('Enter');
    const drawer = page.locator('.drawer');
    await expect(drawer).toBeVisible();
    // Measured once its slide-in has finished; it folds itself away after about eight seconds, which is by design.
    // Resting the pointer on it keeps it open (it folds after a few seconds); then let the slide-in finish.
    await page.mouse.move(1290, 320);
    await page.waitForTimeout(1500);
    const d = (await boxes(page, '.drawer'))[0]!;
    expect(d.w).toBeLessThanOrEqual(340);
    expect(d.x + d.w).toBeLessThanOrEqual(1440);
    // The canvas still fills the viewport and only the drawer's strip is covered.
    const canvas = (await boxes(page, 'canvas'))[0]!;
    expect(canvas.w * canvas.h).toBeGreaterThanOrEqual(0.95 * 1440 * 900);
    expect(1 - area([d]) / (1440 * 900)).toBeGreaterThanOrEqual(0.8);
  });

  test('every menu item is reachable with the keyboard', async ({ page }) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Menu' }).focus();
    await page.keyboard.press('Enter');
    const items = page.getByRole('menuitem');
    const count = await items.count();
    expect(count).toBeGreaterThanOrEqual(8);
    const seen = new Set<string>();
    for (let i = 0; i < count; i++) {
      seen.add((await page.evaluate(() => document.activeElement?.textContent ?? '')).trim());
      await page.keyboard.press('ArrowDown');
    }
    expect(seen.size).toBe(count);
    await page.keyboard.press('Escape');
    await expect(items.first()).toBeHidden();
  });

  test('the dock hides its chips while typing', async ({ page }) => {
    await openApp(page);
    await expect(page.locator('.chips')).toBeVisible();
    await page.getByLabel('Command').fill('ligh');
    await expect(page.locator('.chips')).toBeHidden();
  });
});
