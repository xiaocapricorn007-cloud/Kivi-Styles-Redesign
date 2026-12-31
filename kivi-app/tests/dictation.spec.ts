// Hold the talk key, speak, release: what must end up in the app that is open.
import { test, expect, openDesktop, openApp, openWhispurr, settingsTab, dictate, hear, micsOn, settle, reply, sentWords, FIELD, NO_KEY, type AppName } from './helpers';

for (const app of ['email', 'vscode', 'ai'] as const) {
  test(`dictation lands in ${app} once, in the order it was spoken`, async ({ page, errors }) => {
    await openDesktop(page);
    await openApp(page, app);
    await dictate(page, 'first thought');
    await expect(page.locator(FIELD[app])).toHaveValue('<first thought>');
    await settle(page);
    await dictate(page, 'second thought');
    await expect(page.locator(FIELD[app])).toHaveValue(/^<first thought>\s<second thought>$/);
    await settle(page);
    await expect(page.locator(FIELD[app])).toHaveValue(/^<first thought>\s<second thought>$/);
    expect(await micsOn(page)).toBe(0);
    expect(errors).toEqual([]);
  });
}

test('the model is sent the words, the mode and the script', async ({ page, calls }) => {
  await openDesktop(page);
  await openApp(page, 'email');
  await dictate(page, 'please check the build');
  await expect(page.locator(FIELD.email)).toHaveValue('<please check the build>');
  const sent = calls.at(-1);
  expect(sentWords(sent)).toBe('please check the build');
  expect(sent.contents[0].parts[0].text).toContain('Style Intention: Formal');
  expect(sent.contents[0].parts[0].text).toContain('Native Script');
});

test('two sentences in one hold are both kept', async ({ page }) => {
  await openDesktop(page);
  await openApp(page, 'email');
  await page.keyboard.down('Alt');
  await hear(page, 'the build is green.');
  await page.waitForTimeout(700); // a pause longer than the 300 ms wait before the text is sent
  await hear(page, ' the release goes out at five.');
  await page.waitForTimeout(700);
  await page.keyboard.up('Alt');
  await expect(page.locator(FIELD.email)).toHaveValue('<the build is green. the release goes out at five.>');
});

test('a late correction replaces the early guess instead of adding to it', async ({ page }) => {
  await openDesktop(page);
  await openApp(page, 'email');
  await page.keyboard.down('Alt');
  await hear(page, 'meet me at', false, 'meet me at eight');
  await page.waitForTimeout(700);
  await page.keyboard.up('Alt');
  await expect(page.locator(FIELD.email)).toHaveValue(/eight/);
  await settle(page);
  await expect(page.locator(FIELD.email)).toHaveValue('<meet me at eight>');
});

for (const [how, change] of [
  ['scroll wheel', async (p: any) => { await p.mouse.move(800, 400); await p.mouse.wheel(0, 100); }],
  ['arrow key', async (p: any) => { await p.keyboard.press('ArrowDown'); }],
] as const) {
  test(`changing mode with the ${how} while talking keeps the words and turns the microphone off after`, async ({ page, calls }) => {
    await openDesktop(page);
    await openApp(page, 'email');
    await page.keyboard.down('Alt');
    await expect.poll(() => micsOn(page)).toBe(1);
    await change(page);
    await hear(page, 'running late');
    await page.keyboard.up('Alt');
    await expect.poll(() => micsOn(page), { message: 'microphones still on after release' }).toBe(0);
    await expect(page.locator(FIELD.email)).toHaveValue('<running late>');
    expect(calls.at(-1).contents[0].parts[0].text).toContain('Style Intention: Casual');
  });
}

test('text already typed into one app is not typed again into the next one', async ({ page }) => {
  await openDesktop(page);
  await openApp(page, 'email');
  await dictate(page, 'for the email only');
  await expect(page.locator(FIELD.email)).toHaveValue('<for the email only>');
  await openApp(page, 'vscode');
  await settle(page);
  await expect(page.locator(FIELD.vscode)).toHaveValue('');
  await openApp(page, 'email');
  await settle(page);
  await expect(page.locator(FIELD.email)).toHaveValue('<for the email only>');
});

test('leaving the window while the key is down turns the microphone off', async ({ page }) => {
  await openDesktop(page);
  await openApp(page, 'email');
  await page.keyboard.down('Alt');
  await expect.poll(() => micsOn(page)).toBe(1);
  await page.evaluate(() => window.dispatchEvent(new Event('blur'))); // Alt+Tab: the key-up goes to another window
  await expect.poll(() => micsOn(page)).toBe(0);
});

test('a slow reply is neither lost nor doubled when the next dictation has started', async ({ page, model }) => {
  model.handler = async (body, route) => {
    if (sentWords(body) === 'slow one') await new Promise(r => setTimeout(r, 1500));
    await reply(route, `<${sentWords(body)}>`);
  };
  await openDesktop(page);
  await openApp(page, 'email');
  await dictate(page, 'slow one');
  await page.waitForTimeout(500);
  await dictate(page, 'quick one');
  await page.waitForTimeout(2500);
  const text = await page.locator(FIELD.email).inputValue();
  expect(text.split('<slow one>').length - 1).toBe(1);
  expect(text.split('<quick one>').length - 1).toBe(1);
});

