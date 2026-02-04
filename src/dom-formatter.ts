import type { BrowserContext, Page } from 'playwright';
import type { BrowserSnapshot, ElementMarker, PageInfo, TabState } from './types';

const INTERACTIVE_SELECTOR =
  'a, button, input, textarea, select, option, [role="button"], [role="link"], [contenteditable="true"]';

const MAX_ELEMENTS = 140;
const MAX_CONTENT_LENGTH = 4000;

function summarizeText(text: string, limit = MAX_CONTENT_LENGTH): string {
  if (text.length <= limit) return text;
  return `${text.slice(0, limit)}\n... [truncated ${text.length - limit} characters]`;
}

async function collectTabs(context: BrowserContext, activePage: Page): Promise<TabState[]> {
  const pages = context.pages();
  return Promise.all(
    pages.map(async (page) => {
      const url = page.url() || 'about:blank';
      const title = (await page.title().catch(() => undefined)) || undefined;
      return {
        url,
        title,
        isActive: page === activePage
      };
    })
  );
}

async function collectPageInfo(page: Page): Promise<PageInfo> {
  return page.evaluate(() => {
    const body = document.scrollingElement || document.body;
    const viewportHeight = window.innerHeight || 1;
    const pageHeight = body?.scrollHeight || viewportHeight;
    const scrollY = body?.scrollTop || window.scrollY || 0;
    const pagesAbove = scrollY / viewportHeight;
    const pagesBelow = Math.max(pageHeight - scrollY - viewportHeight, 0) / viewportHeight;
    const totalPages = pageHeight / viewportHeight;
    return { pagesAbove, pagesBelow, totalPages };
  });
}

async function collectInteractiveElements(page: Page): Promise<ElementMarker[]> {
  return page.evaluate(
    ({ selector, max }) => {
      const elements = Array.from(
        document.querySelectorAll<HTMLElement>(selector)
      ).filter((node) => {
        const style = window.getComputedStyle(node);
        const rect = node.getBoundingClientRect();
        return (
          style.visibility !== 'hidden' &&
          style.display !== 'none' &&
          rect.width >= 4 &&
          rect.height >= 4
        );
      });

      const trimmed = elements.slice(0, max);
      trimmed.forEach((node, index) => {
        node.dataset.useBrowserIndex = String(index);
      });

      return trimmed.map((node, index) => {
        const rect = node.getBoundingClientRect();
        const role = node.getAttribute('role') || undefined;
        const ariaLabel = node.getAttribute('aria-label') || undefined;
        const inputNode = node instanceof HTMLInputElement ? node : undefined;
        const anchorNode = node instanceof HTMLAnchorElement ? node : undefined;
        const type = inputNode ? inputNode.type : undefined;
        const name = inputNode ? inputNode.name : undefined;
        const href = anchorNode ? anchorNode.href : undefined;
        const text = node.innerText?.trim() || node.textContent?.trim() || undefined;
        const attributes: Record<string, string> = {};
        const dataAttributes: Record<string, string> = {};

        for (const attr of Array.from(node.attributes)) {
          const attrName = attr.name;
          if (attrName.startsWith('aria-')) {
            attributes[attrName] = attr.value;
            continue;
          }
          if (attrName.startsWith('data-')) {
            dataAttributes[attrName] = attr.value;
            continue;
          }
          if (attrName === 'title' || attrName === 'id' || attrName === 'placeholder') {
            attributes[attrName] = attr.value;
          }
        }

        const attributesValue = Object.keys(attributes).length ? attributes : undefined;
        const dataAttributesValue = Object.keys(dataAttributes).length
          ? dataAttributes
          : undefined;
        return {
          index,
          tag: node.tagName.toLowerCase(),
          role,
          type,
          name,
          text,
          ariaLabel,
          attributes: attributesValue,
          dataAttributes: dataAttributesValue,
          href,
          boundingBox: {
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height
          }
        };
      });
    },
    { selector: INTERACTIVE_SELECTOR, max: MAX_ELEMENTS }
  );
}

export async function captureSnapshot(context: BrowserContext, page: Page): Promise<BrowserSnapshot> {
  const [tabs, info, elements, content, title] = await Promise.all([
    collectTabs(context, page),
    collectPageInfo(page),
    collectInteractiveElements(page),
    page.evaluate(() => document.body?.innerText || ''),
    page.title().catch(() => 'Untitled')
  ]);

  return {
    url: page.url() || 'about:blank',
    title,
    tabs,
    elements,
    pageInfo: info,
    contentPreview: summarizeText(content)
  };
}

export const selectors = {
  INTERACTIVE_SELECTOR
};
