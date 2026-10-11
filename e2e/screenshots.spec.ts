import { test, type Page } from '@playwright/test';

// Regenerates the README pictures: SHOTS=1 npm run screenshots (needs `npm run build` first).
test.skip(!process.env.SHOTS, 'only when asked');
test.setTimeout(180_000);
const OUT = 'docs/screenshots';
const shot = (page: Page, name: string) => page.screenshot({ path: `${OUT}/${name}.png` });
const dismissFlashes = async (page: Page) => {
  // Achievements arrive in a queue; clear them one by one until none is left.
  for (let i = 0; i < 20 && (await page.locator('.unlock').count()); i++) {
    await page
      .locator('.unlock')
      .click({ force: true, timeout: 1500 })
      .catch(() => {});
    await page.waitForTimeout(350);
  }
};

test('landing', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('heading', { level: 1 }).waitFor();
  await page.waitForTimeout(14000);
  await shot(page, 'landing');
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(3500);
  await shot(page, 'why');
  await page.locator('#proof').scrollIntoViewIfNeeded();
  await page.waitForTimeout(3500);
  await shot(page, 'proof');
});

test('the app', async ({ page, request }) => {
  await page.goto('/#/app');
  await page.locator('canvas').waitFor();
  await page.waitForTimeout(9000);
  await shot(page, 'house');
  await page.keyboard.press('/');
  await page.waitForTimeout(600);
  await shot(page, 'commands');
  await page.keyboard.press('Escape');
  await page.getByLabel('Command').fill('lights off');
  await page.getByLabel('Command').press('Enter');
  await page.waitForTimeout(1500);
  await shot(page, 'unlock');
  await dismissFlashes(page);
  await page.waitForTimeout(1200);
  await shot(page, 'receipt');
  await request.post('/admin/chaos/hourly_phantom');
  await page.getByLabel('Command').fill('any ghosts?');
  await page.getByLabel('Command').press('Enter');
  await page.waitForTimeout(2500);
  await dismissFlashes(page);
  await page.getByRole('tab', { name: /Ghosts/ }).click();
  await page.waitForTimeout(800);
  await shot(page, 'ghosts');
  await page.getByRole('tab', { name: /Tape/ }).click();
  await page.waitForTimeout(800);
  await shot(page, 'tape');
});

test('sheets', async ({ page }) => {
  await page.goto('/#/app');
  await page.locator('canvas').waitFor();
  await page.waitForTimeout(4000);
  for (const [cmd, name] of [
    ['stamps', 'stamps'],
    ['bench', 'bench'],
  ] as const) {
    await page.keyboard.press('/');
    await page.keyboard.type(cmd);
    await page.keyboard.press('Enter');
    if (cmd === 'bench') {
      await page.getByRole('button', { name: /Run the bench/ }).click();
      await page.waitForTimeout(2500);
    } else await page.waitForTimeout(2500);
    await shot(page, name);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
  }
});

test('setup', async ({ page }) => {
  await page.goto('/#/setup');
  await page.waitForTimeout(4000);
  await shot(page, 'setup');
  await page.getByRole('button', { name: /Connect Home Assistant/ }).click();
  await page.waitForTimeout(800);
  await shot(page, 'connect');
});
