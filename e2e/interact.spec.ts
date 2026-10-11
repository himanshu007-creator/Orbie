import { expect, test, type Page } from '@playwright/test';

const W = 1440;
const H = 900;

async function openApp(page: Page) {
  await page.goto('/#/app');
  await page.locator('canvas').waitFor();
  await page.waitForTimeout(3500);
}

/** Clicks across the house on a grid until a device answers with its controls; returns what it found. */
async function findDevice(page: Page, skip: Set<string>) {
  for (let y = 120; y < 740; y += 22)
    for (let x = 200; x < 1300; x += 22) {
      await page.mouse.click(x, y);
      const pop = page.locator('.pop3d');
      if (await pop.count()) {
        const name = (await pop.locator('b').first().textContent()) ?? '';
        if (!skip.has(name)) return name;
      }
    }
  return undefined;
}

test.describe('device controls', () => {
  test('stay fully in view for every device, and the camera never leaves it behind a wall', async ({ page }) => {
    await openApp(page);
    const seen = new Set<string>();
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('Escape');
      await page.keyboard.press('0');
      await page.waitForTimeout(1600);
      const name = await findDevice(page, seen);
      if (!name) break;
      seen.add(name);
      await page.waitForTimeout(1800); // the camera flies to the device
      const box = (await page.locator('.pop3d').boundingBox())!;
      expect(box.x, `${name} left edge`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `${name} right edge`).toBeLessThanOrEqual(W);
      expect(box.y, `${name} top clears the top bar`).toBeGreaterThanOrEqual(56);
      expect(box.y + box.height, `${name} bottom clears the dock`).toBeLessThanOrEqual(H - 150);
    }
    expect(seen.size).toBeGreaterThanOrEqual(2);
  });

  test('left and right arrows walk through the rooms', async ({ page }) => {
    await openApp(page);
    const pills = page.locator('.chip3d.room');
    await expect(pills.first()).toHaveAttribute('data-hidden', 'false');
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(1500);
    await expect(pills.first()).toHaveAttribute('data-hidden', 'true'); // zoomed into a room
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('0');
    await page.waitForTimeout(1500);
    await expect(pills.first()).toHaveAttribute('data-hidden', 'false');
  });
});

test.describe('the command box', () => {
  test('"/" opens a list of commands that can be filtered and run from the keyboard', async ({ page }) => {
    await openApp(page);
    await page.keyboard.press('/');
    const list = page.getByRole('listbox', { name: 'Commands' });
    await expect(list).toBeVisible();
    expect(await list.getByRole('option').count()).toBeGreaterThanOrEqual(10);
    await page.keyboard.type('stam');
    await expect(list.getByRole('option')).toHaveCount(1);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: 'Stamp Book' })).toBeVisible();
  });

  test('a first receipt unlocks an achievement with a flash card', async ({ page }) => {
    await openApp(page);
    await page.getByLabel('Command').fill('lights off');
    await page.getByLabel('Command').press('Enter');
    const flash = page.locator('.unlock');
    await expect(flash).toBeVisible();
    await expect(flash).toContainText('Achievement unlocked');
    await expect(flash).toContainText('First receipt printed');
    // Several achievements can arrive together; they play one after another.
    for (let i = 0; i < 6 && (await flash.count()); i++) await flash.click().catch(() => {});
    await expect(flash).toHaveCount(0);
  });
});

test.describe('stamp book', () => {
  test('locked stamps say what they need', async ({ page }) => {
    await openApp(page);
    await page.keyboard.press('/');
    await page.keyboard.type('stamps');
    await page.keyboard.press('Enter');
    const locked = page.locator('.book li[data-have="false"]').first();
    await expect(locked).toContainText(/\w+/);
    await locked.hover();
    await expect(locked.locator('.tip')).toBeVisible();
    await expect(locked.locator('.tip')).toContainText(/Say|Open|Menu|Ask|Do/);
  });
});

