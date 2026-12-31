import { test as base, expect, type Page, type Route } from '@playwright/test';

export { expect };
export const NO_KEY = `http://127.0.0.1:${Number(process.env.BASE_PORT || 8640) + 1}`;

/**
 * Chrome's speech recogniser sends audio to a Google server, so the tests replace it with this stand-in.
 * It follows the Web Speech API: results add up over a session, resultIndex is the first changed one,
 * and stop() turns the pending interim result into a final one before the end event.
 */
function installSpeech(refuse: string | null) {
  const w = window as any;
  w.__mics = [];
  w.__refuse = refuse;
  class FakeRecognition {
    continuous = false; interimResults = false; lang = '';
    onstart: any; onresult: any; onerror: any; onend: any;
    active = false; stopping = false; results: any[] = []; pendingFinal = '';
    constructor() { w.__mics.push(this); }
    start() {
      if (this.active) throw new DOMException('recognition has already started', 'InvalidStateError');
      this.active = true; this.stopping = false; this.results = []; this.pendingFinal = '';
      setTimeout(() => {
        if (w.__refuse) { this.onerror?.({ error: w.__refuse }); this.end(); } else this.onstart?.({});
      }, 5);
    }
    hear(text: string, final: boolean, laterFinal = '') {
      const last = this.results[this.results.length - 1];
      const i = last && !last.isFinal ? this.results.length - 1 : this.results.length;
      this.results[i] = Object.assign([{ transcript: text, confidence: 0.9 }], { isFinal: final });
      this.pendingFinal = final ? '' : laterFinal || text;
      this.onresult?.({ resultIndex: i, results: this.results.slice() });
    }
    stop() {
      if (!this.active || this.stopping) return;
      this.stopping = true;
      setTimeout(() => { if (this.pendingFinal) this.hear(this.pendingFinal, true); this.end(); }, 40);
    }
    abort() { this.end(); }
    end() { if (this.active) { this.active = false; this.onend?.({}); } }
  }
  w.webkitSpeechRecognition = FakeRecognition;
}

export type Model = (body: any, route: Route) => Promise<unknown> | unknown;
const answer = (text: string) => ({ json: { candidates: [{ content: { parts: [{ text }] } }] } });
export const reply = (route: Route, text: string) => route.fulfill(answer(text));
/** The words the app sent for rewriting, read back out of the request. */
export const sentWords = (body: any) => /Raw Speech: "([\s\S]*)"\n/.exec(body.contents[0].parts[0].text)?.[1] ?? '';

type Fixtures = {
  errors: string[];
  calls: any[];
  model: { handler: Model };
  speech: { refuse: string | null; missing: boolean };
};

export const test = base.extend<Fixtures>({
  errors: async ({}, use) => { await use([]); },
  calls: async ({}, use) => { await use([]); },
  // By default the stand-in model wraps what it was sent, so a test can tell exactly what went through it.
  model: async ({}, use) => { await use({ handler: (body, route) => reply(route, `<${sentWords(body)}>`) }); },
  speech: async ({}, use) => { await use({ refuse: null, missing: false }); },
  page: async ({ page, errors, calls, model }, use) => {
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    // Nothing leaves this machine.
    await page.route(u => u.hostname !== '127.0.0.1', async route => {
      const url = route.request().url();
      if (url.includes('generativelanguage')) {
        const body = route.request().postDataJSON();
        calls.push(body);
        return model.handler(body, route);
      }
      if (url.includes('fonts.googleapis')) return route.fulfill({ contentType: 'text/css', body: '' });
      return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg"/>' });
    });
    await use(page);
  },
});

export async function openDesktop(page: Page, o: { url?: string; refuse?: string; noSpeech?: boolean } = {}) {
  if (o.noSpeech) await page.addInitScript(() => { delete (window as any).webkitSpeechRecognition; delete (window as any).SpeechRecognition; });
  else await page.addInitScript(installSpeech, o.refuse ?? null);
  // The app asks for full screen on the first click, which changes the window size under the test.
  await page.addInitScript(() => { Element.prototype.requestFullscreen = async () => {}; });
  await page.goto(o.url ?? '/');
  await expect(page.locator('#root > div')).toBeVisible();
}

const TASKBAR = { email: 0, vscode: 1, ai: 2, whispurr: 3 } as const;
export type AppName = keyof typeof TASKBAR;
export const FIELD = {
  email: 'textarea[placeholder="Type your message here..."]',
  vscode: 'input[placeholder="type your code..."]',
  ai: 'input[placeholder="Ask Antigravity anything..."]',
};
export async function openApp(page: Page, app: AppName) {
  await page.locator('div.bottom-0.h-12 > div.gap-2 > *').nth(TASKBAR[app]).click();
}
/** Opens WhisPURR and gets past the welcome slides and the tour, as a returning user would. */
export async function openWhispurr(page: Page) {
  await openApp(page, 'whispurr');
  await page.getByRole('button', { name: 'skip', exact: true }).click();
  await page.getByRole('button', { name: /^skip tour/i }).click();
  await expect(page.getByRole('heading', { name: 'Voice-to-Text Studio' })).toBeVisible();
}
export async function tab(page: Page, name: string) {
  await page.getByText(name, { exact: true }).first().click();
}
export async function settingsTab(page: Page, name: string) {
  const item = page.locator('div.text-sm.font-medium', { hasText: new RegExp(`^${name}$`) });
  if (!(await item.isVisible().catch(() => false))) await page.locator('span', { hasText: /^Ugine$/ }).first().click();
  await item.click();
}
export const micsOn = (page: Page) => page.evaluate(() => (window as any).__mics.filter((m: any) => m.active).length);
/** Speaks into whichever recogniser is on. */
export async function hear(page: Page, text: string, final = true, laterFinal = '') {
  await expect.poll(() => micsOn(page)).toBeGreaterThan(0);
  await page.evaluate(([t, f, l]) => (window as any).__mics.filter((m: any) => m.active).forEach((m: any) => m.hear(t, f, l)), [text, final, laterFinal] as const);
}
export async function dictate(page: Page, text: string) {
  await page.keyboard.down('Alt');
  await hear(page, text);
  await page.keyboard.up('Alt');
}
/** Time for any late or repeated insertion to show itself. */
export const settle = (page: Page) => page.waitForTimeout(900);
