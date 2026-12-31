// The simulated desktop: opening and closing WhisPURR, the mode dial, and the menu around the cat.
import { test, expect, openDesktop, openApp, openWhispurr, tab, settingsTab, dictate, micsOn, FIELD } from './helpers';
import type { Page } from '@playwright/test';

const isOpen = (page: Page) => page.getByRole('button', { name: 'skip', exact: true }).or(page.getByRole('heading', { name: 'Voice-to-Text Studio' })).first();
const storedMode = (page: Page) => page.evaluate(() => localStorage.getItem('whispurr_mode'));
const cat = (page: Page) => page.getByText('^-^', { exact: true });

test('double tap opens WhisPURR and double tap closes it', async ({ page }) => {
  await openDesktop(page);
  await page.keyboard.press('Control'); await page.keyboard.press('Control');
  await expect(isOpen(page)).toBeVisible();
  await page.waitForTimeout(500);
  await page.keyboard.press('Control'); await page.keyboard.press('Control');
  await expect(isOpen(page)).toBeHidden();
});

test('every taskbar icon opens its app with the mouse', async ({ page }) => {
  await openDesktop(page);
  for (const app of ['email', 'vscode', 'ai'] as const) {
    await openApp(page, app);
    await expect(page.locator(FIELD[app])).toBeVisible();
  }
  await openApp(page, 'whispurr');
  await expect(isOpen(page)).toBeVisible();
});

test('the screen does not slide when buttons are clicked quickly', async ({ page }) => {
  await openDesktop(page);
  await openWhispurr(page);
  await page.getByTitle('Start Listening').click();
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => [...document.querySelectorAll('*')].filter(e => e.scrollTop > 0).map(e => `${e.className} moved ${e.scrollTop}px`))).toEqual([]);
});

test('two slow taps do nothing', async ({ page }) => {
  await openDesktop(page);
  await page.keyboard.press('Control'); await page.waitForTimeout(600); await page.keyboard.press('Control');
  await page.waitForTimeout(400);
  await expect(isOpen(page)).toBeHidden();
});

test('holding Ctrl down is not a double tap', async ({ page }) => {
  await openDesktop(page);
  await page.keyboard.down('Control');
  await page.keyboard.down('Control'); // the key repeats while it is held
  await page.waitForTimeout(400);
  await expect(isOpen(page)).toBeHidden();
  await page.keyboard.up('Control');
});

test('a quick Ctrl+C then Ctrl+V does not close WhisPURR and lose the text', async ({ page }) => {
  await openDesktop(page);
  await openWhispurr(page);
  const box = page.locator('textarea').first();
  await box.fill('keep this ');
  await box.press('Control+a'); await box.press('Control+c'); await box.press('End'); await box.press('Control+v');
  await page.waitForTimeout(400);
  await expect(page.locator('textarea').first()).toHaveValue('keep this keep this ');
});

test('the dial stops at both ends and remembers the mode after a reload', async ({ page }) => {
  await openDesktop(page);
  await openApp(page, 'email');
  await page.keyboard.down('Alt');
  await page.mouse.move(800, 400);
  const seen: (string | null)[] = [];
  for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 100); await page.waitForTimeout(80); seen.push(await storedMode(page)); }
  expect(seen).toEqual(['Casual', 'Developer', 'Prompts', 'Prompts', 'Prompts', 'Prompts']);
  for (let i = 0; i < 6; i++) { await page.keyboard.press('ArrowUp'); await page.waitForTimeout(40); }
  expect(await storedMode(page)).toBe('Formal');
  await page.keyboard.press('ArrowDown');
  await expect(page.getByText('Casual', { exact: true })).toBeVisible();
  await page.keyboard.up('Alt');
  await expect(page.getByText('Casual', { exact: true })).toBeHidden();
  await page.reload();
  await openWhispurr(page);
  await tab(page, 'Modes');
  await expect(page.getByRole('heading', { name: 'Casual', exact: true })).toBeVisible();
});

test('the left arrow brings up the language dial', async ({ page }) => {
  await openDesktop(page);
  await openApp(page, 'email');
  await page.keyboard.down('Alt');
  await page.keyboard.press('ArrowLeft');
  for (const l of ['AutoDetect', 'English', 'Hindi']) await expect(page.getByText(l, { exact: true })).toBeVisible();
  await page.keyboard.up('Alt');
});