test('pressing the key again straight away keeps both dictations in order', async ({ page }) => {
  await openDesktop(page);
  await openApp(page, 'email');
  await dictate(page, 'one');
  await page.keyboard.down('Alt');
  await page.waitForTimeout(150);
  await hear(page, 'two');
  await page.keyboard.up('Alt');
  await settle(page);
  await expect(page.locator(FIELD.email)).toHaveValue(/^<one>\n<two>$/);
  expect(await micsOn(page)).toBe(0);
});

test('silence types nothing and sends nothing', async ({ page, calls }) => {
  await openDesktop(page);
  await openApp(page, 'email');
  await page.keyboard.down('Alt');
  await expect.poll(() => micsOn(page)).toBe(1);
  await page.waitForTimeout(500);
  await page.keyboard.up('Alt');
  await settle(page);
  await expect(page.locator(FIELD.email)).toHaveValue('');
  expect(calls).toHaveLength(0);
});

for (const refuse of ['not-allowed', 'audio-capture', 'network']) {
  test(`speech error "${refuse}" types nothing and the next try still works`, async ({ page }) => {
    await openDesktop(page, { refuse });
    await openApp(page, 'email');
    await page.keyboard.down('Alt');
    await page.waitForTimeout(200);
    await page.keyboard.up('Alt');
    await settle(page);
    await expect(page.locator(FIELD.email)).toHaveValue('');
    await page.evaluate(() => { (window as any).__refuse = null; });
    await dictate(page, 'back again');
    await expect(page.locator(FIELD.email)).toHaveValue('<back again>');
  });
}

for (const [name, fail] of [
  ['a server error', (r: any) => r.fulfill({ status: 500, json: { error: { code: 500, message: 'down' } } })],
  ['a page that is not JSON', (r: any) => r.fulfill({ status: 502, body: '<html>bad gateway</html>' })],
  ['an empty answer', (r: any) => r.fulfill({ json: { candidates: [] } })],
  ['no network', (r: any) => r.abort('internetdisconnected')],
] as const) {
  test(`${name} from the model still leaves the spoken words in the app`, async ({ page, model }) => {
    model.handler = (_b, route) => fail(route);
    await openDesktop(page);
    await openApp(page, 'email');
    await dictate(page, 'the numbers are in the shared folder');
    await expect(page.locator(FIELD.email)).toHaveValue(/^the numbers are in the shared folder\.?$/i);
  });
}

test('5,000 words arrive complete', async ({ page }) => {
  const words = Array.from({ length: 5000 }, (_, i) => `w${i}`).join(' ');
  await openDesktop(page);
  await openApp(page, 'email');
  await dictate(page, words);
  await expect(page.locator(FIELD.email)).toHaveValue(`<${words}>`);
});

// Without a key the app uses its own rules. Expected sentences were written by hand.
const LOCAL: [mode: string, said: string, expected: string][] = [
  ['Formal', "sorry i'm gonna be ten minutes late", "Apologies i'm going to be ten minutes late."],
  ['Formal', 'thanks for the quick fix', 'Thank you for the quick fix.'],
  ['Formal', 'that is great news!', 'That is great news!'],
  ['Formal', 'can you call me back?', 'Can you call me back?'],
  ['Casual', 'i will not make it, i cannot leave work', "I'll not make it, i can't leave work"],
  ['Developer', 'sorry i broke the build', 'Sorry i broke the build'],
  // Real sentences that contain a phrase from the built-in demo must keep their own meaning.
  ['Formal', "please don't send it tomorrow", "Please don't send it tomorrow."],
  ['Casual', "if anna does not send me the report by monday call the client", 'If anna does not send me the report by monday call the client'],
];
for (const [mode, said, expected] of LOCAL) {
  test(`without a key, ${mode}: "${said}"`, async ({ page, calls }) => {
    await page.addInitScript(m => localStorage.setItem('whispurr_mode', m), mode);
    await openDesktop(page, { url: NO_KEY });
    await openApp(page, 'email');
    await dictate(page, said);
    await expect(page.locator(FIELD.email)).toHaveValue(expected);
    expect(calls).toHaveLength(0);
  });
}

test('a talk key chosen in Shortcuts replaces Alt and survives a reload', async ({ page }) => {
  await openDesktop(page);
  await openWhispurr(page);
  await settingsTab(page, 'Shortcuts');
  await page.getByRole('button', { name: 'Alt', exact: true }).click();
  await page.keyboard.press('F8');
  await expect(page.getByRole('button', { name: 'F8' })).toBeVisible();
  await page.reload();
  await openApp(page, 'email');
  await page.keyboard.down('Alt');
  await page.waitForTimeout(150);
  expect(await micsOn(page)).toBe(0);
  await page.keyboard.up('Alt');
  await page.keyboard.down('F8');
  await hear(page, 'new key');
  await page.keyboard.up('F8');
  await expect(page.locator(FIELD.email)).toHaveValue('<new key>');
});