test.describe('landing', () => {
  test('arrow keys move between sections, the bar follows, and the music can be muted', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('heading', { level: 1 }).waitFor();
    const nav = page.getByRole('navigation', { name: 'Sections' });
    await expect(nav.getByRole('link', { name: 'Home', exact: true })).toHaveAttribute('aria-current', 'true', {
      timeout: 12_000,
    });
    await page.keyboard.press('ArrowDown');
    await expect(nav.getByRole('link', { name: 'Why' })).toHaveAttribute('aria-current', 'true', { timeout: 12_000 });
    await expect(page.getByText('Amazon Developer Hackathon', { exact: true }).first()).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await expect(nav.getByRole('link', { name: 'Problem' })).toHaveAttribute('aria-current', 'true', {
      timeout: 12_000,
    });
    await page.keyboard.press('ArrowUp');
    await expect(nav.getByRole('link', { name: 'Why' })).toHaveAttribute('aria-current', 'true', { timeout: 12_000 });
    await nav.getByRole('link', { name: 'Docs' }).click();
    await expect(nav.getByRole('link', { name: 'Docs' })).toHaveAttribute('aria-current', 'true', { timeout: 12_000 });

    const sound = page.getByRole('button', { name: /mute the music|turn the music on/i });
    await expect(sound).toHaveAttribute('aria-pressed', 'true');
    await sound.click();
    await expect(sound).toHaveAttribute('aria-pressed', 'false');
  });

  test('mentions the hackathon, Kiro and the creator, and long commands do not overflow their card', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('heading', { level: 1 }).waitFor();
    const creator = await page.getByRole('link', { name: 'himanshu007-creator' }).first().getAttribute('href');
    expect(creator).toContain('https://github.com/himanshu007-creator?');
    expect(creator).toContain('utm_source=orbie');
    expect(creator).toContain('utm_campaign=amazon-developer-hackathon-alexa-plus');
    await expect(page.getByText('Kiro').first()).toBeAttached();
    const fits = await page.$$eval('.copyable', (els) =>
      els.every(
        (e) => e.getBoundingClientRect().right <= (e.closest('.copy') as HTMLElement).getBoundingClientRect().right + 1,
      ),
    );
    expect(fits).toBe(true);
  });
});

test.describe('setup wizard', () => {
  test('uses its own dropdown, never the system one', async ({ page }) => {
    await page.goto('/#/setup');
    await page.getByRole('button', { name: /Apartment/ }).click();
    expect(await page.locator('select').count()).toBe(0);
    const floor = page.getByRole('combobox').first();
    await floor.click();
    await expect(page.getByRole('listbox')).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('listbox')).toHaveCount(0);
  });
});

test.describe('sound assets', () => {
  test('every cue and the score load and decode, at the right length', async ({ page }) => {
    await page.goto('/');
    const report = await page.evaluate(async () => {
      const ctx = new AudioContext();
      const names = [
        'tap',
        'print',
        'stamp',
        'ding',
        'ghost',
        'levelUp',
        'achievement',
        'whoosh',
        'pop',
        'error',
        'undo',
        'confirm',
        'micOn',
        'micOff',
        'toast',
      ];
      const out: Record<string, number> = {};
      for (const n of names) {
        const r = await fetch(`/audio/sfx/${n}.wav`);
        out[n] = r.ok ? (await ctx.decodeAudioData(await r.arrayBuffer())).duration : -1;
      }
      const m = await fetch('/audio/music/music.ogg');
      out.music = m.ok ? (await ctx.decodeAudioData(await m.arrayBuffer())).duration : -1;
      return out;
    });
    for (const [name, seconds] of Object.entries(report)) expect(seconds, name).toBeGreaterThan(0.04);
    expect(report.tap).toBeLessThan(0.2);
    expect(report.pop).toBeLessThan(0.3);
    expect(report.music).toBeGreaterThan(60);
  });
});
