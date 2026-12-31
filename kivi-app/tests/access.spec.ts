// Reach and reading: axe-core on every screen, keyboard only, reduced motion, text that is cut off, missing files.
import AxeBuilder from '@axe-core/playwright';
import { test, expect, openDesktop, openApp, openWhispurr, tab, settingsTab } from './helpers';
import type { Page } from '@playwright/test';

const MAIN = ['Home', 'History', 'Dictionary', 'ShortHand', 'Modes', 'ScratchPad'];
const SETTINGS = ['Profile', 'Settings', 'Shortcuts', 'User Policy', 'Theme', 'Plans & Billing', 'Tutorial'];
const goTo = async (page: Page, name: string) => { await (MAIN.includes(name) ? tab(page, name) : settingsTab(page, name)); await page.waitForTimeout(1500); };

/** Serious and critical findings, one line per rule and element. Colour contrast is a design choice here and is counted on its own. */
async function findings(page: Page, contrast = false) {
  const axe = new AxeBuilder({ page });
  const r = await (contrast ? axe.withRules(['color-contrast']) : axe.disableRules(['color-contrast'])).analyze();
  return r.violations.filter(v => ['serious', 'critical'].includes(v.impact!)).flatMap(v => v.nodes.map(n => `${v.id}: ${n.target.join(' ')}`));
}

test('axe: desktop, email, editor and chat', async ({ page }) => {
  await openDesktop(page);
  const found = await findings(page);
  for (const a of ['email', 'vscode', 'ai'] as const) { await openApp(page, a); await page.waitForTimeout(700); found.push(...await findings(page)); }
  expect(found).toEqual([]);
});
test('axe: welcome slides and tour', async ({ page }) => {
  test.setTimeout(90_000);
  await openDesktop(page);
  await openApp(page, 'whispurr');
  await page.waitForTimeout(700);
  const found = await findings(page);
  for (let i = 0; i < 9; i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(900); found.push(...await findings(page)); }
  expect(found).toEqual([]);
});
for (const name of [...MAIN, ...SETTINGS]) {
  test(`axe: ${name}`, async ({ page }) => {
    await openDesktop(page);
    await openWhispurr(page);
    await goTo(page, name);
    expect(await findings(page)).toEqual([]);
  });
}

test('every screen can be reached and used with the keyboard alone', async ({ page }) => {
  await openDesktop(page);
  const tabTo = async (name: string) => {
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Tab');
      const label = await page.evaluate(() => { const e = document.activeElement as HTMLElement; return (e?.getAttribute('aria-label') || e?.innerText || '').trim(); });
      if (label === name) return;
    }
    throw new Error(`"${name}" cannot be reached with Tab`);
  };
  await tabTo('WhisPURR'); await page.keyboard.press('Enter');
  await tabTo('skip'); await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  await tabTo('SKIP TOUR'); await page.keyboard.press('Enter');
  for (const name of MAIN.slice(1)) { await tabTo(name); await page.keyboard.press('Enter'); await expect(page.locator('h1', { hasText: name })).toBeVisible(); }
  await tabTo('Ugine'); await page.keyboard.press('Space');
  await tabTo('Theme'); await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Appearance' })).toBeVisible();
});

test('reduced motion: no walking paw prints and no looping animation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openDesktop(page);
  await openWhispurr(page);
  await page.waitForTimeout(2500);
  await expect(page.locator('[aria-hidden="true"] .lucide-paw-print')).toHaveCount(0);
  await page.getByTitle('Start Listening').click();
  await expect(page.getByTitle('Stop Listening')).toBeVisible();
  const looping = await page.evaluate(() => document.getAnimations().filter(a => a.effect?.getTiming().iterations === Infinity && a.playState === 'running').length);
  expect(looping).toBe(0);
});

test('dark theme: the tour card and the notes can be read', async ({ page }) => {
  await openDesktop(page);
  await openWhispurr(page);
  await settingsTab(page, 'Theme');
  await page.getByText('Dark Choco').click();
  const ratio = (sel: string) => page.locator(sel).first().evaluate(el => {
    const rgb = (s: string) => s.match(/[\d.]+/g)!.slice(0, 3).map(Number);
    const lum = (c: number[]) => { const [r, g, b] = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    let bg: Element | null = el; while (bg && /rgba\(0, 0, 0, 0\)|transparent/.test(getComputedStyle(bg).backgroundColor)) bg = bg.parentElement;
    const a = lum(rgb(getComputedStyle(el).color)), b = lum(rgb(getComputedStyle(bg!).backgroundColor));
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  });
  await tab(page, 'ScratchPad');
  await page.waitForTimeout(1200);
  expect(await ratio('.w-56.h-56 p'), 'note text').toBeGreaterThan(4.5);
  await settingsTab(page, 'Tutorial');
  await page.getByRole('button', { name: 'Replay Tutorial' }).click();
  await page.getByRole('button', { name: 'skip', exact: true }).click();
  await page.waitForTimeout(1200);
  expect(await ratio('h2.text-4xl'), 'tour title').toBeGreaterThan(4.5);
});

for (const theme of ['coffee', 'midnight']) {
  test(`${theme} theme: no text blends into its background`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.addInitScript(t => localStorage.setItem('whispurr_theme', t), theme);
    await openDesktop(page);
    await openWhispurr(page);
    const faint: string[] = [];
    for (const name of [...MAIN, ...SETTINGS]) {
      await goTo(page, name);
      const r = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
      // 4.5 is the WCAG AA line. Below 2 the words cannot be made out at all.
      faint.push(...r.violations.flatMap(v => v.nodes).filter(n => n.any[0].data.contrastRatio < 2).map(n => `${name} ${n.any[0].data.contrastRatio}: ${n.html.replace(/<[^>]+>/g, '')}`));
    }
    expect(faint).toEqual([]);
  });
}

for (const [width, height] of [[1600, 1000], [1366, 768]]) {
  test(`no control is pushed outside the window at ${width}x${height}`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height });
    await openDesktop(page);
    await openWhispurr(page);
    const out: string[] = [];
    for (const name of [...MAIN, ...SETTINGS]) {
      await goTo(page, name);
      out.push(...await page.evaluate(([n, w]) => [...document.querySelectorAll('button, input, textarea, h1, h2')]
        .filter(e => { const b = e.getBoundingClientRect(); return b.width && (b.left < -1 || b.right > +w + 1); }).map(e => `${n}: ${(e as HTMLElement).innerText || e.outerHTML.slice(0, 60)}`), [name, width] as const));
    }
    expect(out).toEqual([]);
  });
}

test('every file the page asks for exists, and nothing is written to the console', async ({ page, errors }) => {
  test.setTimeout(90_000);
  const missing: string[] = [];
  // The preview server answers unknown paths with the page itself, so check the type as well as the status.
  page.on('response', r => { const u = new URL(r.url()); if (u.hostname === '127.0.0.1' && u.pathname !== '/' && (r.status() >= 400 || (r.headers()['content-type'] || '').includes('text/html'))) missing.push(u.pathname); });
  await openDesktop(page);
  const icon = await page.locator('link[rel="icon"]').getAttribute('href');
  const res = await page.request.get(icon!);
  expect(res.headers()['content-type'], `favicon ${icon}`).toContain('image');
  await openWhispurr(page);
  for (const name of [...MAIN, ...SETTINGS]) await goTo(page, name);
  expect(missing).toEqual([]);
  expect(errors).toEqual([]);
});
