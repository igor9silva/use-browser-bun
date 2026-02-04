import { chromium, type BrowserContext, type Browser, type Page } from 'playwright';
import { randomUUID } from 'crypto';
import { captureSnapshot } from './dom-formatter';
import type { BrowserSnapshot, SessionId } from './types';

type SessionRecord = {
  id: SessionId;
  context: BrowserContext;
  page: Page;
  headless: boolean;
};

const DEFAULT_VIEWPORT = { width: 1280, height: 720 };

export class SessionManager {
  private browser?: Browser;
  private sessions = new Map<SessionId, SessionRecord>();

  async ensureBrowser(headless: boolean): Promise<Browser> {
    if (!this.browser) {
      this.browser = await chromium.launch({
        headless,
        args: ['--disable-dev-shm-usage', '--disable-web-security']
      });
    }
    return this.browser;
  }

  async createSession({ headless }: { headless: boolean }): Promise<SessionRecord> {
    const browser = await this.ensureBrowser(headless);
    const context = await browser.newContext({ viewport: DEFAULT_VIEWPORT });
    const page = await context.newPage();
    const id = randomUUID();
    const record: SessionRecord = { id, context, page, headless };
    this.sessions.set(id, record);
    return record;
  }

  getSession(id: SessionId): SessionRecord {
    const record = this.sessions.get(id);
    if (!record) throw new Error(`Session not found: ${id}`);
    return record;
  }

  async listSessions(): Promise<Array<{ id: SessionId; url: string }>> {
    const results: Array<{ id: SessionId; url: string }> = [];
    for (const record of this.sessions.values()) {
      results.push({ id: record.id, url: record.page.url() || 'about:blank' });
    }
    return results;
  }

  async closeSession(id: SessionId): Promise<void> {
    const record = this.sessions.get(id);
    if (!record) return;
    this.sessions.delete(id);
    await record.context.close().catch(() => undefined);
  }

  async shutdown(): Promise<void> {
    for (const id of Array.from(this.sessions.keys())) {
      await this.closeSession(id);
    }
    await this.browser?.close().catch(() => undefined);
    this.browser = undefined;
  }

  async snapshot(id: SessionId): Promise<BrowserSnapshot> {
    const { context, page } = this.getSession(id);
    return captureSnapshot(context, page);
  }

  async navigate(id: SessionId, url: string): Promise<string> {
    const { page } = this.getSession(id);
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    return `Navigated to ${url}`;
  }

  private async getLocatorByIndex(id: SessionId, index: number) {
    const { page } = this.getSession(id);
    const locator = page.locator(`[data-use-browser-index="${index}"]`);
    if (!(await locator.count())) throw new Error(`Element with index ${index} not found`);
    return locator;
  }

  async click(id: SessionId, index: number): Promise<string> {
    const locator = await this.getLocatorByIndex(id, index);
    await locator.scrollIntoViewIfNeeded();
    await locator.click({ timeout: 12000 });
    return `Clicked element ${index}`;
  }

  async input(id: SessionId, index: number, text: string): Promise<string> {
    const locator = await this.getLocatorByIndex(id, index);
    await locator.scrollIntoViewIfNeeded();
    await locator.fill('');
    await locator.type(text, { delay: 8 });
    return `Input "${text}" into element ${index}`;
  }

  async scroll(id: SessionId, pages = 1, direction: 'down' | 'up' = 'down'): Promise<string> {
    const { page } = this.getSession(id);
    const pixels = await page.evaluate(() => window.innerHeight);
    const distance = pixels * pages * (direction === 'down' ? 1 : -1);
    await page.mouse.wheel(0, distance);
    await page.waitForTimeout(250);
    return `Scrolled ${direction} ${pages} page(s)`;
  }

  async wait(id: SessionId, seconds: number): Promise<string> {
    const { page } = this.getSession(id);
    await page.waitForTimeout(seconds * 1000);
    return `Waited ${seconds} second(s)`;
  }
}
