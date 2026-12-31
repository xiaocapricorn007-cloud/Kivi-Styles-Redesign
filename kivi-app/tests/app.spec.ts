// The WhisPURR window: studio, quick edit, dictionary, shorthand, notes, themes, tutorial and storage.
import { test, expect, openDesktop, openApp, openWhispurr, tab, settingsTab, hear, micsOn, settle } from './helpers';
import type { Page } from '@playwright/test';

const studio = (page: Page) => page.locator('textarea.flex-1').first();
const start = async (page: Page) => { await openDesktop(page); await openWhispurr(page); };
const closeAndReopen = async (page: Page) => { await page.locator('.pointer-events-auto > .lucide-x').click(); await openApp(page, 'whispurr'); };

test('studio counts words, copies the exact text and clears it', async ({ page, errors }) => {
  await start(page);
  const text = '  Déjà vu,\nनमस्ते दुनिया  — "quotes" & <tags> 🐾 ';
  await studio(page).fill(text);
  await expect(page.getByText('9 words')).toBeVisible();
  await expect(page.getByText(`${text.length} characters`)).toBeVisible();
  await page.getByTitle('Copy to Clipboard').click();
  await expect(page.getByText(/Copied to clipboard/)).toBeVisible();
  expect((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n')).toBe(text);
  await page.getByTitle('Clear text').click();
  await expect(studio(page)).toHaveValue('');
  await expect(page.getByTitle('Copy to Clipboard')).toBeDisabled();
  expect(errors).toEqual([]);
});

test('studio dictation is added after the typed text and stops on request', async ({ page }) => {
  await start(page);
  await studio(page).fill('Notes:');
  await page.getByTitle('Start Listening').click();
  await expect(page.getByText('Listening...', { exact: true })).toBeVisible();
  await hear(page, 'buy milk', false);
  await expect(studio(page)).toHaveValue('Notes: buy milk');
  await hear(page, 'buy oat milk');
  await hear(page, ' and call Sam');
  await page.getByTitle('Stop Listening').click();
  await expect.poll(() => micsOn(page)).toBe(0);
  await expect(studio(page)).toHaveValue('Notes: buy oat milk and call Sam');
});

test('text cleared while listening does not come back', async ({ page }) => {
  await start(page);
  await page.getByTitle('Start Listening').click();
  await hear(page, 'delete this', false);
  await expect(studio(page)).toHaveValue('delete this');
  await page.getByTitle('Clear text').click();
  await settle(page);
  await expect(studio(page)).toHaveValue('');
  expect(await micsOn(page)).toBe(0);
});

for (const refuse of ['not-allowed', 'audio-capture', 'network']) {
  test(`studio tells the user about the speech error "${refuse}"`, async ({ page }) => {
    const messages: string[] = [];
    page.on('dialog', d => { messages.push(d.message()); d.accept(); });
    await openDesktop(page, { refuse });
    await openWhispurr(page);
    await page.getByTitle('Start Listening').click();
    await expect.poll(() => messages.length).toBe(1);
    await expect(page.getByTitle('Start Listening')).toBeVisible();
  });
}

test('studio explains a browser without speech recognition', async ({ page }) => {
  const messages: string[] = [];
  page.on('dialog', d => { messages.push(d.message()); d.accept(); });
  await openDesktop(page, { noSpeech: true });
  await openWhispurr(page);
  await page.getByTitle('Start Listening').click();
  await expect.poll(() => messages.join()).toContain('not supported');
});

const openQuickEdit = async (page: Page) => {
  await page.keyboard.down('Alt'); await page.keyboard.down('Control');
  await page.keyboard.up('Control'); await page.keyboard.up('Alt');
  await expect(page.getByText('Quick Edit (Last Sentence)')).toBeVisible();
};
// Opening the editor and saving without a change must leave the text alone.
for (const text of ['One. Two.', 'Is it ready? Yes! Ship it', 'It costs 3.5 dollars', '...so anyway. Fine.', 'Line one.\nLine two.', 'no punctuation at all', 'Version 2.0.1 is out. See example.com for more.']) {
  test(`quick edit saved unchanged keeps ${JSON.stringify(text)}`, async ({ page }) => {
    await start(page);
    await studio(page).fill(text);
    await openQuickEdit(page);
    await page.keyboard.press('Enter');
    await expect(page.getByText('Quick Edit (Last Sentence)')).toBeHidden();
    await expect(studio(page)).toHaveValue(text);
  });
}
test('quick edit replaces only the last sentence, and Escape changes nothing', async ({ page }) => {
  await start(page);
  await studio(page).fill('Keep me. Change me.');
  await openQuickEdit(page);
  const editor = page.locator('textarea.h-32');
  await expect(editor).toHaveValue('Change me.');
  await editor.fill('Something else');
  await page.keyboard.press('Escape');
  await expect(editor).toBeHidden();
  await expect(studio(page)).toHaveValue('Keep me. Change me.');
  await openQuickEdit(page);
  await editor.fill('Changed.');
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await expect(studio(page)).toHaveValue('Keep me. Changed.');
});

test('dictionary: speak a word, teach it, delete one, and find both changes after closing and reloading', async ({ page }) => {
  await start(page);
  await tab(page, 'Dictionary');
  await page.getByTitle('Speak').click();
  await hear(page, 'cube cuttle');
  await expect(page.getByPlaceholder('e.g. Ty-scrip')).toHaveValue('cube cuttle');
  await page.getByRole('button', { name: 'Teach' }).click(); // half filled in: nothing to teach yet
  await expect(page.getByPlaceholder('e.g. Ty-scrip')).toHaveValue('cube cuttle');
  await page.getByPlaceholder('e.g. TypeScript').fill('kubectl');
  await page.getByRole('button', { name: 'Teach' }).click();
  await expect(page.getByText('kubectl')).toBeVisible();
  const row = page.locator('.group', { hasText: 'Ree-act' });
  await row.hover(); await row.locator('button').click();
  await expect(page.getByText('Ree-act')).toBeHidden();
  await page.waitForTimeout(500);
  await closeAndReopen(page);
  await tab(page, 'Dictionary');
  await expect(page.getByText('kubectl')).toBeVisible();
  await expect(page.getByText('Ree-act')).toBeHidden();
  await page.reload();
  await openWhispurr(page);
  await tab(page, 'Dictionary');
  await expect(page.getByText('kubectl')).toBeVisible();
  await expect(page.getByText('Ree-act')).toBeHidden();
});

test('shorthand: the microphone fills the trigger, and an entry can be added, edited and deleted', async ({ page }) => {
  await start(page);
  await tab(page, 'ShortHand');
  const trigger = page.getByPlaceholder('e.g. my address');
  await trigger.locator('xpath=following-sibling::button').click();
  await hear(page, 'standup link');
  await expect(trigger).toHaveValue('standup link');
  await page.getByPlaceholder('e.g. 123 Main St...').fill('https://example.com/standup\nroom 4');
  await page.getByRole('button', { name: 'Teach' }).click();
  const row = page.locator('.group', { hasText: '"standup link"' });
  await expect(row).toBeVisible();
  await row.hover(); await row.locator('button').first().click();
  await expect(trigger).toHaveValue('standup link');
  await page.getByPlaceholder('e.g. 123 Main St...').fill('room 5');
  await page.getByRole('button', { name: 'Teach' }).click();
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('room 5');
  await page.reload();
  await openWhispurr(page);
  await tab(page, 'ShortHand');
  await expect(row).toContainText('room 5');
  await row.hover(); await row.locator('button').last().click();
  await expect(row).toHaveCount(0);
});

test('a note can be opened and edited, and the edit is kept', async ({ page }) => {
  await start(page);
  await tab(page, 'ScratchPad');
  await page.locator('.w-56.h-56', { hasText: 'Call Mom at 6 PM' }).click();
  await page.getByPlaceholder('Type your note here...').fill('Call Mom at 7 PM');
  await page.locator('.max-w-lg .lucide-x').click();
  await page.waitForTimeout(500);
  await expect(page.getByText('Call Mom at 7 PM')).toBeVisible();
  await page.reload();
  await openWhispurr(page);
  await tab(page, 'ScratchPad');
  await expect(page.getByText('Call Mom at 7 PM')).toBeVisible();
});

test('the theme is kept after a reload', async ({ page }) => {
  await start(page);
  await expect(page.locator('.theme-coffee')).toHaveCount(1);
  await settingsTab(page, 'Theme');
  await page.getByText('Dark Choco').click();
  await expect(page.locator('.theme-coffee')).toHaveCount(0);
  await page.reload();
  await openWhispurr(page);
  await expect(page.locator('.theme-coffee')).toHaveCount(0);
});

test('the welcome slides stop at both ends and lead into the tour', async ({ page }) => {
  await openDesktop(page);
  await openApp(page, 'whispurr');
  await expect(page.getByText('01 / 10')).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByText('01 / 10')).toBeVisible();
  for (let i = 0; i < 14; i++) await page.keyboard.press('ArrowRight');
  await expect(page.getByText('10 / 10')).toBeVisible();
  await page.getByRole('button', { name: /Launch WhisPURR/ }).click();
  const titles: string[] = [];
  for (let i = 0; i < 8; i++) {
    titles.push((await page.locator('h2.text-4xl').innerText()).trim());
    if (i === 7) await expect(page.locator('p.italic', { hasText: /\w{3,}/ }), 'the cat fact has words in it').toBeVisible();
    await page.getByRole('button', { name: /^(Next|Finish)$/ }).click();
  }
  expect(new Set(titles).size).toBe(8);
  await expect(page.getByRole('heading', { name: 'Voice-to-Text Studio' })).toBeVisible();
});

for (const [hour, words] of [[4, 'Late night creativity'], [5, 'Good morning'], [11, 'Good morning'], [12, 'Good afternoon'], [16, 'Good afternoon'], [17, 'Good evening'], [21, 'Good evening'], [22, 'Late night creativity']] as const) {
  test(`at ${hour}:59 the greeting is "${words}"`, async ({ page }) => {
    await page.clock.setFixedTime(new Date(2026, 8, 9, hour, 59));
    await start(page);
    await expect(page.locator('h1').first()).toContainText(words);
  });
}

test('damaged saved settings do not stop the app', async ({ page, errors }) => {
  await page.addInitScript(() => {
    for (const k of ['mode', 'degree', 'talk', 'quicklaunch', 'quickedit', 'seamless_switch', 'adaptive_mode', 'theme', 'notes', 'dictionary', 'shorthand']) localStorage.setItem(`whispurr_${k}`, '{"broken":');
  });
  await start(page);
  for (const t of ['Dictionary', 'ShortHand', 'Modes', 'ScratchPad']) {
    await tab(page, t);
    await expect(page.locator('h1', { hasText: t })).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('saved lists of the wrong shape do not stop the app', async ({ page, errors }) => {
  await page.addInitScript(() => { for (const k of ['notes', 'dictionary', 'shorthand']) localStorage.setItem(`whispurr_${k}`, '[null, {"id": 1}, 7]'); });
  await start(page);
  for (const t of ['Dictionary', 'ShortHand', 'ScratchPad']) {
    await tab(page, t);
    await expect(page.locator('h1', { hasText: t })).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('the app works when the browser blocks storage', async ({ page, errors }) => {
  await page.addInitScript(() => { for (const m of ['getItem', 'setItem'] as const) Storage.prototype[m] = () => { throw new DOMException('denied', 'SecurityError'); }; });
  await start(page);
  await studio(page).fill('still here');
  await settingsTab(page, 'Shortcuts');
  await page.getByRole('button', { name: 'Alt', exact: true }).click();
  await page.keyboard.press('F9');
  await expect(page.getByRole('button', { name: 'F9' })).toBeVisible();
  await tab(page, 'Home');
  await expect(studio(page)).toHaveValue('still here');
  expect(errors).toEqual([]);
});

test('a full disk does not lose what is on screen', async ({ page, errors }) => {
  await page.addInitScript(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await start(page);
  await tab(page, 'Dictionary');
  await page.getByPlaceholder('e.g. Ty-scrip').fill('a'); await page.getByPlaceholder('e.g. TypeScript').fill('alpha-word');
  await page.getByRole('button', { name: 'Teach' }).click();
  await expect(page.getByText('alpha-word')).toBeVisible();
  expect(errors).toEqual([]);
});