for (const [x, y] of [[2, 2], [1598, 998], [2, 998], [1598, 2]]) {
  test(`the dial stays inside the window with the pointer at ${x},${y}`, async ({ page }) => {
    await openDesktop(page);
    await openApp(page, 'email');
    await page.mouse.move(x, y);
    await page.keyboard.down('Alt');
    for (const mode of ['Casual', 'Developer', 'Prompts']) {
      await page.mouse.wheel(0, 100);
      const active = page.getByText(mode, { exact: true });
      await expect(active).toBeVisible();
      await page.waitForTimeout(500);
      const b = (await active.boundingBox())!;
      expect(b.x).toBeGreaterThanOrEqual(0); expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width).toBeLessThanOrEqual(1600); expect(b.y + b.height).toBeLessThanOrEqual(1000);
    }
    await page.keyboard.up('Alt');
  });
}

test('turning Seamless Switch off stops the dial', async ({ page }) => {
  await openDesktop(page);
  await openWhispurr(page);
  await settingsTab(page, 'Shortcuts');
  await page.locator('button.w-\\[68px\\]').click();
  await page.reload();
  await openApp(page, 'email');
  await page.keyboard.down('Alt');
  await page.mouse.move(800, 400); await page.mouse.wheel(0, 100); await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(200);
  expect(await storedMode(page) ?? 'Formal').toBe('Formal');
  await page.keyboard.up('Alt');
});

test('a note saved from the cat menu is on the ScratchPad, also after a reload', async ({ page }) => {
  await openDesktop(page);
  await openApp(page, 'email');
  await cat(page).click();
  await page.locator('.lucide-pencil').click();
  await page.getByPlaceholder('Jot down a quick thought...').fill('book the train to Pune');
  await page.getByText('Save to App').click();
  await openWhispurr(page).catch(() => {});
  await tab(page, 'ScratchPad');
  await expect(page.getByText('book the train to Pune')).toBeVisible();
  await page.reload();
  await openWhispurr(page);
  await tab(page, 'ScratchPad');
  await expect(page.getByText('book the train to Pune')).toBeVisible();
});

test('the cat menu still opens after a dictation, and sets the mode', async ({ page }) => {
  await openDesktop(page);
  await openApp(page, 'email');
  await dictate(page, 'hello');
  await expect(page.locator(FIELD.email)).toHaveValue('<hello>');
  await expect(cat(page)).toBeVisible();
  await cat(page).click();
  await page.locator('.lucide-type').click();
  await page.getByText('Developer', { exact: true }).click();
  expect(await storedMode(page)).toBe('Developer');
});

test('the microphone in the cat menu starts and stops a dictation', async ({ page }) => {
  await openDesktop(page);
  await openApp(page, 'email');
  await cat(page).click();
  await page.locator('.lucide-mic').click();
  await expect.poll(() => micsOn(page)).toBe(1);
  await page.evaluate(() => (window as any).__mics.filter((m: any) => m.active)[0].hear('by hand', true));
  await page.locator('img[alt="Kivi App Icon"].object-cover.w-full').click();
  await expect.poll(() => micsOn(page)).toBe(0);
  await expect(page.locator(FIELD.email)).toHaveValue('<by hand>');
});

test.describe('phone size, touch only', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('dictation works from the cat menu without a keyboard', async ({ page }) => {
    await openDesktop(page);
    await page.locator('div.bottom-0.h-12 > div.gap-2 > *').first().tap(); // a mouse click here would leave a mouse pointer behind
    await cat(page).tap();
    await page.waitForTimeout(800); // the menu slides out from behind the cat
    await page.locator('.lucide-mic').tap();
    await expect.poll(() => micsOn(page)).toBe(1);
    await page.evaluate(() => (window as any).__mics.filter((m: any) => m.active)[0].hear('sent from my phone', true));
    await page.locator('img[alt="Kivi App Icon"].object-cover.w-full').tap();
    await expect(page.locator(FIELD.email)).toHaveValue('<sent from my phone>');
    await expect.poll(() => micsOn(page)).toBe(0);
  });
});
